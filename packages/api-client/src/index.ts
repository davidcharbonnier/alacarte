import createClient from 'openapi-fetch';
import createQueryClient from 'openapi-react-query';
import type { paths } from './schema';

export type { Middleware } from 'openapi-fetch';
export type { components, paths } from './schema';

export function createApiClient(baseUrl: string) {
  const client = createClient<paths>({ baseUrl });
  return { client, $api: createQueryClient(client) };
}
