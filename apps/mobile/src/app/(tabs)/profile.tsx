import type { components } from '@alacarte/api-client';
import { confirmsDeletion, initials } from '@alacarte/domain';
import type { LanguagePreference } from '@alacarte/i18n';
import { Button } from '@alacarte/ui-native/components/button';
import { Icon } from '@alacarte/ui-native/components/icon';
import { Text } from '@alacarte/ui-native/components/text';
import { useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import CircleAlert from 'lucide-react-native/icons/circle-alert';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import FileText from 'lucide-react-native/icons/file-text';
import Info from 'lucide-react-native/icons/info';
import Lock from 'lucide-react-native/icons/lock';
import LogOut from 'lucide-react-native/icons/log-out';
import Pencil from 'lucide-react-native/icons/pencil';
import Trash2 from 'lucide-react-native/icons/trash-2';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { Avatar } from '../../components/avatar';
import { Card } from '../../components/card';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { RadioGroup } from '../../components/radio-group';
import { Row, Section } from '../../components/row';
import { Screen } from '../../components/screen';
import { TextField } from '../../components/text-field';
import { useToast } from '../../components/toast';
import { $api, client } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { chars, MAX_LENGTH, MIN_LENGTH, useAvailability } from '../../lib/availability';
import { setLanguage, useDeviceLanguage } from '../../lib/i18n';
import { readLanguage, saveTheme, type ThemePreference } from '../../lib/preferences';
import { failureMessage } from '../../lib/request-error';
import { useThemePreference } from '../../lib/theme';

type User = components['schemas']['User'];

const DELETE_TIMEOUT_MS = 30_000;

/** SET-04/05: profile row with the inline display-name edit (availability checked, D-13). */
function ProfileCard({ user }: { user: User }) {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const name = value.trim();
  const unchanged = name === user.display_name;
  // The own name needs no check (D-13), nor does a closed editor.
  const { status: availability, retry } = useAvailability(editing && !unchanged ? name : '');
  const invalid = !name
    ? 'displayNameRequired'
    : chars(name) < MIN_LENGTH
      ? 'displayNameTooShort'
      : chars(name) > MAX_LENGTH
        ? 'displayNameTooLong'
        : null;
  const canSave = !busy && (unchanged ? !!name : !invalid && availability === 'available');
  const shown = user.display_name || user.email.split('@')[0] || user.email;

  const save = async () => {
    if (unchanged) return setEditing(false); // nothing to send
    setBusy(true);
    const res = await client
      .PATCH('/api/user/me', { body: { display_name: name } })
      .catch((e: Error) => e);
    setBusy(false);
    if (!(res instanceof Error) && res.data) {
      queryClient.setQueryData($api.queryOptions('get', '/api/user/me').queryKey, res.data.user);
      toast.success(t('displayNameUpdated'));
      setEditing(false);
    } else {
      const failed = res instanceof Error ? res : res.response;
      const status = res instanceof Error ? undefined : res.response.status;
      toast.error(
        status === 400
          ? t('invalidDisplayName')
          : status === 404
            ? t('featureNotImplementedOnServer')
            : failureMessage(t, failed, 'errorUpdatingDisplayName'),
      );
    }
  };

  const suffix =
    availability === 'checking' ? (
      <ActivityIndicator colorClassName="accent-primary" />
    ) : availability === 'available' ? (
      <Icon as={CircleCheck} className="text-success" />
    ) : availability === 'taken' || availability === 'error' ? (
      <Icon as={CircleAlert} className="text-destructive" />
    ) : null;
  const problem =
    (name && invalid && t(invalid)) ||
    (availability === 'taken' && t('displayNameTaken')) ||
    (availability === 'error' && t('couldNotCheckAvailability')) ||
    undefined;

  return (
    <Card className="gap-4">
      <View className="flex-row items-center gap-4">
        <Avatar name={shown} uri={user.avatar} initials={initials(user)} />
        <View className="flex-1">
          <Text numberOfLines={1} className="font-semibold">
            {shown}
          </Text>
          <Text numberOfLines={1} className="text-muted-foreground">
            {user.email}
          </Text>
        </View>
        {editing ? null : (
          <Button
            variant="ghost"
            size="icon"
            accessibilityLabel={t('editDisplayName')}
            onPress={() => {
              setValue(user.display_name);
              setEditing(true);
            }}
          >
            <Icon as={Pencil} className="text-primary" />
          </Button>
        )}
      </View>
      {editing ? (
        <>
          <TextField
            label={t('displayName')}
            value={value}
            onChangeText={setValue}
            maxLength={MAX_LENGTH}
            autoFocus
            error={problem}
            right={suffix}
          />
          {availability === 'error' ? (
            <Button variant="ghost" onPress={retry}>
              <Text>{t('retry')}</Text>
            </Button>
          ) : null}
          {availability === 'available' ? (
            <Text className="text-success">{t('displayNameAvailable')}</Text>
          ) : null}
          <View className="flex-row justify-end gap-2">
            <Button variant="ghost" onPress={() => setEditing(false)}>
              <Text>{t('cancel')}</Text>
            </Button>
            <Button disabled={!canSave} onPress={save}>
              <Text>{t('save')}</Text>
            </Button>
          </View>
        </>
      ) : null}
    </Card>
  );
}

/** Profile tab (SET-01..10): the one account screen. Identity, privacy, preferences, about, then sign out and delete. */
export default function Profile() {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const { signOut } = useAuth();
  const { preference, setPreference } = useThemePreference();
  const { data: user } = $api.useQuery('get', '/api/user/me');
  const [language, setLanguagePref] = useState(readLanguage);
  const deviceLanguage = useDeviceLanguage();
  const [policy, setPolicy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);

  const chooseTheme = (p: ThemePreference) => {
    setPreference(p);
    saveTheme(p);
  };
  const chooseLanguage = (p: LanguagePreference) => {
    setLanguagePref(p);
    setLanguage(p);
  };

  // SET-08: delete on the server, then the AUTH-13 sign-out cleanup. Failure keeps the dialog open to retry.
  const deleteAccount = async () => {
    setBusy(true);
    // React Native's HTTP client has no timeout: without one a stalled request locks the dialog.
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), DELETE_TIMEOUT_MS);
    const res = await client
      .DELETE('/api/user/me', { signal: abort.signal })
      .catch((e: Error) => e);
    clearTimeout(timer);
    if (res instanceof Error || !res.response.ok) {
      setBusy(false);
      return toast.error(
        failureMessage(t, res instanceof Error ? res : res.response, 'errorDeletingAccount'),
      );
    }
    setDeleting(false);
    setBusy(false);
    await signOut();
    toast.success(t('accountDeleted'));
  };

  const detected = t(deviceLanguage === 'fr' ? 'french' : 'english');
  return (
    <Screen edges={['top', 'left', 'right']}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerClassName="gap-6 pb-6">
        <Text variant="h3" role="heading" className="text-3xl">
          {t('profileLabel')}
        </Text>

        <Section title={t('profileAndAccount')}>
          {user ? <ProfileCard user={user} /> : null}
          <Row
            icon={Lock}
            label={t('privacySettings')}
            detail={t('learnAboutPrivacy')}
            onPress={() => router.push('/privacy')}
          />
        </Section>

        <Section title={t('appPreferences')}>
          <Card className="gap-1">
            <Text className="font-semibold">{t('theme')}</Text>
            <Text className="text-muted-foreground">{t('themeDescription')}</Text>
            <RadioGroup<ThemePreference>
              value={preference}
              onChange={chooseTheme}
              options={[
                { value: 'system', label: t('themeSystem') },
                { value: 'light', label: t('themeLight') },
                { value: 'dark', label: t('themeDark') },
              ]}
            />
          </Card>
          <Card className="gap-1">
            <Text className="font-semibold">{t('displayLanguage')}</Text>
            <Text className="text-muted-foreground">{t('displayLanguageDescription')}</Text>
            <RadioGroup<LanguagePreference>
              value={language}
              onChange={chooseLanguage}
              options={[
                {
                  value: 'auto',
                  label: t('automaticLanguage', { detectedLanguage: detected }),
                  hint: t('followsDeviceLanguage'),
                },
                { value: 'fr', label: t('french') },
                { value: 'en', label: t('english') },
              ]}
            />
          </Card>
        </Section>

        <Section title={t('about')}>
          <Row icon={Info} label={t('appVersion')} detail={Constants.expoConfig?.version ?? ''} />
          <Row icon={FileText} label={t('privacyPolicy')} onPress={() => setPolicy(true)} />
        </Section>

        <View className="gap-2">
          <Row icon={LogOut} label={t('signOut')} onPress={() => setSigningOut(true)} />
          <Row
            icon={Trash2}
            label={t('deleteAccount')}
            detail={t('deleteAccountDescription')}
            destructive
            onPress={() => {
              setTyped('');
              setDeleting(true);
            }}
          />
        </View>
      </ScrollView>

      <ConfirmDialog
        visible={signingOut}
        title={t('signOut')}
        message={t('signOutConfirmation')}
        confirmLabel={t('signOut')}
        destructive
        onConfirm={() => {
          setSigningOut(false);
          void signOut();
        }}
        onCancel={() => setSigningOut(false)}
      />
      <ConfirmDialog
        visible={policy}
        title={t('privacyPolicy')}
        message={t('privacyPolicyContent')}
        confirmLabel={t('close')}
        hideCancel
        onConfirm={() => setPolicy(false)}
        onCancel={() => setPolicy(false)}
      />
      <ConfirmDialog
        visible={deleting}
        title={t('deleteAccount')}
        message={t('deleteAccountWarning')}
        confirmLabel={busy ? t('deletingAccount') : t('deleteAccount')}
        destructive
        confirmDisabled={busy || !confirmsDeletion(typed, user?.display_name ?? '')}
        hideCancel={busy}
        onConfirm={deleteAccount}
        onCancel={() => !busy && setDeleting(false)}
      >
        <Text className="text-muted-foreground">{t('deleteAccountConsequences')}</Text>
        <Text>{t('typeDisplayNameToConfirm', { displayName: user?.display_name })}</Text>
        <TextField
          label={t('displayName')}
          value={typed}
          onChangeText={setTyped}
          editable={!busy}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {busy ? <Text className="text-muted-foreground">{t('deletionMayTakeTime')}</Text> : null}
      </ConfirmDialog>
    </Screen>
  );
}
