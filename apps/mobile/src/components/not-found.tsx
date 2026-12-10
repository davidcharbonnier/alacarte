import { Button } from '@alacarte/ui-native/components/button';
import { StatePanel } from '@alacarte/ui-native/components/state-panel';
import { Text } from '@alacarte/ui-native/components/text';
import { useRouter } from 'expo-router';
import SearchX from 'lucide-react-native/icons/search-x';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Screen } from './screen';

/** User-facing not-found (NAV-05, D-12); also shown for a non-numeric id (NAV-04). */
export function NotFound() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <Screen>
      <View className="flex-1 justify-center">
        <StatePanel
          icon={SearchX}
          title={t('pageNotFound')}
          body={t('pageNotFoundDescription')}
          action={
            <Button onPress={() => router.replace('/')}>
              <Text>{t('home')}</Text>
            </Button>
          }
        />
      </View>
    </Screen>
  );
}
