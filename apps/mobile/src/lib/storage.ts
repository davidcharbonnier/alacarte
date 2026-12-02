import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { createMMKV } from 'react-native-mmkv';

const mmkv = createMMKV({ id: 'query-cache' });

// Theme and language (SET-02/03): a separate store, so sign-out wiping the query cache never touches it.
export const prefs = createMMKV({ id: 'preferences' });

// Offline cache: the persisted query cache survives restarts and is wiped on sign-out.
export const persister = createSyncStoragePersister({
  storage: {
    getItem: (key) => mmkv.getString(key) ?? null,
    setItem: (key, value) => mmkv.set(key, value),
    removeItem: (key) => {
      mmkv.remove(key);
    },
  },
});
