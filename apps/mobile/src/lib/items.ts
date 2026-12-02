import type { components } from '@alacarte/api-client';

type Schemas = components['schemas'];
export type Item = Schemas['ItemOut'];
export type ItemPage = Schemas['ItemPage'];

/** Page size of the item list (CACHE-05). */
export const PAGE_SIZE = 20;
/** Freshness of lists and community stats (CACHE-03, 5 min). */
export const STALE_TIME = 5 * 60 * 1000;

// Query key prefixes. Item create/update/delete (D-27) must invalidate ITEMS_KEY and the type
// stats; rating mutations must invalidate the item's community stats (CACHE-03).
export const ITEMS_KEY = ['get', '/api/items/{type}'] as const;
export const COMMUNITY_KEY = ['get', '/api/stats/community/{id}'] as const;
export const SCHEMAS_KEY = ['get', '/api/schemas'] as const;

/** Next page number for `getNextPageParam`, `undefined` after the last page (LIST-06). */
export function nextPage(last: ItemPage): number | undefined {
  return last.page < last.total_pages ? last.page + 1 : undefined;
}

/** Loaded pages as one list in server order; an id that shifted into a later page shows once. */
export function mergePages(pages: ItemPage[] | undefined): Item[] {
  const seen = new Set<number>();
  return (pages ?? [])
    .flatMap((p) => p.items ?? [])
    .filter((i) => !seen.has(i.id) && seen.add(i.id));
}
