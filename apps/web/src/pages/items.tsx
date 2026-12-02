import type { components } from '@alacarte/api-client';
import { ratingBadges } from '@alacarte/domain';
import { Button } from '@alacarte/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@alacarte/ui/components/dropdown-menu';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@alacarte/ui/components/tabs';
import { type InfiniteData, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Bookmark, Check, ChevronDown, List, Lock, Plus, RefreshCw } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CommunityBadge, ItemCard, MyListBadges } from '../components/item-card';
import { Screen } from '../components/screen';
import { LoadError, Spinner } from '../components/status';
import { $api } from '../lib/api';
import { accentColor, resolveIcon } from '../lib/icons';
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
import { typeName, useSchemas } from '../lib/schemas';

type Schema = components['schemas']['SchemaSummary'];
type ItemPage = components['schemas']['ItemPage'];

function useTypeName() {
  const { t } = useTranslation();
  return (s: Schema) => typeName(s.name, s.display_name, t);
}

function TypeIcon({ schema }: { schema?: Schema }) {
  const Icon = resolveIcon(schema?.icon);
  const color = accentColor(schema?.color) ?? 'var(--muted-foreground)';
  return <Icon className="size-5 shrink-0" style={{ color }} aria-hidden />;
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
          <TypeIcon schema={current} />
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
              <TypeIcon schema={s} />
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
  return (
    <div className="flex flex-col items-center gap-4 py-16 text-center">
      <Lock className="size-12 text-muted-foreground" aria-hidden />
      <p className="text-lg font-semibold">{t('comingSoon', { itemType: name })}</p>
    </div>
  );
}

/** LIST-05: floating add button, sticky at the bottom of the tab so it never covers the last card (LIST-06 padding). */
function AddButton({ schema, name }: { schema: Schema; name: string }) {
  const { t } = useTranslation();
  const label = t('addItem', { itemType: name });
  return (
    <div className="sticky bottom-6 mt-4 flex justify-end">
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

/** LIST-11/12: empty list panel with one call to action. */
function EmptyPanel({
  schema,
  title,
  message,
  action,
}: {
  schema: Schema;
  title: string;
  message: string;
  action: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center">
      <TypeIcon schema={schema} />
      <p className="text-lg font-semibold">{title}</p>
      <p className="text-muted-foreground">{message}</p>
      {action}
    </div>
  );
}

/**
 * LIST-06/07/11/12: one tab, 20 per page in server order, next page near the end. `mine` is the `rated=true`
 * list with the viewer's rating badges (LIST-10, LIST-16: ratings match items by id, ids are global).
 */
function ItemsTab({
  schema,
  mine,
  onExplore,
}: {
  schema: Schema;
  mine: boolean;
  onExplore?: () => void;
}) {
  const { t } = useTranslation();
  const name = useTypeName()(schema);
  const q = useItems(schema.name, mine);
  const { data: user } = $api.useQuery('get', '/api/user/me');
  const ratings = useViewerRatings().data ?? [];
  const sentinel = useNearEnd(
    q.hasNextPage && !q.isFetchingNextPage && !q.isFetchNextPageError,
    q.fetchNextPage,
  );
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
  if (items.length === 0) {
    return mine ? (
      <EmptyPanel
        schema={schema}
        title={t('yourListEmpty', { itemType: name })}
        message={t('rateItemsToBuild', { itemType: name })}
        action={
          <Button onClick={() => onExplore?.()}>{t('exploreItems', { itemType: name })}</Button>
        }
      />
    ) : (
      <EmptyPanel
        schema={schema}
        title={t('noItemsAvailable', { itemType: name })}
        message={t('addFirstItem', { itemType: name })}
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
  return (
    <>
      <div className="flex flex-col gap-3">
        {items.map((item) => (
          <ItemCard
            key={item.id}
            item={item}
            schema={schema}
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
  const { t } = useTranslation();
  const qc = useQueryClient();
  const schemas = useSchemas();
  const ratings = useViewerRatings();
  const [tab, setTab] = useState(rememberedTab(schema.name));
  const [refreshing, setRefreshing] = useState(false);
  const choose = (value: string) => {
    const next = value === 'mine' ? 'mine' : 'all';
    rememberTab(schema.name, next);
    setTab(next);
  };
  // LIST-13: schema, the active list from page 1, viewer ratings and, on All, the community stats.
  const refresh = async () => {
    setRefreshing(true);
    const key = itemsKey(schema.name, tab === 'mine');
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
      <div className="mb-4 flex items-center gap-2">
        <TabsList className="flex-1">
          <TabsTrigger value="all" className="flex-1">
            <List aria-hidden />
            {t('allItemsTab')}
          </TabsTrigger>
          <TabsTrigger value="mine" className="flex-1">
            <Bookmark aria-hidden />
            {t('myItemsTab')}
          </TabsTrigger>
        </TabsList>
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
      </div>
      <TabsContent value="all">
        <ItemsTab schema={schema} mine={false} />
      </TabsContent>
      <TabsContent value="mine">
        <ItemsTab schema={schema} mine onExplore={() => choose('all')} />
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
      back={{ to: '/home' }}
      backLabel={t('backToHub')}
      avatar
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
