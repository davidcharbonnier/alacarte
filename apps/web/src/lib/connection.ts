import { config } from './config';
import { createServerStatus, probeHealth } from './server-status';

export const connection = createServerStatus({ probe: () => probeHealth(config.apiUrl) });

/** First check at startup (state stays `online` until it fails), then re-check on the browser's online/offline events. */
export function startConnection() {
  window.addEventListener('online', () => void connection.check());
  window.addEventListener('offline', () => void connection.check());
  void connection.check();
}
