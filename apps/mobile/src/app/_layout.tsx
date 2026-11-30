import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { I18nextProvider } from 'react-i18next';
import { AuthProvider, useAuth } from '../lib/auth';
import { configureGoogle } from '../lib/google';
import { i18n } from '../lib/i18n';
import { persister } from '../lib/storage';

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

export default function RootLayout() {
  return (
    <I18nextProvider i18n={i18n}>
      <PersistQueryClientProvider client={queryClient} persistOptions={{ persister, maxAge: DAY }}>
        <AuthProvider>
          <StatusBar style="auto" />
          <Routes />
        </AuthProvider>
      </PersistQueryClientProvider>
    </I18nextProvider>
  );
}
