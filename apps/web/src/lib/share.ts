import type { components } from '@alacarte/api-client';
import { mergeShareableUsers, type shareDiff } from '@alacarte/domain';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { $api, client } from './api';
import { invalidateRatings } from './ratings';

type Rating = components['schemas']['Rating'];
type User = components['schemas']['User'];
export type ShareDiff = ReturnType<typeof shareDiff>;

export const SHAREABLE_KEY = ['get', '/api/users/shareable'] as const;

/** SHARE-03: the users the viewer can share with, merged and sorted; refetched on every open. */
export function useShareableUsers() {
  return $api.useQuery('get', '/api/users/shareable', undefined, {
    staleTime: 0,
    select: (s) => mergeShareableUsers(s),
  });
}

/** SHARE-04: the users the rating is shared with now, the author excluded. */
export const currentViewers = (rating: Rating, myId: number) =>
  (rating.viewers ?? []).map((u) => u.ID).filter((id) => id !== myId);

/**
 * #133/#148 carry-over: a current viewer who is not in the shareable list (not discoverable, never
 * shared with the user) is added, so the dialog can still show and remove them. Copy of mobile's
 * `withViewers` (`apps/mobile/src/lib/share.ts`): change both together (#193 moves it to the domain).
 */
export function withViewers(users: User[], viewers: User[], myId: number): User[] {
  const known = new Set(users.map((u) => u.ID));
  const missing = viewers.filter((v) => v.ID !== myId && !known.has(v.ID));
  return mergeShareableUsers({ previous_connections: missing, discoverable: users });
}

/**
 * SHARE-08, D-23: share first, then hide; the first failure aborts the rest (nothing runs after a
 * rejected call) and is thrown to the caller. Copy of mobile's `applyShare` (`apps/mobile/src/lib/share.ts`):
 * change both together.
 */
export async function applyShare(
  diff: ShareDiff,
  share: (ids: number[]) => Promise<unknown>,
  hide: (ids: number[]) => Promise<unknown>,
) {
  if (diff.share.length > 0) await share(diff.share);
  if (diff.hide.length > 0) await hide(diff.hide);
}

/** SHARE-09: the success toast key and its count for what the diff did (copy of mobile's `shareToast`). */
export function shareToast(diff: ShareDiff) {
  if (diff.share.length > 0 && diff.hide.length > 0) return { key: 'sharingPreferencesUpdated' };
  if (diff.hide.length > 0) return { key: 'ratingUnsharedFromUsers', count: diff.hide.length };
  return { key: 'shareRatingSuccess' };
}

/**
 * D-28, DET-10: what a sharing change makes stale: everything a rating change does plus the item's
 * `GET /api/rating/{id}` entry (that route takes an item id).
 */
export function invalidateSharing(queryClient: ReturnType<typeof useQueryClient>, itemId: number) {
  return Promise.all([
    invalidateRatings(queryClient, itemId),
    queryClient.invalidateQueries({
      queryKey: ['get', '/api/rating/{id}', { params: { path: { id: itemId } } }],
    }),
    queryClient.invalidateQueries({ queryKey: SHAREABLE_KEY }),
  ]);
}

/** Resolves to the response body; a non-2xx throws. The server text is never shown, the UI has its own message. */
export async function send<T>(call: Promise<{ data?: T; response: Response }>) {
  const { data, response } = await call;
  if (!response.ok) throw new Error(`call failed: ${response.status}`);
  return data as T;
}

/** Share and hide calls for one rating. Invalidates once settled, also after a partial failure. */
export function useShareRating() {
  const queryClient = useQueryClient();
  // The API contract declares no request body for these routes, hence the casts.
  return useMutation({
    mutationFn: ({ id, diff }: { id: number; item_id: number; diff: ShareDiff }) =>
      applyShare(
        diff,
        (user_ids) =>
          send(
            client.PUT('/api/rating/{id}/share', {
              params: { path: { id } },
              body: { user_ids } as never,
            }),
          ),
        (user_ids) =>
          send(
            client.PUT('/api/rating/{id}/hide', {
              params: { path: { id } },
              body: { user_ids } as never,
            }),
          ),
      ),
    onSettled: (_data, _error, v) => invalidateSharing(queryClient, v.item_id),
  });
}
