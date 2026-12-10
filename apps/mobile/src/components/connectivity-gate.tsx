import { Button } from '@alacarte/ui-native/components/button';
import { StatePanel } from '@alacarte/ui-native/components/state-panel';
import { Text } from '@alacarte/ui-native/components/text';
import CloudOff from 'lucide-react-native/icons/cloud-off';
import WifiOff from 'lucide-react-native/icons/wifi-off';
import { type ReactNode, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';
import { connection } from '../lib/connection';
import { Screen } from './screen';

/**
 * Full-screen blocking panel (OFF-05, D-03 strict parity): covers every route, sign-in included,
 * whenever the app is not online. The app stays mounted underneath, so a restored connection
 * brings it back where it was. While the first check runs (`checking`) the panel shows only a
 * spinner, so `checkingConnection` is never visible (START-03).
 */
export function ConnectivityGate({ children }: { children: ReactNode }) {
  const state = useSyncExternalStore(connection.subscribe, connection.getState);
  const { t } = useTranslation();
  const [retrying, setRetrying] = useState(false);
  const blocked = state !== 'online';

  const retry = async () => {
    setRetrying(true);
    await connection.recheck().catch(() => {});
    setRetrying(false);
  };

  const networkOffline = state === 'networkOffline';
  return (
    <View className="flex-1">
      <View
        className="flex-1"
        importantForAccessibility={blocked ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={blocked}
      >
        {children}
      </View>
      {blocked && (
        <View className="bg-background absolute inset-0">
          {state === 'checking' ? (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator size="large" colorClassName="accent-primary" />
            </View>
          ) : (
            <Screen>
              <View className="flex-1 justify-center">
                <StatePanel
                  error={networkOffline}
                  icon={networkOffline ? WifiOff : CloudOff}
                  title={t(networkOffline ? 'noInternetConnectionTitle' : 'serverUnavailableTitle')}
                  body={t(
                    networkOffline
                      ? 'noInternetConnectionDescription'
                      : 'serverUnavailableDescription',
                  )}
                  action={
                    <Button onPress={retry} disabled={retrying}>
                      {retrying ? (
                        <ActivityIndicator colorClassName="accent-primary-foreground" />
                      ) : null}
                      <Text>{t('retry')}</Text>
                    </Button>
                  }
                />
              </View>
            </Screen>
          )}
        </View>
      )}
    </View>
  );
}
