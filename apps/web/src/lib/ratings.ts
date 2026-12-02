import type { components } from '@alacarte/api-client';
import { $api, STALE_TIME } from './api';

type Rating = components['schemas']['Rating'];

/** RATE-13, LIST-14: the signed-in user's viewer ratings, served from the 5-minute cache while fresh (D-28). Badges of the My list tab read it. */
export function useViewerRatings() {
  const { data: user } = $api.useQuery('get', '/api/user/me');
  return $api.useQuery(
    'get',
    '/api/rating/viewer/{id}',
    { params: { path: { id: user?.ID ?? 0 } } },
    { enabled: !!user, staleTime: STALE_TIME },
  );
}

/** CACHE-03: community aggregate of one item; a failed request is dropped (D-08), so no retry. */
export function useCommunityStats(itemId: number) {
  return $api.useQuery(
    'get',
    '/api/stats/community/{id}',
    { params: { path: { id: itemId } } },
    { staleTime: STALE_TIME, retry: false },
  );
}

/** DET-08/09, RATE-12: the viewer's first own rating of the item, and everyone else's (the endpoint returns only what is shared with them). */
export function itemRatings(ratings: Rating[], itemId: number, userId: number) {
  const ofItem = ratings.filter((r) => r.item_id === itemId);
  return {
    mine: ofItem.find((r) => r.user_id === userId),
    others: ofItem.filter((r) => r.user_id !== userId),
  };
}

/** One decimal in the app language (`4,5` in French, I18N-09), for `averageRating`'s `{{rating}}`. */
export const formatGrade = (language: string, grade: number) =>
  new Intl.NumberFormat(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(
    grade,
  );
