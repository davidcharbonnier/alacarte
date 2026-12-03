import { createApiClient } from '@alacarte/api-client';
import { statusMiddleware } from '@alacarte/api-client/status';
import { config } from './config';
import { connection } from './connection';
import { timeoutMiddleware } from './timeout';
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

// OFF-04: a transport failure (no response) re-checks connectivity at once. Aborts are cancelled
// queries, not a sign the server is down; a timeout arrives as `TimeoutError` (see `timeout.ts`,
// registered after this middleware so its onError runs first) and does re-check.
client.use({
  onError({ error }) {
    if (!(error instanceof Error && error.name === 'AbortError')) connection.transportError();
  },
});

// CACHE-06: queries reject with the bare error body; this adds the status so the cause line can tell a 4xx from a 5xx.
client.use(statusMiddleware);

// CACHE-05: 30 s request timeout.
client.use(timeoutMiddleware());
