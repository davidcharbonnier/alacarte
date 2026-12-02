import { Redirect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, View } from 'react-native';
import { Screen } from '../components/screen';
import { useAuth } from '../lib/auth';
import { spacing, useTheme } from '../theme';

/** Startup (START-01/02): spinner until the session is restored, then NAV-02 routing. Also the fallback route when a guard hides the current screen. */
export default function Initialization() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { token, setupRequired } = useAuth();
  if (token !== undefined) {
    return <Redirect href={!token ? '/auth' : setupRequired ? '/setup' : '/home'} />;
  }
  return (
    <Screen>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md }}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={{ color: theme.mutedForeground }}>{t('restoringSession')}</Text>
      </View>
    </Screen>
  );
}
