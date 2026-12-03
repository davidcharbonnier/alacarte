import { HttpError } from '@alacarte/domain';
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

/** SET-05: `PATCH /api/user/me`; caches the updated user and returns null, else the failure (`HttpError` of the status, or the error when there was no response; `failureKey`). */
export async function updateDisplayName(
  queryClient: QueryClient,
  name: string,
): Promise<null | Error> {
  // Not `instanceof Error`: a DOMException (timeout) is not one in every realm.
  const done = await client.PATCH('/api/user/me', { body: { display_name: name } }).then(
    (res) => ({ res }),
    (error: Error) => ({ error }),
  );
  if ('error' in done) return done.error;
  const { data, response } = done.res;
  if (!data) return new HttpError(response.status);
  queryClient.setQueryData($api.queryOptions('get', '/api/user/me').queryKey, data.user);
  return null;
}
