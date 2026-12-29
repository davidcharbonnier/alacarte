import { type QueryClient, useMutation, useQueryClient } from '@tanstack/react-query';
import { $api, client } from './api';
import { COMMUNITY_KEY, ITEMS_KEY, MY_ITEMS_KEY, STATS_KEY, VIEWER_RATINGS_KEY } from './items';
import { SHAREABLE_KEY, send } from './share';

/** PRIV-10, D-28: a bulk change touches an unknown set of ratings, so every prefix goes stale. Copy of mobile's `invalidatePrivacy`: change both together. */
export function invalidatePrivacy(queryClient: QueryClient) {
  return Promise.all(
    [VIEWER_RATINGS_KEY, COMMUNITY_KEY, ITEMS_KEY, STATS_KEY, SHAREABLE_KEY, MY_ITEMS_KEY].map(
      (queryKey) => queryClient.invalidateQueries({ queryKey }),
    ),
  );
}

/** PRIV-03/05/06 calls; the bulk ones invalidate once settled, also after a failure. */
export function usePrivacyActions() {
  const queryClient = useQueryClient();
  const onSettled = () => invalidatePrivacy(queryClient);
  const discoverable = useMutation({
    mutationFn: (value: boolean) =>
      send(client.PATCH('/api/user/me', { body: { discoverable: value } })),
    onSuccess: (data) =>
      queryClient.setQueryData($api.queryOptions('get', '/api/user/me').queryKey, data.user),
  });
  const makeAllPrivate = useMutation({
    mutationFn: () => send(client.PUT('/api/rating/bulk/private')),
    onSettled,
  });
  const unshareUser = useMutation({
    mutationFn: (userId: number) =>
      send(
        client.PUT('/api/rating/bulk/unshare/{user_id}', { params: { path: { user_id: userId } } }),
      ),
    onSettled,
  });
  return { discoverable, makeAllPrivate, unshareUser };
}

/**
 * PRIV-07: one chip per item type of the shared ratings (first-appearance order, count of shared
 * ratings); a type without a name is left out. The page shows them only when there are two or more.
 */
export function typeChips(
  shared: { item: { schema_id: number } }[],
  nameOf: (schemaId: number) => string | undefined,
) {
  const counts = new Map<number, number>();
  for (const { item } of shared) counts.set(item.schema_id, (counts.get(item.schema_id) ?? 0) + 1);
  return [...counts].flatMap(([id, count]) => {
    const name = nameOf(id);
    return name ? [{ id, name, count }] : [];
  });
}
