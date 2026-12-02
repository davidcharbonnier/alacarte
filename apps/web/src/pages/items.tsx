import type { components } from '@alacarte/api-client';
import { Button } from '@alacarte/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@alacarte/ui/components/dropdown-menu';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@alacarte/ui/components/tabs';
import { Link } from '@tanstack/react-router';
import { Bookmark, Check, ChevronDown, List, Lock, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CommunityBadge, ItemCard } from '../components/item-card';
import { Screen } from '../components/screen';
import { LoadError, Spinner } from '../components/status';
import { accentColor, resolveIcon } from '../lib/icons';
import { mergePages, useItems, useNearEnd } from '../lib/items';
import { useViewerRatings } from '../lib/ratings';
import { typeName, useSchemas } from '../lib/schemas';

type Schema = components['schemas']['SchemaSummary'];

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

/** LIST-06/11: the All tab, 20 per page in server order, next page near the end. */
function AllItems({ schema }: { schema: Schema }) {
  const { t } = useTranslation();
  const name = useTypeName()(schema);
  const q = useItems(schema.name);
  const sentinel = useNearEnd(
    q.hasNextPage && !q.isFetchingNextPage && !q.isFetchNextPageError,
    q.fetchNextPage,
  );
  const items = mergePages(q.data?.pages ?? []);

  if (q.isPending) return <Spinner />;
  if (!q.data) return <LoadError message={t('failedToLoadItems')} onRetry={() => q.refetch()} />;
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <TypeIcon schema={schema} />
        <p className="text-lg font-semibold">{t('noItemsAvailable', { itemType: name })}</p>
        <p className="text-muted-foreground">{t('addFirstItem', { itemType: name })}</p>
        <Button asChild>
          <Link to="/items/$itemType/create" params={{ itemType: schema.name }}>
            {t('addFirstItemButton', { itemType: name })}
          </Link>
        </Button>
      </div>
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
            aside={<CommunityBadge itemId={item.id} />}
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
      <AddButton schema={schema} name={name} />
    </>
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
        <Tabs defaultValue="all">
          <TabsList className="mb-4 w-full">
            <TabsTrigger value="all" className="flex-1">
              <List aria-hidden />
              {t('allItemsTab')}
            </TabsTrigger>
            <TabsTrigger value="mine" className="flex-1" disabled>
              <Bookmark aria-hidden />
              {t('myItemsTab')}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="all">
            <AllItems schema={schema} />
          </TabsContent>
        </Tabs>
      )}
    </Screen>
  );
}
