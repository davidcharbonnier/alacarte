import type { QueryClient } from '@tanstack/react-query';
import { $api, client } from './api';

/** PROF-05: `GET /profile/check-display-name`. Rejects when the request fails (D-16). */
export async function checkDisplayName(name: string): Promise<boolean> {
  const { data } = await client.GET('/profile/check-display-name', {
    params: { query: { display_name: name } },
  });
  if (!data) throw new Error('availability check failed');
  return data.available;
}

/** PROF-09: `POST /profile/complete`, then forget the cached user so the guards read the completed profile. */
export async function completeProfile(
  queryClient: QueryClient,
  body: { display_name: string; discoverable: boolean },
) {
  const { error } = await client.POST('/profile/complete', { body });
  if (error) throw new Error(error.error);
  queryClient.removeQueries({ queryKey: $api.queryOptions('get', '/api/user/me').queryKey });
}
