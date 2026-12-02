import { createApiClient } from '@alacarte/api-client';
import { config } from './config';
import { connection } from './connection';
import { getToken } from './token';

export const { client, $api } = createApiClient(config.apiBaseUrl);

// Bearer JWT on every request; the token is read per call so sign-in/out needs no client rebuild.
client.use({
  async onRequest({ request }) {
    const token = await getToken();
    if (token) request.headers.set('Authorization', `Bearer ${token}`);
    return request;
  },
});

// OFF-04: a transport failure (no response) re-checks connectivity at once. Aborts are ours
// (timeouts, cancelled queries), not a sign the server is down.
client.use({
  onError({ error }) {
    if (!(error instanceof Error && error.name === 'AbortError')) connection.transportError();
  },
});
