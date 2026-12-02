import type { components } from '@alacarte/api-client';
import { useEffect, useRef } from 'react';
import { $api, STALE_TIME } from './api';

type ItemPage = components['schemas']['ItemPage'];

/** CACHE-05: default page size. */
export const PAGE_SIZE = 20;

/** Items of every loaded page in server order (LIST-15); one that moved to a later page between two fetches shows once. */
export function mergePages(pages: ItemPage[]) {
  const seen = new Set<number>();
  return pages.flatMap((p) => p.items).filter((i) => !seen.has(i.id) && seen.add(i.id));
}

/** LIST-07: items the user rated first, then the shared-only ones, each group in server order. */
// shortcut: reorders the loaded pages only, so a later page can move rows up; upgrade when the API sorts it.
export function personalFirst<T extends { id: number }>(items: T[], ratedIds: Set<number>): T[] {
  return [...items.filter((i) => ratedIds.has(i.id)), ...items.filter((i) => !ratedIds.has(i.id))];
}

/** The page after `last`, if any. */
export const nextPage = (last: ItemPage) =>
  last.page < last.total_pages ? last.page + 1 : undefined;

const listInit = (type: string, rated: boolean) => ({
  params: { path: { type }, query: { per_page: PAGE_SIZE, ...(rated && { rated }) } },
});

/** Cache key of one list, for LIST-13 resets. */
export const itemsKey = (type: string, rated: boolean) =>
  $api.queryOptions('get', '/api/items/{type}', listInit(type, rated)).queryKey;

/**
 * LIST-06/07: `GET /api/items/{type}`, 20 per page; `rated` is the My list variant (`rated=true`: items the
 * user rated or was shared). One cache entry per type and variant (CACHE-04, D-27), loaded when its tab first
 * shows. A create must invalidate the `['get', '/api/items/{type}']` prefix and the type stats.
 */
export function useItems(type: string, rated = false) {
  return $api.useInfiniteQuery('get', '/api/items/{type}', listInit(type, rated), {
    staleTime: STALE_TIME,
    initialPageParam: 1,
    pageParamName: 'page',
    getNextPageParam: nextPage,
  });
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
