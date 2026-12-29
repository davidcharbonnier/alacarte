import type { components } from '@alacarte/api-client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { $api, client, STALE_TIME } from './api';
import { isSetupRequired } from './auth/gate';
import { type ItemFilters, itemsQuery, NO_FILTERS } from './item-filters';

type ItemPage = components['schemas']['ItemPage'];

// Query key prefixes (openapi-react-query keys) that item (D-27) and rating (D-28) mutations invalidate.
export const ITEMS_KEY = ['get', '/api/items/{type}'] as const;
export const ITEM_KEY = ['get', '/api/items/{type}/{id}'] as const;
export const COMMUNITY_KEY = ['get', '/api/stats/community/{id}'] as const;
export const VIEWER_RATINGS_KEY = ['get', '/api/rating/viewer/{id}'] as const;
/** Hub type counts (HOME-03). */
export const STATS_KEY = ['get', '/api/stats/type/{type}'] as const;

/** The viewer's rated items across types; rating, item and privacy mutations invalidate it. */
export const MY_ITEMS_KEY = ['get', '/api/me/items'] as const;
/** Cross-type search results; item mutations invalidate it (they hold no rating data). */
export const SEARCH_KEY = ['get', '/api/search'] as const;

/** CACHE-05: default page size. */
export const PAGE_SIZE = 20;

/** Items of every loaded page in server order (LIST-15); one that moved to a later page between two fetches shows once. */
export function mergePages(pages: ItemPage[]) {
  const seen = new Set<number>();
  return pages.flatMap((p) => p.items).filter((i) => !seen.has(i.id) && seen.add(i.id));
}

/** `mergePages` for the cross-type lists, whose entries are `{ type, item }` (item ids are global). */
export function mergeEntries<E extends { item: { id: number } }>(pages: { items: E[] }[]) {
  const seen = new Set<number>();
  return pages.flatMap((p) => p.items).filter((e) => !seen.has(e.item.id) && seen.add(e.item.id));
}

/** LIST-07: items the user rated first, then the shared-only ones, each group in server order. */
// shortcut: reorders the loaded pages only, so a later page can move rows up; upgrade when the API sorts it.
export function personalFirst<T extends { id: number }>(items: T[], ratedIds: Set<number>): T[] {
  return [...items.filter((i) => ratedIds.has(i.id)), ...items.filter((i) => !ratedIds.has(i.id))];
}

/** The page after `last`, if any. */
export const nextPage = (last: { page: number; total_pages: number }) =>
  last.page < last.total_pages ? last.page + 1 : undefined;

const listInit = (type: string, rated: boolean, filters: ItemFilters) => ({
  params: { path: { type }, query: itemsQuery(filters, rated, PAGE_SIZE) },
});

/** Cache key of one list, for LIST-13 resets. */
export const itemsKey = (type: string, rated: boolean, filters = NO_FILTERS) =>
  $api.queryOptions('get', '/api/items/{type}', listInit(type, rated, filters)).queryKey;

/**
 * LIST-06/07: `GET /api/items/{type}`, 20 per page; `rated` is the My list variant (`rated=true`: items the
 * user rated or was shared); `filters` (section 9) are server-side query params. One cache entry per type,
 * variant and filter set (CACHE-04, D-27), loaded when its tab first shows. The previous list stays on screen
 * (`isPlaceholderData`) while a new filter set loads, so typing does not flash a spinner. A create must
 * invalidate the `['get', '/api/items/{type}']` prefix and the type stats.
 */
export function useItems(type: string, rated = false, filters = NO_FILTERS) {
  return $api.useInfiniteQuery('get', '/api/items/{type}', listInit(type, rated, filters), {
    placeholderData: keepPreviousData,
    staleTime: STALE_TIME,
    initialPageParam: 1,
    pageParamName: 'page',
    getNextPageParam: nextPage,
  });
}

const paging = {
  staleTime: STALE_TIME,
  initialPageParam: 1,
  pageParamName: 'page',
  getNextPageParam: nextPage,
} as const;

/** `GET /api/me/items`: the items the viewer rated, all types, latest rating change first. */
export function useMyItems() {
  return $api.useInfiniteQuery(
    'get',
    '/api/me/items',
    { params: { query: { per_page: PAGE_SIZE } } },
    paging,
  );
}

/** `GET /api/search?q=`: every type at once. A blank `q` is a 400, so it is never sent. */
export function useSearch(q: string) {
  return $api.useInfiniteQuery(
    'get',
    '/api/search',
    { params: { query: { q, per_page: PAGE_SIZE } } },
    { ...paging, enabled: q !== '' },
  );
}

/**
 * Calls `onNear` when the returned sentinel is within 200 px of the viewport (LIST-06). `active` off
 * disconnects; turning it on again re-reports, so a short page keeps loading until the sentinel leaves view.
 */
export function useNearEnd(active: boolean, onNear: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!active || !el) return;
    const observer = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && onNear(), {
      rootMargin: '200px',
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [active, onNear]);
  return ref;
}

export type ListTab = 'all' | 'mine';

const tabs = new Map<string, ListTab>();

/** NAV-08: the tab last chosen for a type, kept for the session (in memory: a reload forgets it). */
export const rememberedTab = (type: string): ListTab => tabs.get(type) ?? 'all';
export const rememberTab = (type: string, tab: ListTab) => void tabs.set(type, tab);

/** The error body plus the HTTP status, so the detail page can tell a 404 from a failure (DET-01). */
export type ItemError = components['schemas']['ErrorBody'] & { status: number };

/**
 * DET-01: `GET /api/items/{type}/{id}`, 5-minute cache. Same key as `$api.useQuery` (invalidate the
 * `['get', '/api/items/{type}/{id}']` prefix after an edit, FORM-11); a 404 is not retried.
 */
export function itemQuery(type: string, id: number) {
  const init = { params: { path: { type, id } } };
  return {
    queryKey: $api.queryOptions('get', '/api/items/{type}/{id}', init).queryKey,
    queryFn: async ({ signal }: { signal?: AbortSignal }) => {
      const { data, error, response } = await client.GET('/api/items/{type}/{id}', {
        ...init,
        signal,
      });
      if (data) return data;
      throw { ...error, status: response.status } satisfies ItemError;
    },
    staleTime: STALE_TIME,
    retry: (count: number, error: unknown) =>
      (error as Partial<ItemError>).status !== 404 && !isSetupRequired(error) && count < 3,
  };
}

/** `enabled` off for the create form, which has no item. */
export const useItem = (type: string, id: number, enabled = true) =>
  useQuery({ ...itemQuery(type, id), enabled });
