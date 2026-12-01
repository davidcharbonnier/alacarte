import { createApiClient } from '@alacarte/api-client';
import { getToken, signOut } from './auth/session';
import { config } from './config';

export const { client, $api } = createApiClient(config.apiUrl);

// Bearer JWT on every request; the token is read per call so sign-in/out needs no client rebuild.
client.use({
  onRequest({ request }) {
    const token = getToken();
    if (token) request.headers.set('Authorization', `Bearer ${token}`);
    return request;
  },
  // An expired or revoked JWT ends the session (AUTH-14). On /login a 401 is a failed sign-in: no reload loop.
  onResponse({ response }) {
    if (response.status === 401 && location.pathname !== '/login') signOut();
  },
});
