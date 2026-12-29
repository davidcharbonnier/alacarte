import type { components } from '@alacarte/api-client';
import { localized } from '@alacarte/domain';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { mergeEntries, useNearEnd } from '../lib/items';
import { useSchemas } from '../lib/schemas';
import { useMediaQuery } from '../lib/use-media-query';
import { ItemCard } from './item-card';
import { LoadError, Spinner } from './status';

type Entry = components['schemas']['CrossTypeItem'];

/**
 * Body of a cross-type list (My list, search): the type catalogue's cards with the type name, next
 * page near the end, the same loading and error states.
 */
export function CrossTypeFeed<E extends Entry>({
  query,
  aside,
  empty,
  summary,
}: {
  query: {
    data?: { pages: { items: E[]; total: number }[] };
    isPending: boolean;
    hasNextPage: boolean;
    isFetchingNextPage: boolean;
    isFetchNextPageError: boolean;
    fetchNextPage: () => unknown;
    refetch: () => unknown;
  };
  aside: (entry: E) => ReactNode;
  empty: ReactNode;
  /** Shows "n of total" above the results. */
  summary?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const schemas = useSchemas().data?.schemas ?? [];
  const sentinel = useNearEnd(
    query.hasNextPage && !query.isFetchingNextPage && !query.isFetchNextPageError,
    query.fetchNextPage,
  );
  const grid = useMediaQuery('(min-width: 768px)');
  const entries = mergeEntries<E>(query.data?.pages ?? []);

  if (query.isPending) return <Spinner />;
  if (!query.data)
    return <LoadError message={t('failedToLoadItems')} onRetry={() => query.refetch()} />;
  if (entries.length === 0) return empty;
  return (
    <>
      {summary && (
        <p className="text-sm text-muted-foreground">
          {t('showingResults', {
            filtered: entries.length,
            total: query.data.pages.at(-1)?.total ?? entries.length,
          })}
        </p>
      )}
      <div
        className={
          grid
            ? 'grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-4'
            : 'flex flex-col gap-3'
        }
      >
        {entries.map((entry) => {
          const { type, item } = entry;
          // The entry names its type; the schema only adds the badge and subtitle fields.
          const schema = schemas.find((s) => s.name === type.name) ?? {
            ...type,
            id: 0,
            is_active: true,
            fields: [],
            groups: [],
            unique_fields: [],
          };
          return (
            <ItemCard
              key={item.id}
              item={item}
              schema={schema}
              typeName={localized(type.display_name, i18n.language)}
              variant={grid ? 'grid' : 'list'}
              aside={aside(entry)}
            />
          );
        })}
      </div>
      <div ref={sentinel} />
      {query.isFetchingNextPage && <Spinner className="my-4" />}
      {query.isFetchNextPageError && (
        <LoadError message={t('failedToLoadItems')} onRetry={() => query.fetchNextPage()} />
      )}
    </>
  );
}
