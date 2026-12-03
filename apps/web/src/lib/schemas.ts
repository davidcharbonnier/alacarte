import { $api, STALE_TIME } from './api';

export { typeName } from '@alacarte/domain';

/** CACHE-01: one 5-minute schema cache shared by the hub and the item list; `refetch` bypasses it. */
export const useSchemas = () => $api.useQuery('get', '/api/schemas', {}, { staleTime: STALE_TIME });
