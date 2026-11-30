import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { Button } from '../components/button';
import { useAuth } from '../lib/auth';
import { useTheme } from '../theme';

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
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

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
        {t('welcomeTitle')}
      </Text>
      {error && <Text style={{ color: theme.destructive }}>{error}</Text>}
      <Button
        label={t(busy ? 'signingIn' : 'continueWithGoogle')}
        onPress={onPress}
        disabled={busy}
      />
    </View>
  );
}
