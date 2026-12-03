import { type QueryClient, useMutation, useQueryClient } from '@tanstack/react-query';
import { $api, client } from './api';
import {
  COMMUNITY_KEY,
  ITEMS_KEY,
  type Rating,
  STALE_TIME,
  STATS_KEY,
  VIEWER_RATINGS_KEY,
} from './items';

const NONE: Rating[] = []; // stable reference while loading

/**
 * RATE-13, LIST-14: the viewer ratings (own and shared with the user), 5-minute cache (D-28).
 * `user` and `query` carry the load state for screens that need it (detail, rating edit); the My
 * list tab shows `isError` with `retry` (a failed user request is retried first).
 */
export function useViewerRatings() {
  const user = $api.useQuery('get', '/api/user/me');
  const userId = user.data?.ID ?? 0;
  const query = $api.useQuery(
    'get',
    '/api/rating/viewer/{id}',
    { params: { path: { id: userId } } },
    { enabled: !!user.data, staleTime: STALE_TIME },
  );
  return {
    userId,
    ratings: query.data ?? NONE,
    user,
    query,
    isError: !!(user.isError || query.isError),
    retry: () => (user.isError ? user.refetch() : query.refetch()),
  };
}

/** D-27/D-28: what a rating create, edit or delete makes stale (viewer ratings, the item's community stats, lists, type counts). */
export function invalidateRatings(queryClient: QueryClient, itemId: number) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: VIEWER_RATINGS_KEY }),
    queryClient.invalidateQueries({
      queryKey: [...COMMUNITY_KEY, { params: { path: { id: itemId } } }],
    }),
    queryClient.invalidateQueries({ queryKey: ITEMS_KEY }),
    queryClient.invalidateQueries({ queryKey: STATS_KEY }),
  ]);
}

export const MAX_GRADE = 5;
export const MAX_NOTE = 1000;

/** A grade to one decimal in the locale's format (`4,5` in French, I18N-09). */
export const formatGrade = (grade: number, language: string) =>
  grade.toLocaleString(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** RATE-02: a position `x` inside a star row `width` wide to the grade (0.5 steps, clamped to 0-5). */
export function gradeAt(x: number, width: number): number {
  if (!(width > 0)) return 0;
  return Math.min(MAX_GRADE, Math.max(0, Math.ceil((x / width) * MAX_GRADE * 2) / 2));
}

/** RATE-04: i18n keys of what blocks saving. */
export function ratingErrors(grade: number, note: string): string[] {
  const errors: string[] = [];
  if (grade <= 0) errors.push('ratingRequired');
  else if (grade > MAX_GRADE) errors.push('ratingOutOfRange');
  if (note.trim().length > MAX_NOTE) errors.push('noteTooLong');
  return errors;
}

export class RatingError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }

  /**
   * Go API only (fixed in the Rust API, #179): it soft-deletes ratings but keeps the unique (user_id, item_id) index, so re-rating an
   * item after deleting its rating answers 400 `... duplicate key ... (SQLSTATE 23505)`. The Rust API answers a live duplicate with
   * the fixed text `You have already rated this item` (no SQLSTATE), matched too. The message is server text: never show it.
   */
  get duplicate() {
    return this.status === 400 && /23505|duplicate key|already rated/i.test(this.message);
  }
}

type Body = { grade: number; note: string; item_id: number };

async function send(call: Promise<{ response: Response; error?: unknown }>) {
  const { response, error } = await call;
  if (!response.ok) {
    const message = (error as { error?: string } | undefined)?.error ?? '';
    throw new RatingError(response.status, message);
  }
}

/**
 * Rating create, edit and delete (RATE-05/09/10). Each invalidates the stale queries once the call
 * settles, also on failure (a 404 on delete means the list was out of date).
 */
export function useRatingMutations() {
  const queryClient = useQueryClient();
  const onSettled = (_data: unknown, _error: unknown, v: { item_id: number }) =>
    invalidateRatings(queryClient, v.item_id);
  // The API contract declares no request body for these routes, hence the casts.
  const create = useMutation({
    mutationFn: (b: Body) => send(client.POST('/api/rating/new', { body: b as never })),
    onSettled,
  });
  const update = useMutation({
    mutationFn: ({ id, ...b }: Body & { id: number }) =>
      send(client.PUT('/api/rating/{id}', { params: { path: { id } }, body: b as never })),
    onSettled,
  });
  const remove = useMutation({
    mutationFn: ({ id }: { id: number; item_id: number }) =>
      send(client.DELETE('/api/rating/{id}', { params: { path: { id } } })),
    onSettled,
  });
  return { create, update, remove };
}
