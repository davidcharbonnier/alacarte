import { Alert, AlertDescription } from '@alacarte/ui/components/alert';
import { Button } from '@alacarte/ui/components/button';
import { Card, CardContent } from '@alacarte/ui/components/card';
import { toast } from '@alacarte/ui/components/sonner';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { CircleAlert, Loader2, ShieldCheck, Utensils } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { takeAccountDeleted } from '../lib/account';
import { GoogleSignInButton } from '../lib/auth/google';
import { SignInError, signInWithIdToken } from '../lib/auth/sign-in';

export function AuthPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (takeAccountDeleted()) toast.success(t('accountDeleted')); // SET-08
  }, [t]);

  async function onIdToken(idToken: string) {
    setBusy(true);
    setError(null);
    try {
      await signInWithIdToken(idToken);
      queryClient.clear(); // nothing from a previous session may outlive it (APP-10)
      await navigate({ to: '/home' });
    } catch (e) {
      setError((e instanceof SignInError && e.message) || t('signInFailed'));
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-full items-center justify-center bg-background p-4">
      <Card className="w-full max-w-[420px]">
        <CardContent className="flex flex-col items-center gap-6 p-8 text-center">
          <Utensils className="size-12 text-primary" />
          <div>
            <h1 className="mb-1 text-2xl">{t('welcomeTitle')}</h1>
            <p className="text-sm text-muted-foreground">{t('welcomeSubtitle')}</p>
          </div>
          {error && (
            <Alert variant="destructive" className="text-left">
              <CircleAlert />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {busy ? (
            <Button disabled className="w-80">
              <Loader2 className="animate-spin" />
              {t('signingIn')}
            </Button>
          ) : (
            <GoogleSignInButton
              onIdToken={onIdToken}
              onError={() => setError(t('googleIdTokenFailed'))}
              locale={i18n.language}
            />
          )}
          <div className="flex items-start gap-3 rounded-md bg-muted p-4 text-left">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <p className="text-sm font-medium">{t('privacyFirst')}</p>
              <p className="text-sm text-muted-foreground">{t('privacyFirstDescription')}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
