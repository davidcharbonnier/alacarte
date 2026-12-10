import { Text } from '@alacarte/ui-native/components/text';
import { Redirect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';
import { Screen } from '../components/screen';
import { useAuth } from '../lib/auth';

/** Startup (START-01/02): spinner until the session is restored, then NAV-02 routing. Also the fallback route when a guard hides the current screen. */
export default function Initialization() {
  const { t } = useTranslation();
  const { token, setupRequired } = useAuth();
  if (token !== undefined) {
    return <Redirect href={!token ? '/auth' : setupRequired ? '/setup' : '/home'} />;
  }
  return (
    <Screen>
      <View className="flex-1 items-center justify-center gap-4">
        <ActivityIndicator size="large" colorClassName="accent-primary" />
        <Text className="text-muted-foreground">{t('restoringSession')}</Text>
      </View>
    </Screen>
  );
}
