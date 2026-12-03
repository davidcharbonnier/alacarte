import type { components } from '@alacarte/api-client';
import { mergeShareableUsers, type shareDiff } from '@alacarte/domain';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { $api, client } from './api';
import { invalidateRatings } from './ratings';

type Rating = components['schemas']['Rating'];
export type ShareDiff = ReturnType<typeof shareDiff>;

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
 * SHARE-08, D-23: share first, then hide; the first failure aborts the rest (nothing runs after a
 * rejected call) and is thrown to the caller. Copy of mobile's `applyShare` (`apps/mobile/src/lib/share.ts`):
 * change both together.
 */
export async function applyShare(
  diff: ShareDiff,
  share: (ids: number[]) => Promise<void>,
  hide: (ids: number[]) => Promise<void>,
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
  ]);
}

async function send(call: Promise<{ response: Response }>) {
  const { response } = await call;
  // The server text is never shown; the UI has its own message.
  if (!response.ok) throw new Error(`share call failed: ${response.status}`);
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
