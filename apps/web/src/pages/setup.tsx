import {
  type Availability,
  createAvailabilityChecker,
  displayNameError,
  suggestedDisplayName,
} from '@alacarte/domain';
import { Alert, AlertDescription } from '@alacarte/ui/components/alert';
import { Button } from '@alacarte/ui/components/button';
import { Card, CardContent } from '@alacarte/ui/components/card';
import { Input } from '@alacarte/ui/components/input';
import { Label } from '@alacarte/ui/components/label';
import { LogoMark } from '@alacarte/ui/components/logo-mark';
import { Switch } from '@alacarte/ui/components/switch';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { CircleAlert, CircleCheck, Loader2, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Screen } from '../components/screen';
import { getFullName } from '../lib/auth/session';
import { checkDisplayName, completeProfile } from '../lib/profile';

const STATUS_KEY: Partial<Record<Availability, string>> = {
  available: 'displayNameAvailable',
  taken: 'displayNameTaken',
  error: 'couldNotCheckAvailability',
};

/** PROF-01..10. No back button and no avatar: the screen cannot be left until the profile is complete. */
export function SetupPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fullName = getFullName();
  const [name, setName] = useState(() => suggestedDisplayName(fullName));
  const [dirty, setDirty] = useState(false);
  const [availability, setAvailability] = useState<Availability>('idle');
  const [discoverable, setDiscoverable] = useState(true);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const checker = useRef<ReturnType<typeof createAvailabilityChecker>>(null);

  useEffect(() => {
    const c = createAvailabilityChecker({
      check: checkDisplayName,
      onChange: setAvailability,
      schedule: (run, ms) => {
        const id = setTimeout(run, ms);
        return () => clearTimeout(id);
      },
    });
    checker.current = c;
    c.input(name, true); // the prefill is checked at once (PROF-03)
    return c.dispose;
  }, []);

  const error = dirty || name ? displayNameError(name) : null;
  const status = STATUS_KEY[availability];
  const firstName = fullName.trim().split(/\s+/)[0];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFailed(false);
    try {
      await completeProfile(queryClient, { display_name: name.trim(), discoverable });
      await navigate({ to: '/home' });
    } catch {
      setFailed(true);
      setBusy(false);
      checker.current?.input(name, true); // e.g. the name was taken meanwhile (409): show it and disable submit
    }
  }

  return (
    <main className="flex flex-col items-center gap-4 p-4 pt-10">
      <LogoMark size={56} />
      <Screen title={t('completeYourProfile')}>
        <form onSubmit={submit} className="flex flex-col gap-6">
          <div>
            <h2 className="text-2xl font-semibold">{t('welcomeToAlacarte')}</h2>
            {firstName && (
              <p className="text-muted-foreground">{t('hiUserSetupProfile', { firstName })}</p>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="display-name">{t('displayName')}</Label>
            <div className="relative">
              <Input
                id="display-name"
                disabled={busy}
                value={name}
                autoComplete="nickname"
                aria-invalid={!!error || availability === 'taken'}
                className="pr-10"
                onChange={(e) => {
                  setName(e.target.value);
                  setDirty(true);
                  checker.current?.input(e.target.value);
                }}
              />
              <span className="absolute inset-y-0 right-3 flex items-center">
                {availability === 'checking' && (
                  <Loader2 className="size-4 animate-spin text-muted-foreground" />
                )}
                {availability === 'available' && <CircleCheck className="size-4 text-primary" />}
                {(availability === 'taken' || availability === 'error') && (
                  <CircleAlert className="size-4 text-destructive" />
                )}
              </span>
            </div>
            <p
              className={`text-sm ${error || availability === 'taken' || availability === 'error' ? 'text-destructive' : 'text-muted-foreground'}`}
              role="status"
            >
              {error ? t(error) : status ? t(status) : t('displayNameFieldHelper')}
              {availability === 'error' && !error && (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto p-0 pl-2"
                  onClick={() => checker.current?.input(name, true)}
                >
                  {t('retry')}
                </Button>
              )}
            </p>
          </div>
          <Card>
            <CardContent className="flex items-center gap-4 p-4">
              <div className="flex-1">
                <Label htmlFor="discoverable" className="mb-1 block">
                  {t('privacySettingsTitle')}
                </Label>
                <p className="text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">{t('discoverableByOthers')}</span>
                  {' — '}
                  {t('discoverabilityHelper')}
                </p>
              </div>
              <Switch
                id="discoverable"
                checked={discoverable}
                disabled={busy}
                onCheckedChange={setDiscoverable}
              />
            </CardContent>
          </Card>
          {failed && (
            <Alert variant="destructive">
              <CircleAlert />
              <AlertDescription>{t('couldNotCompleteProfile')}</AlertDescription>
            </Alert>
          )}
          <Button
            type="submit"
            disabled={busy || displayNameError(name) !== null || availability !== 'available'}
          >
            {busy && <Loader2 className="animate-spin" />}
            {busy ? t('settingUpProfile') : t('completeProfile')}
          </Button>
          <div className="flex items-start gap-3 rounded-md bg-muted p-4">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <p className="text-sm font-medium">{t('yourPrivacyMatters')}</p>
              <p className="text-sm text-muted-foreground">{t('privacyExplanation')}</p>
            </div>
          </div>
        </form>
      </Screen>
    </main>
  );
}
