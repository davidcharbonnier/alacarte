import type { components } from '@alacarte/api-client';
import { MAX_GRADE } from '@alacarte/ui/components/star-rating';
import { type QueryClient, useMutation, useQueryClient } from '@tanstack/react-query';
import { $api, client, STALE_TIME } from './api';
import { COMMUNITY_KEY, ITEMS_KEY, MY_ITEMS_KEY, STATS_KEY, VIEWER_RATINGS_KEY } from './items';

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

/** Home: the newest own and shared-with-me ratings of the given (active) types, newest edit first. */
export function recentRatings<S extends { id: number }>(
  ratings: Rating[],
  schemas: S[],
  limit = 10,
) {
  return ratings
    .flatMap((rating) => {
      const schema = schemas.find((s) => s.id === rating.item.schema_id);
      return schema ? [{ rating, schema }] : [];
    })
    .sort((a, b) => Date.parse(b.rating.UpdatedAt) - Date.parse(a.rating.UpdatedAt))
    .slice(0, limit);
}

/** One decimal in the app language (`4,5` in French, I18N-09), for `averageRating`'s `{{rating}}`. */
export const formatGrade = (language: string, grade: number) =>
  new Intl.NumberFormat(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(
    grade,
  );

export { gradeAt, gradeForKey } from '@alacarte/ui/components/star-input';
export { MAX_GRADE };
export const MAX_NOTE = 1000;

/** RATE-04: i18n keys of what blocks saving. */
export function ratingErrors(grade: number, note: string): string[] {
  const errors: string[] = [];
  if (grade <= 0) errors.push('ratingRequired');
  else if (grade > MAX_GRADE) errors.push('ratingOutOfRange');
  if (note.trim().length > MAX_NOTE) errors.push('noteTooLong');
  return errors;
}

/**
 * D-27/D-28: what a rating create, edit or delete makes stale (viewer ratings, the item's community stats, lists, type counts). Item data has no rating fields, so the item detail query stays.
 * The detail page is not mounted behind the rating screens, so viewer ratings and the item's stats are refetched even when inactive (`refetchType: 'all'`): the save then waits for fresh data and going back never shows the old card.
 */
export function invalidateRatings(queryClient: QueryClient, itemId: number) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: VIEWER_RATINGS_KEY, refetchType: 'all' }),
    queryClient.invalidateQueries({
      queryKey: [...COMMUNITY_KEY, { params: { path: { id: itemId } } }],
      refetchType: 'all',
    }),
    queryClient.invalidateQueries({ queryKey: ITEMS_KEY }),
    queryClient.invalidateQueries({ queryKey: STATS_KEY }),
    queryClient.invalidateQueries({ queryKey: MY_ITEMS_KEY }),
  ]);
}

export class RatingError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }

  /**
   * Issue #179, Go API only (fixed in the Rust API): it soft-deletes ratings but keeps the unique (user_id, item_id) index, so
   * re-rating an item after deleting its rating answers 400 `... duplicate key ... (SQLSTATE 23505)`.
   * The Rust API answers a live duplicate with the fixed text `You have already rated this item` (no SQLSTATE), matched too.
   * The message is server text: use this flag, never show it.
   */
  get duplicate() {
    return this.status === 400 && /23505|duplicate key|already rated/i.test(this.message);
  }
}

type Body = { grade: number; note: string; item_id: number };

async function send(call: Promise<{ response: Response; error?: unknown }>) {
  const { response, error } = await call;
  if (!response.ok) {
    throw new RatingError(response.status, (error as { error?: string } | undefined)?.error ?? '');
  }
}

/**
 * RATE-05/09/10: create, edit and delete options. Each invalidates once the call settles, also on
 * failure (a 404 on delete means the list was out of date). The API contract declares no request
 * body for create and edit, hence the casts.
 */
export function ratingMutations(queryClient: QueryClient) {
  const onSettled = (_data: unknown, _error: unknown, v: { item_id: number }) =>
    invalidateRatings(queryClient, v.item_id);
  return {
    create: {
      mutationFn: (b: Body) => send(client.POST('/api/rating/new', { body: b as never })),
      onSettled,
    },
    update: {
      mutationFn: ({ id, ...b }: Body & { id: number }) =>
        send(client.PUT('/api/rating/{id}', { params: { path: { id } }, body: b as never })),
      onSettled,
    },
    remove: {
      mutationFn: ({ id }: { id: number; item_id: number }) =>
        send(client.DELETE('/api/rating/{id}', { params: { path: { id } } })),
      onSettled,
    },
  };
}

export function useRatingMutations() {
  const options = ratingMutations(useQueryClient());
  return {
    create: useMutation(options.create),
    update: useMutation(options.update),
    remove: useMutation(options.remove),
  };
}
