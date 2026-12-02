import { type ReactNode, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { connection } from '../lib/connection';
import { spacing, useTheme } from '../theme';
import { Button } from './button';
import { Icon } from './icon';
import { Screen } from './screen';

/**
 * Full-screen blocking panel (OFF-05, D-03 strict parity): covers every route, sign-in included,
 * whenever the app is not online. The app stays mounted underneath, so a restored connection
 * brings it back where it was. While the first check runs (`checking`) the panel shows only a
 * spinner, so `checkingConnection` is never visible (START-03).
 */
export function ConnectivityGate({ children }: { children: ReactNode }) {
  const state = useSyncExternalStore(connection.subscribe, connection.getState);
  const theme = useTheme();
  const { t } = useTranslation();
  const [retrying, setRetrying] = useState(false);
  const blocked = state !== 'online';

  const retry = async () => {
    setRetrying(true);
    await connection.recheck().catch(() => {});
    setRetrying(false);
  };

  const networkOffline = state === 'networkOffline';
  const color = networkOffline ? theme.destructive : theme.warning;
  return (
    <View style={{ flex: 1 }}>
      <View
        style={{ flex: 1 }}
        importantForAccessibility={blocked ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={blocked}
      >
        {children}
      </View>
      {blocked && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.background }]}>
          {state === 'checking' ? (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <ActivityIndicator size="large" color={theme.primary} />
            </View>
          ) : (
            <Screen>
              <View
                style={{
                  flex: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: spacing.md,
                }}
              >
                <Icon name={networkOffline ? 'wifi-off' : 'cloud-off'} size={64} color={color} />
                <Text
                  accessibilityRole="header"
                  style={{
                    color: theme.foreground,
                    fontSize: 24,
                    fontWeight: '600',
                    textAlign: 'center',
                  }}
                >
                  {t(networkOffline ? 'noInternetConnectionTitle' : 'serverUnavailableTitle')}
                </Text>
                <Text style={{ color: theme.mutedForeground, textAlign: 'center' }}>
                  {t(
                    networkOffline
                      ? 'noInternetConnectionDescription'
                      : 'serverUnavailableDescription',
                  )}
                </Text>
                <Button
                  label={t('retry')}
                  onPress={retry}
                  disabled={retrying}
                  leading={
                    retrying ? <ActivityIndicator color={theme.primaryForeground} /> : undefined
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
