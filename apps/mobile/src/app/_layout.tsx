import { PortalHost } from '@rn-primitives/portal';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { I18nextProvider, useTranslation } from 'react-i18next';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../global.css';
import { ConnectivityGate } from '../components/connectivity-gate';
import { ToastProvider } from '../components/toast';
import { UserMenu } from '../components/user-menu';
import { AuthProvider, useAuth } from '../lib/auth';
import { configureGoogle } from '../lib/google';
import { i18n } from '../lib/i18n';
import { readTheme } from '../lib/preferences';
import { persister } from '../lib/storage';
import { ThemeProvider, useTheme, useThemePreference } from '../theme';

const DAY = 24 * 60 * 60 * 1000;

// gcTime must be >= the persister maxAge or restored queries are garbage collected.
const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: DAY } } });

configureGoogle();

// Saved theme, read synchronously before the first render (no flash, SET-02).
const initialTheme = readTheme();

// Screens with the avatar menu (BAR-05); every other screen has no header (BAR-04).
const withAvatar = { headerShown: true, headerRight: () => <UserMenu /> };

// Guards (NAV-02): `initialization` is the entry and the fallback route when a guard hides the
// current screen, so it re-routes after sign-in, sign-out, a setup 403 and profile completion.
function Routes() {
  const { token, setupRequired } = useAuth();
  const theme = useTheme();
  const { t } = useTranslation();
  const ready = !!token && !setupRequired;
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        title: t('appTitle'),
        headerStyle: { backgroundColor: theme.background },
        headerTintColor: theme.foreground,
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen name="initialization" />
      <Stack.Screen name="trial" />
      <Stack.Protected guard={!token}>
        <Stack.Screen name="auth" />
      </Stack.Protected>
      <Stack.Protected guard={!!token && setupRequired}>
        <Stack.Screen name="setup" />
      </Stack.Protected>
      <Stack.Protected guard={ready}>
        <Stack.Screen name="home" options={withAvatar} />
        <Stack.Screen name="items/[itemType]/index" options={withAvatar} />
        <Stack.Screen name="items/[itemType]/create" />
        <Stack.Screen name="items/[itemType]/edit/[itemId]" />
        <Stack.Screen name="items/[itemType]/[itemId]" options={withAvatar} />
        <Stack.Screen name="rating/create/[itemType]/[itemId]" />
        <Stack.Screen name="rating/edit/[ratingId]" />
        <Stack.Screen name="settings" />
        <Stack.Screen name="privacy" />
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
            persistOptions={{ persister, maxAge: DAY }}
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
