import { suggestedDisplayName } from '@alacarte/domain';
import { Button } from '@alacarte/ui-native/components/button';
import { Icon } from '@alacarte/ui-native/components/icon';
import { Switch } from '@alacarte/ui-native/components/switch';
import { Text } from '@alacarte/ui-native/components/text';
import { useQueryClient } from '@tanstack/react-query';
import CircleAlert from 'lucide-react-native/icons/circle-alert';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import Lock from 'lucide-react-native/icons/lock';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { Card } from '../components/card';
import { Screen } from '../components/screen';
import { TextField } from '../components/text-field';
import { $api, client } from '../lib/api';
import { useAuth } from '../lib/auth';
import { chars, MAX_LENGTH, MIN_LENGTH, useAvailability } from '../lib/availability';

/** Display-name setup (section 5). No back button and no header (PROF-01): the route guard owns the way out. */
export default function Setup() {
  const { t } = useTranslation();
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
      // Refresh the user (Profile card, greeting); a failure here must not undo the completed profile.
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
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-6 py-6"
      >
        <View className="gap-2">
          <Text variant="h3">{t('completeYourProfile')}</Text>
          <Text>{t('welcomeToAlacarte')}</Text>
          {firstName ? (
            <Text className="text-muted-foreground">{t('hiUserSetupProfile', { firstName })}</Text>
          ) : null}
        </View>

        {error && (
          <View
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            className="bg-destructive rounded-lg p-3"
          >
            <Text className="text-destructive-foreground">{error}</Text>
          </View>
        )}

        <View className="gap-2">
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
                <ActivityIndicator colorClassName="accent-primary" />
              ) : status === 'available' ? (
                <Icon as={CircleCheck} className="text-success" />
              ) : status === 'taken' || status === 'error' ? (
                <Icon as={CircleAlert} className="text-destructive" />
              ) : undefined
            }
          />
          {status === 'available' ? (
            <Text accessibilityLiveRegion="polite" className="text-success">
              {t('displayNameAvailable')}
            </Text>
          ) : !failure ? (
            <Text className="text-muted-foreground">{t('displayNameFieldHelper')}</Text>
          ) : null}
          {status === 'error' ? (
            <Button variant="outline" onPress={retry}>
              <Text>{t('retry')}</Text>
            </Button>
          ) : null}
        </View>

        <Card className="gap-2">
          <Text className="font-semibold">{t('privacySettingsTitle')}</Text>
          <View className="flex-row items-center gap-3">
            <Text className="flex-1">{t('discoverableByOthers')}</Text>
            <Switch
              accessibilityLabel={t('discoverableByOthers')}
              checked={discoverable}
              onCheckedChange={setDiscoverable}
            />
          </View>
          <Text className="text-muted-foreground">{t('discoverabilityHelper')}</Text>
        </Card>

        <Button size="lg" onPress={submit} disabled={!canSubmit}>
          {busy ? <ActivityIndicator colorClassName="accent-primary-foreground" /> : null}
          <Text>{t(busy ? 'settingUpProfile' : 'completeProfile')}</Text>
        </Button>

        <Card className="flex-row items-center gap-3">
          <Icon as={Lock} className="text-primary" />
          <View className="flex-1 gap-1">
            <Text className="font-semibold">{t('yourPrivacyMatters')}</Text>
            <Text className="text-muted-foreground">{t('privacyExplanation')}</Text>
          </View>
        </Card>
      </ScrollView>
    </Screen>
  );
}
