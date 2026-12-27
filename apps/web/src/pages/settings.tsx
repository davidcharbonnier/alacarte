import type { components } from '@alacarte/api-client';
import {
  confirmsDeletion,
  displayNameError,
  failureKey,
  HttpError,
  initials,
} from '@alacarte/domain';
import type { LanguagePreference } from '@alacarte/i18n';
import { readLanguage } from '@alacarte/i18n/browser';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@alacarte/ui/components/alert-dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@alacarte/ui/components/avatar';
import { Button, buttonVariants } from '@alacarte/ui/components/button';
import { Card, CardContent } from '@alacarte/ui/components/card';
import { Input } from '@alacarte/ui/components/input';
import { Label } from '@alacarte/ui/components/label';
import { RadioGroup, RadioGroupItem } from '@alacarte/ui/components/radio-group';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Info,
  Loader2,
  Lock,
  LogOut,
  Pencil,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { version } from '../../package.json';
import { Screen } from '../components/screen';
import { deleteAccount, flagAccountDeleted } from '../lib/account';
import { $api } from '../lib/api';
import { googleSignOut } from '../lib/auth/google';
import { signOut } from '../lib/auth/session';
import { browserLanguage, setLanguage } from '../lib/i18n';
import { readTheme, setTheme, type ThemePreference } from '../lib/preferences';
import { updateDisplayName } from '../lib/profile';
import { notify } from '../lib/toast';
import { useAvailability } from '../lib/use-availability';

type User = components['schemas']['User'];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold text-primary">{title}</h2>
      {children}
    </section>
  );
}

/** Card row: icon, label, optional detail; a button when `onClick` is set. */
function Row({
  icon,
  label,
  detail,
  destructive,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  detail?: string;
  destructive?: boolean;
  onClick?: () => void;
}) {
  const body = (
    <>
      {icon}
      <span className="flex min-w-0 flex-1 flex-col text-left">
        <span className={destructive ? 'text-destructive' : undefined}>{label}</span>
        {detail && <span className="text-sm text-muted-foreground">{detail}</span>}
      </span>
      {onClick && <ChevronRight className="size-4 text-muted-foreground" />}
    </>
  );
  const cls = `flex w-full items-center gap-3 p-4 ${destructive ? 'text-destructive' : 'text-muted-foreground'}`;
  return (
    <Card>
      {onClick ? (
        <button type="button" className={`${cls} rounded-xl hover:bg-muted`} onClick={onClick}>
          {body}
        </button>
      ) : (
        <CardContent className={cls}>{body}</CardContent>
      )}
    </Card>
  );
}

function Choice({ value, label, hint }: { value: string; label: string; hint?: string }) {
  return (
    <div className="flex items-start gap-3">
      <RadioGroupItem id={`choice-${value}`} value={value} className="mt-1" />
      <Label htmlFor={`choice-${value}`} className="flex flex-col items-start gap-0 font-normal">
        {label}
        {hint && <span className="text-sm text-muted-foreground">{hint}</span>}
      </Label>
    </div>
  );
}

function Preference({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 p-4">
        <div>
          <p className="font-semibold">{title}</p>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

/** SET-04/05: profile row with the inline display-name edit (availability checked, D-13). */
function Profile({ user }: { user: User }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const name = value.trim();
  const unchanged = name === user.display_name;
  // The own name needs no check (D-13), nor does a closed editor.
  const { status, retry } = useAvailability(editing && !unchanged ? name : '');
  const invalid = displayNameError(name);
  const canSave = !busy && (unchanged ? !!name : !invalid && status === 'available');
  const shown = user.display_name || user.email.split('@')[0] || user.email;
  const problem =
    (name && invalid && t(invalid)) ||
    (status === 'taken' && t('displayNameTaken')) ||
    (status === 'error' && t('couldNotCheckAvailability')) ||
    null;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (unchanged) return setEditing(false); // nothing to send
    setBusy(true);
    const failure = await updateDisplayName(queryClient, name);
    setBusy(false);
    if (failure === null) {
      notify.success(t('displayNameUpdated'));
      setEditing(false);
    } else {
      notify.error(
        t(
          failure instanceof HttpError && failure.status === 400
            ? 'invalidDisplayName'
            : failure instanceof HttpError && failure.status === 404
              ? 'featureNotImplementedOnServer'
              : failureKey(failure, 'errorUpdatingDisplayName'),
        ),
      );
    }
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-4">
        <div className="flex items-center gap-3">
          <Avatar className="bg-secondary">
            {user.avatar ? (
              <AvatarImage src={user.avatar} alt="" />
            ) : (
              <AvatarFallback>{initials(user)}</AvatarFallback>
            )}
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{shown}</p>
            <p className="truncate text-sm text-muted-foreground">{user.email}</p>
          </div>
          {!editing && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('editDisplayName')}
              onClick={() => {
                setValue(user.display_name);
                setEditing(true);
              }}
            >
              <Pencil />
            </Button>
          )}
        </div>
        {editing && (
          <form onSubmit={save} className="flex flex-col gap-3">
            <Label htmlFor="display-name">{t('displayName')}</Label>
            <div className="relative">
              <Input
                id="display-name"
                autoFocus
                disabled={busy}
                value={value}
                autoComplete="nickname"
                aria-invalid={!!problem}
                className="pr-10"
                onChange={(e) => setValue(e.target.value)}
              />
              <span className="absolute inset-y-0 right-3 flex items-center">
                {status === 'checking' && (
                  <Loader2 className="size-4 animate-spin text-muted-foreground" />
                )}
                {status === 'available' && <CircleCheck className="size-4 text-primary" />}
                {(status === 'taken' || status === 'error') && (
                  <CircleAlert className="size-4 text-destructive" />
                )}
              </span>
            </div>
            <p className="text-sm" role="status">
              {problem ? (
                <span className="text-destructive">{problem}</span>
              ) : (
                status === 'available' && (
                  <span className="text-muted-foreground">{t('displayNameAvailable')}</span>
                )
              )}
              {status === 'error' && !invalid && (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto p-0 pl-2"
                  onClick={retry}
                >
                  {t('retry')}
                </Button>
              )}
            </p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                {t('cancel')}
              </Button>
              <Button type="submit" disabled={!canSave}>
                {busy && <Loader2 className="animate-spin" />}
                {t('save')}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

/** SET-07/08, D-13: the exact display name must be typed; failure keeps the dialog open to retry. */
function DeleteAccountDialog({
  open,
  onOpenChange,
  name,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
}) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    try {
      await deleteAccount();
    } catch (e) {
      setBusy(false);
      return notify.error(t(failureKey(e, 'errorDeletingAccount')));
    }
    flagAccountDeleted();
    googleSignOut();
    signOut(); // AUTH-13: same cleanup as `SignOutDialog`
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        setTyped('');
        onOpenChange(next);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('deleteAccount')}</AlertDialogTitle>
          <AlertDialogDescription>{t('deleteAccountWarning')}</AlertDialogDescription>
        </AlertDialogHeader>
        <p className="rounded-md bg-muted p-3 text-sm">{t('deleteAccountConsequences')}</p>
        <div className="flex flex-col gap-2">
          <Label htmlFor="confirm-name">
            {t('typeDisplayNameToConfirm', { displayName: name })}
          </Label>
          <Input
            id="confirm-name"
            value={typed}
            disabled={busy}
            autoComplete="off"
            onChange={(e) => setTyped(e.target.value)}
          />
          {busy && <p className="text-sm text-muted-foreground">{t('deletionMayTakeTime')}</p>}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{t('cancel')}</AlertDialogCancel>
          <AlertDialogAction
            className={buttonVariants({ variant: 'destructive' })}
            disabled={busy || !confirmsDeletion(typed, name)}
            onClick={(e) => {
              e.preventDefault(); // stay open while the request runs
              void confirm();
            }}
          >
            {busy && <Loader2 className="animate-spin" />}
            {busy ? t('deletingAccount') : t('deleteAccount')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** AUTH-12: sign-out confirmation. */
function SignOutDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('signOut')}</AlertDialogTitle>
          <AlertDialogDescription>{t('signOutConfirmation')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
          <AlertDialogAction
            className={buttonVariants({ variant: 'destructive' })}
            onClick={() => {
              googleSignOut();
              signOut();
            }}
          >
            {t('signOut')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** SET-01..10: the Profile page, the one account screen (sidebar footer, bottom tab). Identity, privacy, preferences, about, then sign out and delete. */
export function SettingsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: user } = $api.useQuery('get', '/api/user/me');
  const [theme, setThemePref] = useState(readTheme);
  const [language, setLanguagePref] = useState(readLanguage);
  const [policy, setPolicy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [deleting, setDeleting] = useState(false);

  return (
    <Screen title={t('profile')}>
      <div className="flex flex-col gap-6">
        <Section title={t('profileAndAccount')}>
          {user && <Profile user={user} />}
          <Row
            icon={<Lock className="size-5" />}
            label={t('privacySettings')}
            detail={t('learnAboutPrivacy')}
            onClick={() => navigate({ to: '/privacy' })}
          />
        </Section>

        <Section title={t('appPreferences')}>
          <Preference title={t('theme')} description={t('themeDescription')}>
            <RadioGroup
              value={theme}
              onValueChange={(v) => {
                setThemePref(v as ThemePreference);
                setTheme(v as ThemePreference);
              }}
            >
              <Choice value="system" label={t('themeSystem')} />
              <Choice value="light" label={t('themeLight')} />
              <Choice value="dark" label={t('themeDark')} />
            </RadioGroup>
          </Preference>
          <Preference title={t('displayLanguage')} description={t('displayLanguageDescription')}>
            <RadioGroup
              value={language}
              onValueChange={(v) => {
                setLanguagePref(v as LanguagePreference);
                setLanguage(v as LanguagePreference);
              }}
            >
              <Choice
                value="auto"
                label={t('automaticLanguage', {
                  detectedLanguage: t(browserLanguage === 'fr' ? 'french' : 'english'),
                })}
                hint={t('followsDeviceLanguage')}
              />
              <Choice value="fr" label={t('french')} />
              <Choice value="en" label={t('english')} />
            </RadioGroup>
          </Preference>
        </Section>

        <Section title={t('about')}>
          <Row icon={<Info className="size-5" />} label={t('appVersion')} detail={version} />
          <Row
            icon={<ShieldCheck className="size-5" />}
            label={t('privacyPolicy')}
            onClick={() => setPolicy(true)}
          />
        </Section>

        <div className="flex flex-col gap-2">
          <Row
            icon={<LogOut className="size-5" />}
            label={t('signOut')}
            onClick={() => setSigningOut(true)}
          />
          <Row
            destructive
            icon={<Trash2 className="size-5" />}
            label={t('deleteAccount')}
            detail={t('deleteAccountDescription')}
            onClick={() => setDeleting(true)}
          />
        </div>
      </div>

      <AlertDialog open={policy} onOpenChange={setPolicy}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('privacyPolicy')}</AlertDialogTitle>
            <AlertDialogDescription>{t('privacyPolicyContent')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction>{t('close')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <SignOutDialog open={signingOut} onOpenChange={setSigningOut} />
      <DeleteAccountDialog
        open={deleting}
        onOpenChange={setDeleting}
        name={user?.display_name ?? ''}
      />
    </Screen>
  );
}
