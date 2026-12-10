import { Button } from '@alacarte/ui-native/components/button';
import { Icon } from '@alacarte/ui-native/components/icon';
import { LogoMark } from '@alacarte/ui-native/components/logo-mark';
import { Text } from '@alacarte/ui-native/components/text';
import { Image } from 'expo-image';
import Lock from 'lucide-react-native/icons/lock';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';
import { Card } from '../components/card';
import { Screen } from '../components/screen';
import { useAuth } from '../lib/auth';
import { GoogleError, SignInError } from '../lib/sign-in-error';

export default function SignIn() {
  const { t } = useTranslation();
  const { signIn } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onPress() {
    setBusy(true);
    setError(null);
    try {
      await signIn();
    } catch (e) {
      setError(
        e instanceof GoogleError
          ? t(e.key)
          : e instanceof SignInError && e.message
            ? e.message
            : t('signInFailed'),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View className="flex-1 justify-center gap-6">
        <View className="items-center gap-3">
          <LogoMark size={72} />
          <Text variant="h3" role="heading" className="text-center text-3xl">
            {t('welcomeTitle')}
          </Text>
          <Text className="text-muted-foreground text-center">{t('welcomeSubtitle')}</Text>
        </View>
        {error && (
          <View accessibilityRole="alert" className="bg-destructive rounded-lg p-3">
            <Text className="text-destructive-foreground">{error}</Text>
          </View>
        )}
        <Button size="lg" onPress={onPress} disabled={busy}>
          {busy ? (
            <ActivityIndicator colorClassName="accent-primary-foreground" />
          ) : (
            <Image
              accessibilityElementsHidden
              source={require('../../assets/google-mark.svg')}
              style={{ width: 20, height: 20 }}
            />
          )}
          <Text>{t(busy ? 'signingIn' : 'continueWithGoogle')}</Text>
        </Button>
        <Card>
          <View className="flex-row items-center gap-3">
            <Icon as={Lock} className="text-primary" />
            <View className="flex-1 gap-1">
              <Text className="font-semibold">{t('privacyFirst')}</Text>
              <Text className="text-muted-foreground">{t('privacyFirstDescription')}</Text>
            </View>
          </View>
        </Card>
      </View>
    </Screen>
  );
}
