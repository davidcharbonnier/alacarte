import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { I18nextProvider } from 'react-i18next';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ToastProvider } from '../components/toast';
import { AuthProvider, useAuth } from '../lib/auth';
import { configureGoogle } from '../lib/google';
import { i18n } from '../lib/i18n';
import { persister } from '../lib/storage';
import { ThemeProvider, useThemePreference } from '../theme';

const DAY = 24 * 60 * 60 * 1000;

// gcTime must be >= the persister maxAge or restored queries are garbage collected.
const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: DAY } } });

configureGoogle();

function Routes() {
  const { token } = useAuth();
  if (token === undefined) return null; // stored token not read yet
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!!token}>
        <Stack.Screen name="index" />
      </Stack.Protected>
      <Stack.Protected guard={!token}>
        <Stack.Screen name="sign-in" />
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
        <ThemeProvider>
          <PersistQueryClientProvider
            client={queryClient}
            persistOptions={{ persister, maxAge: DAY }}
          >
            <AuthProvider>
              <ToastProvider>
                <Status />
                <Routes />
              </ToastProvider>
            </AuthProvider>
          </PersistQueryClientProvider>
        </ThemeProvider>
      </I18nextProvider>
    </GestureHandlerRootView>
  );
}
