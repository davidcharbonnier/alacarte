import { PortalHost } from '@rn-primitives/portal';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { I18nextProvider, useTranslation } from 'react-i18next';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Uniwind } from 'uniwind';
import '../global.css';
import { ConnectivityGate } from '../components/connectivity-gate';
import { ToastProvider } from '../components/toast';
import { AuthProvider, useAuth } from '../lib/auth';
import { configureGoogle } from '../lib/google';
import { i18n, useFollowDeviceLanguage } from '../lib/i18n';
import { readTheme } from '../lib/preferences';
import { persister } from '../lib/storage';
import { ThemeProvider, useThemePreference } from '../lib/theme';

const DAY = 24 * 60 * 60 * 1000;

// gcTime must be >= the persister maxAge or restored queries are garbage collected.
const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: DAY } } });

configureGoogle();

// Saved theme, read synchronously and applied to Uniwind before the first render (no flash, SET-02).
const initialTheme = readTheme();
Uniwind.setTheme(initialTheme);

// Guards (NAV-02): `initialization` is the entry and the fallback route when a guard hides the
// current screen, so it re-routes after sign-in, sign-out, a setup 403 and profile completion.
function Routes() {
  const { token, setupRequired } = useAuth();
  const { t } = useTranslation();
  const ready = !!token && !setupRequired;
  useFollowDeviceLanguage();
  return (
    <Stack screenOptions={{ headerShown: false, title: t('appTitle') }}>
      <Stack.Screen name="initialization" />
      <Stack.Protected guard={!token}>
        <Stack.Screen name="auth" />
      </Stack.Protected>
      <Stack.Protected guard={!!token && setupRequired}>
        <Stack.Screen name="setup" />
      </Stack.Protected>
      <Stack.Protected guard={ready}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="items/[itemType]/index" />
        <Stack.Screen name="items/[itemType]/create" />
        <Stack.Screen name="items/[itemType]/edit/[itemId]" />
        <Stack.Screen name="items/[itemType]/[itemId]" />
        <Stack.Screen name="rating/create/[itemType]/[itemId]" />
        <Stack.Screen name="rating/edit/[ratingId]" />
        <Stack.Screen name="privacy" />
        <Stack.Screen name="my-list" />
        <Stack.Screen name="search" />
      </Stack.Protected>
    </Stack>
  );
}

// 'auto' follows the OS, not the manual override (SET-02).
function Status() {
  return <StatusBar style={useThemePreference().scheme === 'dark' ? 'light' : 'dark'} />;
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <I18nextProvider i18n={i18n}>
        <ThemeProvider initial={initialTheme}>
          <PersistQueryClientProvider
            client={queryClient}
            // buster: bump on a breaking cache shape (v2: localized schema texts).
            persistOptions={{ persister, maxAge: DAY, buster: 'schemas-v2' }}
          >
            <AuthProvider>
              <ToastProvider>
                <Status />
                <ConnectivityGate>
                  <Routes />
                </ConnectivityGate>
                <PortalHost />
              </ToastProvider>
            </AuthProvider>
          </PersistQueryClientProvider>
        </ThemeProvider>
      </I18nextProvider>
    </GestureHandlerRootView>
  );
}
