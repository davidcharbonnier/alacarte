import { createApiClient } from '@alacarte/api-client';
import { config } from './config';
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
