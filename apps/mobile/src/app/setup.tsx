import { suggestedDisplayName } from '@alacarte/domain';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, Switch, Text, View } from 'react-native';
import { Button } from '../components/button';
import { Card } from '../components/card';
import { Icon } from '../components/icon';
import { Screen } from '../components/screen';
import { TextField } from '../components/text-field';
import { $api, client } from '../lib/api';
import { useAuth } from '../lib/auth';
import { chars, MAX_LENGTH, MIN_LENGTH, useAvailability } from '../lib/availability';
import { radii, spacing, useTheme } from '../theme';

/** Display-name setup (section 5). No back button and no header (PROF-01): the route guard owns the way out. */
export default function Setup() {
  const { t } = useTranslation();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { profileCompleted } = useAuth();
  // `enabled: false`: the API answers 403 on /api/user/me until the profile is complete, so this
  // only reads the user cached at sign-in (or restored from MMKV).
  const { data: user } = $api.useQuery('get', '/api/user/me', undefined, { enabled: false });
  const prefill = suggestedDisplayName(user?.full_name ?? '');
  const firstName = user?.full_name.trim().split(/\s+/)[0];

  // `null` until the user types: the field then shows the prefill, checked without the debounce (PROF-03).
  const [typed, setTyped] = useState<string | null>(null);
  const name = typed ?? prefill;
  const [discoverable, setDiscoverable] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { status, retry } = useAvailability(name, typed === null ? 0 : undefined);

  const trimmed = name.trim();
  const invalid =
    typed === null && !trimmed
      ? null
      : !trimmed
        ? 'displayNameRequired'
        : chars(trimmed) < MIN_LENGTH
          ? 'displayNameTooShort'
          : chars(trimmed) > MAX_LENGTH
            ? 'displayNameTooLong'
            : null;
  const failure = invalid
    ? t(invalid)
    : status === 'taken'
      ? t('displayNameTaken')
      : status === 'error'
        ? t('couldNotCheckAvailability')
        : undefined;
  const canSubmit = status === 'available' && !busy;

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const { response } = await client.POST('/profile/complete', {
        body: { display_name: trimmed, discoverable },
      });
      if (!response.ok) {
        // 409: taken since the check; re-check so the field turns red and submit locks.
        if (response.status === 409) retry();
        setError(t(response.status === 409 ? 'displayNameTaken' : 'couldNotCompleteProfile'));
        return;
      }
      // Refresh the user for the avatar menu; a failure here must not undo the completed profile.
      const me = await client.GET('/api/user/me').catch(() => null);
      if (me?.data)
        queryClient.setQueryData($api.queryOptions('get', '/api/user/me').queryKey, me.data);
      profileCompleted(); // the guards then fall back to /initialization, which redirects to /home
    } catch {
      setError(t('couldNotCompleteProfile'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: spacing.lg, paddingVertical: spacing.lg }}
      >
        <View style={{ gap: spacing.sm }}>
          <Text
            accessibilityRole="header"
            style={{ color: theme.foreground, fontSize: 24, fontWeight: '600' }}
          >
            {t('completeYourProfile')}
          </Text>
          <Text style={{ color: theme.foreground }}>{t('welcomeToAlacarte')}</Text>
          {firstName ? (
            <Text style={{ color: theme.mutedForeground }}>
              {t('hiUserSetupProfile', { firstName })}
            </Text>
          ) : null}
        </View>

        {error && (
          <View
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={{
              backgroundColor: theme.destructive,
              borderRadius: radii.md,
              padding: spacing.sm + spacing.xs,
            }}
          >
            <Text style={{ color: theme.destructiveForeground }}>{error}</Text>
          </View>
        )}

        <View style={{ gap: spacing.sm }}>
          <TextField
            label={t('displayName')}
            value={name}
            onChangeText={(v) => {
              setTyped(v);
              setError(null);
            }}
            error={failure}
            autoCapitalize="words"
            autoCorrect={false}
            right={
              status === 'checking' ? (
                <ActivityIndicator color={theme.primary} />
              ) : status === 'available' ? (
                <Icon name="check-circle" size={20} color={theme.success} />
              ) : status === 'taken' || status === 'error' ? (
                <Icon name="error" size={20} color={theme.destructive} />
              ) : undefined
            }
          />
          {status === 'available' ? (
            <Text accessibilityLiveRegion="polite" style={{ color: theme.success }}>
              {t('displayNameAvailable')}
            </Text>
          ) : !failure ? (
            <Text style={{ color: theme.mutedForeground }}>{t('displayNameFieldHelper')}</Text>
          ) : null}
          {status === 'error' ? (
            <Button variant="outline" label={t('retry')} onPress={retry} />
          ) : null}
        </View>

        <Card>
          <View style={{ gap: spacing.sm }}>
            <Text style={{ color: theme.foreground, fontWeight: '600' }}>
              {t('privacySettingsTitle')}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <Text style={{ flex: 1, color: theme.foreground }}>{t('discoverableByOthers')}</Text>
              <Switch
                accessibilityLabel={t('discoverableByOthers')}
                value={discoverable}
                onValueChange={setDiscoverable}
                trackColor={{ true: theme.primary }}
              />
            </View>
            <Text style={{ color: theme.mutedForeground }}>{t('discoverabilityHelper')}</Text>
          </View>
        </Card>

        <Button
          label={t(busy ? 'settingUpProfile' : 'completeProfile')}
          onPress={submit}
          disabled={!canSubmit}
          leading={busy ? <ActivityIndicator color={theme.primaryForeground} /> : undefined}
        />

        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Icon name="lock" size={20} color={theme.primary} />
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Text style={{ color: theme.foreground, fontWeight: '600' }}>
                {t('yourPrivacyMatters')}
              </Text>
              <Text style={{ color: theme.mutedForeground }}>{t('privacyExplanation')}</Text>
            </View>
          </View>
        </Card>
      </ScrollView>
    </Screen>
  );
}
