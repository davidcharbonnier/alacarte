import type { components } from '@alacarte/api-client';

type Schemas = components['schemas'];
export type Item = Schemas['ItemOut'];
export type ItemPage = Schemas['ItemPage'];
export type Rating = Schemas['Rating'];

/** Page size of the item list (CACHE-05). */
export const PAGE_SIZE = 20;
/** Freshness of lists and community stats (CACHE-03, 5 min). */
export const STALE_TIME = 5 * 60 * 1000;

// Query key prefixes. Item create/update/delete (D-27) must invalidate ITEMS_KEY and the type
// stats (and ITEM_KEY, the detail read by `useItem`); rating mutations must invalidate the item's community stats (CACHE-03) and VIEWER_RATINGS_KEY (D-28).
export const ITEMS_KEY = ['get', '/api/items/{type}'] as const;
export const ITEM_KEY = ['get', '/api/items/{type}/{id}'] as const;
export const COMMUNITY_KEY = ['get', '/api/stats/community/{id}'] as const;
export const VIEWER_RATINGS_KEY = ['get', '/api/rating/viewer/{id}'] as const;
// Hub type counts (HOME-03).
export const STATS_KEY = ['get', '/api/stats/type/{type}'] as const;
export const SCHEMAS_KEY = ['get', '/api/schemas'] as const;
/** The viewer's rated items across types; rating, item and privacy mutations invalidate it. */
export const MY_ITEMS_KEY = ['get', '/api/me/items'] as const;
/** Cross-type search results; item mutations invalidate it (they hold no rating data). */
export const SEARCH_KEY = ['get', '/api/search'] as const;

/** Next page number for `getNextPageParam`, `undefined` after the last page (LIST-06). */
export function nextPage(last: { page: number; total_pages: number }): number | undefined {
  return last.page < last.total_pages ? last.page + 1 : undefined;
}

/** Loaded pages as one list in server order; an id that shifted into a later page shows once. */
export function mergePages(pages: ItemPage[] | undefined): Item[] {
  const seen = new Set<number>();
  return (pages ?? [])
    .flatMap((p) => p.items ?? [])
    .filter((i) => !seen.has(i.id) && seen.add(i.id));
}

/** `mergePages` for the cross-type lists, whose entries are `{ type, item }` (item ids are global). */
export function mergeEntries<E extends { item: { id: number } }>(
  pages: { items: E[] }[] | undefined,
): E[] {
  const seen = new Set<number>();
  return (pages ?? [])
    .flatMap((p) => p.items)
    .filter((e) => !seen.has(e.item.id) && seen.add(e.item.id));
}

export type ItemTab = 'all' | 'mine';
// NAV-08: the tab choice per item type, for the session (module memory, gone on app restart).
const tabs = new Map<string, ItemTab>();
export const rememberedTab = (type: string): ItemTab => tabs.get(type) ?? 'all';
export const rememberTab = (type: string, tab: ItemTab) => tabs.set(type, tab);

/** LIST-07: items the user rated first, then the shared-only ones, each group in server order. */
export function personalFirst(items: Item[], ratedIds: Set<number>): Item[] {
  return [...items.filter((i) => ratedIds.has(i.id)), ...items.filter((i) => !ratedIds.has(i.id))];
}
