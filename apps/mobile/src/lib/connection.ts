import NetInfo from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { config } from './config';
import { createConnectivity, probeHealth } from './connectivity';

// App-wide singleton, started at import so monitoring begins before the first frame (APP-04).
export const connection = createConnectivity({
  netinfo: NetInfo,
  probe: () => probeHealth(config.apiBaseUrl),
});
connection.start();

// React Native has no window online/offline events: tell Query, so queries pause while the panel
// blocks the app (OFF-07) and refetch when the connection returns.
onlineManager.setEventListener((setOnline) =>
  connection.subscribe(() => setOnline(connection.getState() === 'online')),
);
