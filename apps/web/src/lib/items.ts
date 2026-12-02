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

/** The page after `last`, if any. */
export const nextPage = (last: ItemPage) =>
  last.page < last.total_pages ? last.page + 1 : undefined;

/**
 * LIST-06: `GET /api/items/{type}`, 20 per page. One cache entry per type (CACHE-04, D-27), so a type loads on
 * its first visit. A create must invalidate the `['get', '/api/items/{type}']` prefix and the type stats.
 */
export function useItems(type: string) {
  return $api.useInfiniteQuery(
    'get',
    '/api/items/{type}',
    { params: { path: { type }, query: { per_page: PAGE_SIZE } } },
    {
      staleTime: STALE_TIME,
      initialPageParam: 1,
      pageParamName: 'page',
      getNextPageParam: nextPage,
    },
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
