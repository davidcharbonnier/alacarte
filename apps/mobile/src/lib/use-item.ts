import { HttpError } from '@alacarte/domain';
import { useQuery } from '@tanstack/react-query';
import { client } from './api';
import { ITEM_KEY, type Item, STALE_TIME } from './items';

/** Key of one item (under ITEM_KEY). */
export const itemKey = (type: string, id: number) => [...ITEM_KEY, { type, id }] as const;

/**
 * `GET /api/items/{type}/{id}`: the item, `null` when the API answers 404 (DET-01), any other
 * failure throws. Not `$api.useQuery`, which hides the status.
 */
export function useItem(type: string, id: number, enabled = true) {
  return useQuery({
    queryKey: itemKey(type, id),
    staleTime: STALE_TIME,
    enabled,
    queryFn: async ({ signal }): Promise<Item | null> => {
      const { data, response } = await client.GET('/api/items/{type}/{id}', {
        params: { path: { type, id } },
        signal,
      });
      if (response.status === 404) return null;
      if (!data) throw new HttpError(response.status);
      return data;
    },
  });
}
