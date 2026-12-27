import type { components } from '@alacarte/api-client';
import { localized, ratingBadges } from '@alacarte/domain';
import { Button } from '@alacarte/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@alacarte/ui/components/dropdown-menu';
import { StatePanel } from '@alacarte/ui/components/state-panel';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@alacarte/ui/components/tabs';
import { TypeIcon } from '@alacarte/ui/components/type-icon';
import { type InfiniteData, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Bookmark, Check, ChevronDown, List, Plus, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CommunityBadge, ItemCard, MyListBadges } from '../components/item-card';
import { ItemFilterBar } from '../components/item-filter-bar';
import { Screen } from '../components/screen';
import { LoadError, Spinner } from '../components/status';
import { TopBarSearch } from '../components/web-shell';
import { $api } from '../lib/api';
import { filtersActive, type ItemFilters, useItemFilters } from '../lib/item-filters';
import {
  itemsKey,
  mergePages,
  personalFirst,
  rememberedTab,
  rememberTab,
  useItems,
  useNearEnd,
} from '../lib/items';
import { useViewerRatings } from '../lib/ratings';
import { useSchemas } from '../lib/schemas';
import { useMediaQuery } from '../lib/use-media-query';

type Schema = components['schemas']['SchemaSummary'];
type ItemPage = components['schemas']['ItemPage'];

function useTypeName() {
  const { i18n } = useTranslation();
  return (s: Schema) => localized(s.display_name, i18n.language);
}

/** LIST-01/02 (D-04): the app bar title is a dropdown of the active schemas; picking one replaces the route. */
function TypeSwitcher({
  current,
  label,
  schemas,
}: {
  current: Schema | undefined;
  label: string;
  schemas: Schema[];
}) {
  const nameOf = useTypeName();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="max-w-full gap-2 px-2 text-lg font-semibold">
          <TypeIcon icon={current?.icon} color={current?.color} />
          <span className="truncate">{label}</span>
          <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {schemas.map((s) => (
          <DropdownMenuItem key={s.name} asChild>
            <Link
              to="/items/$itemType"
              params={{ itemType: s.name }}
              replace
              aria-current={s.name === current?.name ? 'page' : undefined}
              className={s.name === current?.name ? 'font-semibold' : undefined}
            >
              <TypeIcon icon={s.icon} color={s.color} />
              <span className="flex-1">{nameOf(s)}</span>
              {s.name === current?.name && <Check aria-hidden />}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** LIST-03: an inactive or unknown schema. */
function ComingSoon({ name }: { name: string }) {
  const { t } = useTranslation();
  return <StatePanel illustration="notebook" title={t('comingSoon', { itemType: name })} />;
}

/** LIST-05: floating add button, sticky at the bottom of the tab so it never covers the last card (LIST-06 padding). */
function AddButton({ schema, name }: { schema: Schema; name: string }) {
  const { t } = useTranslation();
  const label = t('addItem', { itemType: name });
  return (
    <div className="sticky bottom-24 mt-4 md:bottom-6 flex justify-end">
      <Button asChild size="icon" className="size-14 rounded-2xl shadow-lg">
        <Link
          to="/items/$itemType/create"
          params={{ itemType: schema.name }}
          aria-label={label}
          title={label}
        >
          <Plus className="size-6" />
        </Link>
      </Button>
    </div>
  );
}

/**
 * LIST-06/07/11/12: one tab, 20 per page in server order, next page near the end. `mine` is the `rated=true`
 * list with the viewer's rating badges (LIST-10, LIST-16: ratings match items by id, ids are global).
 * `filters` (section 9) go to the API; `onClear` resets them from the no-results panel (D-29).
 */
function ItemFeed({
  schema,
  mine,
  filters,
  onClear,
  onExplore,
}: {
  schema: Schema;
  mine: boolean;
  filters: ItemFilters;
  onClear: () => void;
  onExplore?: () => void;
}) {
  const { t } = useTranslation();
  const name = useTypeName()(schema);
  const q = useItems(schema.name, mine, filters);
  const qc = useQueryClient();
  // #313: nothing refetches the schema while the list stays open, and an empty category result may
  // mean a slug was renamed since: refetch it, so `useItemFilters` drops what it no longer offers.
  // Runs once per empty result, so a list that really is empty does not loop.
  const emptyFor =
    q.data?.pages.at(-1)?.total === 0 &&
    !q.isPlaceholderData &&
    Object.keys(filters.categories).length > 0
      ? JSON.stringify(filters.categories)
      : '';
  useEffect(() => {
    if (emptyFor) qc.invalidateQueries({ queryKey: ['get', '/api/schemas'] });
  }, [emptyFor, qc]);
  const { data: user } = $api.useQuery('get', '/api/user/me');
  const ratings = useViewerRatings().data ?? [];
  const sentinel = useNearEnd(
    q.hasNextPage && !q.isFetchingNextPage && !q.isFetchNextPageError && !q.isPlaceholderData,
    q.fetchNextPage,
  );
  // Phones get rows, from md up a grid of photo cards (design system plan, catalogue).
  const grid = useMediaQuery('(min-width: 768px)');
  const merged = mergePages(q.data?.pages ?? []);
  const userId = user?.ID ?? 0;
  const items = mine
    ? personalFirst(
        merged,
        new Set(ratings.filter((r) => r.user_id === userId).map((r) => r.item_id)),
      )
    : merged;

  if (q.isPending) return <Spinner />;
  if (!q.data) return <LoadError message={t('failedToLoadItems')} onRetry={() => q.refetch()} />;
  const filtered = filtersActive(filters);
  // The placeholder is the previous filter set's list: its emptiness says nothing about this one.
  if (q.isPlaceholderData && items.length === 0) return <Spinner />;
  if (items.length === 0) {
    // D-29: no-results whenever search or filters are on, on both tabs (FIL-12).
    if (filtered)
      return (
        <StatePanel
          illustration="search"
          typeIcon={schema.icon}
          typeColor={schema.color}
          title={t('noResultsFound')}
          body={t('adjustSearchFilters')}
          action={<Button onClick={onClear}>{t('clearAllFilters')}</Button>}
        />
      );
    return mine ? (
      <StatePanel
        illustration="notebook"
        typeIcon={schema.icon}
        typeColor={schema.color}
        title={t('yourListEmpty', { itemType: name })}
        body={t('rateItemsToBuild', { itemType: name })}
        action={
          <Button onClick={() => onExplore?.()}>{t('exploreItems', { itemType: name })}</Button>
        }
      />
    ) : (
      <StatePanel
        illustration="plate"
        typeIcon={schema.icon}
        typeColor={schema.color}
        title={t('noItemsAvailable', { itemType: name })}
        body={t('addFirstItem', { itemType: name })}
        action={
          <Button asChild>
            <Link to="/items/$itemType/create" params={{ itemType: schema.name }}>
              {t('addFirstItemButton', { itemType: name })}
            </Link>
          </Button>
        }
      />
    );
  }
  // FIL-11: loaded rows of the matching `total` (the API count for this tab and filters).
  const total = q.data.pages.at(-1)?.total ?? items.length;
  return (
    <>
      {filtered && !q.isPlaceholderData && (
        <p className="mb-3 text-sm text-muted-foreground">
          {t('showingResults', { filtered: items.length, total })}
        </p>
      )}
      <div
        aria-busy={q.isPlaceholderData}
        className={`transition-opacity ${
          grid
            ? 'grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-4'
            : 'flex flex-col gap-3'
        } ${q.isPlaceholderData ? 'opacity-60' : ''}`}
      >
        {items.map((item) => (
          <ItemCard
            key={item.id}
            item={item}
            schema={schema}
            variant={grid ? 'grid' : 'list'}
            aside={
              mine ? (
                <MyListBadges badges={ratingBadges(ratings, item.id, userId)} />
              ) : (
                <CommunityBadge itemId={item.id} />
              )
            }
          />
        ))}
      </div>
      <div ref={sentinel} />
      {q.isFetchingNextPage && <Spinner className="my-4" />}
      {q.isFetchNextPageError && (
        <LoadError message={t('failedToLoadItems')} onRetry={() => q.fetchNextPage()} />
      )}
      {!q.hasNextPage && (
        <p className="py-4 text-center text-sm text-muted-foreground">{t('allItemsLoaded')}</p>
      )}
      {!mine && <AddButton schema={schema} name={name} />}
    </>
  );
}

/** LIST-01/13, NAV-08: All / My list tabs (the choice is remembered per type) and the refresh button. */
function ListTabs({ schema }: { schema: Schema }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const schemas = useSchemas();
  const ratings = useViewerRatings();
  const [tab, setTab] = useState(rememberedTab(schema.name));
  const [refreshing, setRefreshing] = useState(false);
  const f = useItemFilters(schema.name, schema.fields);
  const searchLabel = t('searchItemsByName', {
    itemType: localized(schema.display_name, i18n.language).toLowerCase(),
  });
  const choose = (value: string) => {
    const next = value === 'mine' ? 'mine' : 'all';
    rememberTab(schema.name, next);
    setTab(next);
  };
  // LIST-13: schema, the active list from page 1, viewer ratings and, on All, the community stats.
  const refresh = async () => {
    setRefreshing(true);
    const key = itemsKey(schema.name, tab === 'mine', f.filters);
    // Trim to page 1 and refetch: a failed refresh keeps the list on screen.
    qc.setQueryData<InfiniteData<ItemPage>>(
      key,
      (d) => d && { pages: d.pages.slice(0, 1), pageParams: d.pageParams.slice(0, 1) },
    );
    await Promise.allSettled([
      schemas.refetch(),
      qc.refetchQueries({ queryKey: key, exact: true }),
      tab === 'all' && qc.invalidateQueries({ queryKey: ['get', '/api/stats/community/{id}'] }),
      ratings.refetch(),
    ]);
    setRefreshing(false);
  };
  return (
    <Tabs value={tab} onValueChange={choose}>
      <TopBarSearch value={f.text} onChange={f.setText} label={searchLabel} />
      <ItemFilterBar
        schema={schema}
        filters={f.filters}
        text={f.text}
        onText={f.setText}
        onCategory={f.setCategory}
        onPicture={f.togglePicture}
        onClear={f.clear}
        leading={
          <TabsList className="w-full md:w-auto">
            <TabsTrigger value="all" className="flex-1 md:flex-none md:px-6">
              <List aria-hidden />
              {t('allItemsTab')}
            </TabsTrigger>
            <TabsTrigger value="mine" className="flex-1 md:flex-none md:px-6">
              <Bookmark aria-hidden />
              {t('myItemsTab')}
            </TabsTrigger>
          </TabsList>
        }
        trailing={
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('refresh')}
            title={t('refresh')}
            disabled={refreshing}
            onClick={refresh}
          >
            <RefreshCw className={refreshing ? 'animate-spin' : undefined} />
          </Button>
        }
      />
      <TabsContent value="all">
        <ItemFeed schema={schema} mine={false} filters={f.filters} onClear={f.clear} />
      </TabsContent>
      <TabsContent value="mine">
        <ItemFeed
          schema={schema}
          mine
          filters={f.filters}
          onClear={f.clear}
          onExplore={() => choose('all')}
        />
      </TabsContent>
    </Tabs>
  );
}

export function ItemListPage({ itemType }: { itemType: string }) {
  const { t } = useTranslation();
  const nameOf = useTypeName();
  const schemas = useSchemas();
  useViewerRatings(); // LIST-14: warm the ratings cache on open
  const all = schemas.data?.schemas ?? [];
  const active = all.filter((s) => s.is_active);
  const schema = active.find((s) => s.name === itemType);
  const known = all.find((s) => s.name === itemType);
  const name = known ? nameOf(known) : itemType;

  return (
    <Screen
      title={<TypeSwitcher current={schema} label={name} schemas={active} />}
      back={{ to: '/browse' }}
      wide
    >
      {!schemas.data ? (
        schemas.isError ? (
          <LoadError message={t('failedToLoadItemTypes')} onRetry={() => schemas.refetch()} />
        ) : (
          <Spinner />
        )
      ) : !schema ? (
        <ComingSoon name={name} />
      ) : (
        <ListTabs key={schema.name} schema={schema} />
      )}
    </Screen>
  );
}
