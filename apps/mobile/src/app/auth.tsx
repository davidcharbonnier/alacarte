import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, View } from 'react-native';
import { Button } from '../components/button';
import { Card } from '../components/card';
import { Icon } from '../components/icon';
import { Screen } from '../components/screen';
import { useAuth } from '../lib/auth';
import { GoogleError, SignInError } from '../lib/sign-in-error';
import { radii, spacing, useTheme } from '../theme';

export default function SignIn() {
  const { t } = useTranslation();
  const { signIn } = useAuth();
  const theme = useTheme();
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
      <View style={{ flex: 1, justifyContent: 'center', gap: spacing.lg }}>
        <View style={{ alignItems: 'center', gap: spacing.sm }}>
          <Icon name="restaurant" size={64} color={theme.primary} />
          <Text
            accessibilityRole="header"
            style={{
              color: theme.foreground,
              fontSize: 24,
              fontWeight: '600',
              textAlign: 'center',
            }}
          >
            {t('welcomeTitle')}
          </Text>
          <Text style={{ color: theme.mutedForeground, textAlign: 'center' }}>
            {t('welcomeSubtitle')}
          </Text>
        </View>
        {error && (
          <View
            accessibilityRole="alert"
            style={{
              backgroundColor: theme.destructive,
              borderRadius: radii.md,
              padding: spacing.sm + spacing.xs,
            }}
          >
            <Text style={{ color: theme.destructiveForeground }}>{error}</Text>
          </View>
        )}
        <Button
          label={t(busy ? 'signingIn' : 'continueWithGoogle')}
          onPress={onPress}
          disabled={busy}
          leading={
            busy ? (
              <ActivityIndicator color={theme.primaryForeground} />
            ) : (
              <Image
                accessibilityElementsHidden
                source={require('../../assets/google-mark.svg')}
                style={{ width: 20, height: 20 }}
              />
            )
          }
        />
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Icon name="lock" size={20} color={theme.primary} />
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Text style={{ color: theme.foreground, fontWeight: '600' }}>
                {t('privacyFirst')}
              </Text>
              <Text style={{ color: theme.mutedForeground }}>{t('privacyFirstDescription')}</Text>
            </View>
          </View>
        </Card>
      </View>
    </Screen>
  );
}
