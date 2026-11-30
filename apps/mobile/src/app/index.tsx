import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { Button } from '../components/button';
import { $api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useTheme } from '../theme';

export default function Home() {
  const { t } = useTranslation();
  const { signOut } = useAuth();
  const theme = useTheme();
  // Validates the stored token on start; offline, the persisted copy keeps the user shown.
  const { data: user } = $api.useQuery('get', '/api/user/me');

  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        padding: 24,
        backgroundColor: theme.background,
      }}
    >
      <Text style={{ color: theme.foreground, fontSize: 24, fontWeight: '600' }}>
        {t('appTitle')}
      </Text>
      <Text style={{ color: theme.mutedForeground }}>{user?.display_name || user?.email}</Text>
      <Button label={t('signOut')} onPress={signOut} />
    </View>
  );
}
