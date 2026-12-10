import type { components } from '@alacarte/api-client';
import { applyShare, HttpError, mergeShareableUsers, type ShareDiff } from '@alacarte/domain';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { $api, client } from './api';
import { invalidateRatings } from './ratings';

type Rating = components['schemas']['Rating'];

export const SHAREABLE_KEY = ['get', '/api/users/shareable'] as const;

/** SHARE-03: the users the viewer can share with, merged and sorted; fetched only while `enabled` (the sheet is open) and refetched on every open. */
export function useShareableUsers(enabled = true) {
  return $api.useQuery('get', '/api/users/shareable', undefined, {
    enabled,
    staleTime: 0,
    select: (s) => mergeShareableUsers(s),
  });
}

/** SHARE-04: the users the rating is shared with now, the author excluded. */
export const currentViewers = (rating: Rating, myId: number) =>
  (rating.viewers ?? []).map((u) => u.ID).filter((id) => id !== myId);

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
  if (!response.ok) throw new HttpError(response.status);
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
