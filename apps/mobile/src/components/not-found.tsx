import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { spacing, useTheme } from '../theme';
import { Button } from './button';
import { Icon } from './icon';
import { Screen } from './screen';

/** User-facing not-found (NAV-05, D-12); also shown for a non-numeric id (NAV-04). */
export function NotFound() {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  return (
    <Screen>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md }}>
        <Icon name="search-off" size={64} color={theme.mutedForeground} />
        <Text
          accessibilityRole="header"
          style={{ color: theme.foreground, fontSize: 24, fontWeight: '600' }}
        >
          {t('pageNotFound')}
        </Text>
        <Text style={{ color: theme.mutedForeground, textAlign: 'center' }}>
          {t('pageNotFoundDescription')}
        </Text>
        <Button label={t('home')} onPress={() => router.replace('/')} />
      </View>
    </Screen>
  );
}
