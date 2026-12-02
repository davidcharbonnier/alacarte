import type { components } from '@alacarte/api-client';
import { initials } from '@alacarte/domain';
import { useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { type ComponentProps, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Avatar } from '../components/avatar';
import { Button } from '../components/button';
import { Card } from '../components/card';
import { ConfirmDialog } from '../components/confirm-dialog';
import { Icon } from '../components/icon';
import { RadioGroup } from '../components/radio-group';
import { Screen } from '../components/screen';
import { TextField } from '../components/text-field';
import { useToast } from '../components/toast';
import { confirmsDeletion } from '../lib/account';
import { $api, client } from '../lib/api';
import { useAuth } from '../lib/auth';
import { chars, MAX_LENGTH, MIN_LENGTH, useAvailability } from '../lib/availability';
import { deviceLanguage, setLanguage } from '../lib/i18n';
import { type LanguagePreference, readLanguage, saveTheme } from '../lib/preferences';
import { spacing, type ThemePreference, useTheme, useThemePreference } from '../theme';

type User = components['schemas']['User'];

const DELETE_TIMEOUT_MS = 30_000;

function Section({ title, children }: { title: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={{ color: theme.primary, fontWeight: '600' }}>
        {title}
      </Text>
      {children}
    </View>
  );
}

/** Tappable card row: icon, label, optional detail. */
function Row({
  icon,
  label,
  detail,
  color,
  onPress,
}: {
  icon: ComponentProps<typeof Icon>['name'];
  label: string;
  detail?: string;
  color?: string;
  onPress?: () => void;
}) {
  const theme = useTheme();
  return (
    <Card onPress={onPress} accessibilityLabel={detail ? `${label}, ${detail}` : label}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Icon name={icon} color={color ?? theme.mutedForeground} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: color ?? theme.foreground }}>{label}</Text>
          {detail ? <Text style={{ color: theme.mutedForeground }}>{detail}</Text> : null}
        </View>
        {onPress ? <Icon name="chevron-right" color={theme.mutedForeground} /> : null}
      </View>
    </Card>
  );
}

/** SET-04/05: profile row with the inline display-name edit (availability checked, D-13). */
function Profile({ user }: { user: User }) {
  const { t } = useTranslation();
  const theme = useTheme();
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
      .catch(() => null);
    setBusy(false);
    if (res?.data) {
      queryClient.setQueryData($api.queryOptions('get', '/api/user/me').queryKey, res.data.user);
      toast.success(t('displayNameUpdated'));
      setEditing(false);
    } else {
      const status = res?.response.status;
      toast.error(
        t(
          status === 400
            ? 'invalidDisplayName'
            : status === 404
              ? 'featureNotImplementedOnServer'
              : 'errorUpdatingDisplayName',
        ),
      );
    }
  };

  const suffix =
    availability === 'checking' ? (
      <ActivityIndicator color={theme.primary} />
    ) : availability === 'available' ? (
      <Icon name="check-circle" color={theme.success} />
    ) : availability === 'taken' || availability === 'error' ? (
      <Icon name="error" color={theme.destructive} />
    ) : null;
  const problem =
    (name && invalid && t(invalid)) ||
    (availability === 'taken' && t('displayNameTaken')) ||
    (availability === 'error' && t('couldNotCheckAvailability')) ||
    undefined;

  return (
    <Card>
      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Avatar name={shown} uri={user.avatar} initials={initials(user)} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ color: theme.foreground, fontWeight: '600' }}>
              {shown}
            </Text>
            <Text numberOfLines={1} style={{ color: theme.mutedForeground }}>
              {user.email}
            </Text>
          </View>
          {editing ? null : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('editDisplayName')}
              onPress={() => {
                setValue(user.display_name);
                setEditing(true);
              }}
            >
              <Icon name="edit" color={theme.primary} />
            </Pressable>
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
              <Button variant="text" label={t('retry')} onPress={retry} />
            ) : null}
            {availability === 'available' ? (
              <Text style={{ color: theme.success }}>{t('displayNameAvailable')}</Text>
            ) : null}
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm }}>
              <Button variant="text" label={t('cancel')} onPress={() => setEditing(false)} />
              <Button label={t('save')} disabled={!canSave} onPress={save} />
            </View>
          </>
        ) : null}
      </View>
    </Card>
  );
}

export default function Settings() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { signOut } = useAuth();
  const { preference, setPreference } = useThemePreference();
  const { data: user } = $api.useQuery('get', '/api/user/me');
  const [language, setLanguagePref] = useState(readLanguage);
  const [policy, setPolicy] = useState(false);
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
    const res = await client.DELETE('/api/user/me', { signal: abort.signal }).catch(() => null);
    clearTimeout(timer);
    if (!res?.response.ok) {
      setBusy(false);
      return toast.error(t('errorDeletingAccount'));
    }
    setDeleting(false);
    setBusy(false);
    await signOut();
    toast.success(t('accountDeleted'));
  };

  const detected = t(deviceLanguage === 'fr' ? 'french' : 'english');
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.xl }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('back')}
            onPress={() => router.replace('/home')}
          >
            <Icon name="arrow-back" />
          </Pressable>
          <Text
            accessibilityRole="header"
            style={{ color: theme.foreground, fontSize: 24, fontWeight: '600' }}
          >
            {t('settings')}
          </Text>
        </View>

        <Section title={t('appPreferences')}>
          <Card>
            <Text style={{ color: theme.foreground, fontWeight: '600' }}>{t('theme')}</Text>
            <Text style={{ color: theme.mutedForeground }}>{t('themeDescription')}</Text>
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
          <Card>
            <Text style={{ color: theme.foreground, fontWeight: '600' }}>
              {t('displayLanguage')}
            </Text>
            <Text style={{ color: theme.mutedForeground }}>{t('displayLanguageDescription')}</Text>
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

        <Section title={t('profileAndAccount')}>
          {user ? <Profile user={user} /> : null}
          <Row
            icon="lock-outline"
            label={t('privacySettings')}
            detail={t('learnAboutPrivacy')}
            onPress={() => router.push('/privacy')}
          />
          <Row
            icon="delete-outline"
            label={t('deleteAccount')}
            detail={t('deleteAccountDescription')}
            color={theme.destructive}
            onPress={() => {
              setTyped('');
              setDeleting(true);
            }}
          />
        </Section>

        <Section title={t('about')}>
          <Row
            icon="info-outline"
            label={t('appVersion')}
            detail={Constants.expoConfig?.version ?? ''}
          />
          <Row icon="policy" label={t('privacyPolicy')} onPress={() => setPolicy(true)} />
        </Section>
      </ScrollView>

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
        <Text style={{ color: theme.mutedForeground }}>{t('deleteAccountConsequences')}</Text>
        <Text style={{ color: theme.foreground }}>
          {t('typeDisplayNameToConfirm', { displayName: user?.display_name })}
        </Text>
        <TextField
          label={t('displayName')}
          value={typed}
          onChangeText={setTyped}
          editable={!busy}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {busy ? (
          <Text style={{ color: theme.mutedForeground }}>{t('deletionMayTakeTime')}</Text>
        ) : null}
      </ConfirmDialog>
    </Screen>
  );
}
