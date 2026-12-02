import { $api, STALE_TIME } from './api';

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
