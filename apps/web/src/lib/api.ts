import { createApiClient } from '@alacarte/api-client';
import { getToken, signOut } from './auth/session';
import { config } from './config';

export const { client, $api } = createApiClient(config.apiUrl);

/** CACHE-01/03: schemas, item lists and community stats stay fresh for 5 minutes. */
export const STALE_TIME = 5 * 60 * 1000;

/** CACHE-05: a request that has not finished after 30 s is aborted. */
export const REQUEST_TIMEOUT = 30_000;

// Bearer JWT on every request; the token is read per call so sign-in/out needs no client rebuild.
client.use({
  onRequest({ request }) {
    const token = getToken();
    if (token) request.headers.set('Authorization', `Bearer ${token}`);
    return new Request(request, {
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(REQUEST_TIMEOUT)]),
    });
  },
  // An expired or revoked JWT ends the session (AUTH-14). On /auth a 401 is a failed sign-in: no reload loop.
  onResponse({ response }) {
    if (response.status === 401 && location.pathname !== '/auth') signOut();
  },
});
