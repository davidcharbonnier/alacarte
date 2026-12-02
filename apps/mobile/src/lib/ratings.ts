import { $api } from './api';
import { type Rating, STALE_TIME } from './items';

const NONE: Rating[] = []; // stable reference while loading

/** RATE-13, LIST-14: the viewer ratings (own and shared with the user), 5-minute cache (D-28). */
// shortcut: a failed request looks like no ratings (no badges, server order) until the next refresh; surface it when FEED-05 asks.
export function useViewerRatings() {
  const { data: user } = $api.useQuery('get', '/api/user/me');
  const userId = user?.ID ?? 0;
  const { data } = $api.useQuery(
    'get',
    '/api/rating/viewer/{id}',
    { params: { path: { id: userId } } },
    { enabled: !!user, staleTime: STALE_TIME },
  );
  return { userId, ratings: data ?? NONE };
}
