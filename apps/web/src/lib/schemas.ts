import { $api, STALE_TIME } from './api';

// D-20: the five known types use the i18n names everywhere; any other schema shows its `display_name`.
const TYPE_NAME_KEY: Record<string, string> = {
  cheese: 'cheese',
  gin: 'gin',
  wine: 'wine',
  coffee: 'coffee',
  'chili-sauce': 'chiliSauce',
};

export function typeName(name: string, displayName: string, t: (key: string) => string) {
  const key = TYPE_NAME_KEY[name];
  return key ? t(key) : displayName;
}

/** CACHE-01: one 5-minute schema cache shared by the hub and the item list; `refetch` bypasses it. */
export const useSchemas = () => $api.useQuery('get', '/api/schemas', {}, { staleTime: STALE_TIME });
