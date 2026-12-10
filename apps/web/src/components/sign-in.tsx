import { Alert, AlertDescription } from '@alacarte/ui/components/alert';
import { Button } from '@alacarte/ui/components/button';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { CircleAlert, Loader2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GoogleSignInButton } from '../lib/auth/google';
import { SignInError, signInWithIdToken } from '../lib/auth/sign-in';

/** Google sign-in with its busy and error states, shared by /auth and the landing. `fallback` shows until Google's script has loaded. */
export function SignIn({ fallback, width }: { fallback?: ReactNode; width?: number }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    <>
      {error && (
        <Alert variant="destructive" className="text-left">
          <CircleAlert />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {busy ? (
        <Button disabled className="w-80 max-w-full">
          <Loader2 className="animate-spin" />
          {t('signingIn')}
        </Button>
      ) : (
        <GoogleSignInButton
          onIdToken={onIdToken}
          onError={() => setError(t('googleIdTokenFailed'))}
          locale={i18n.language}
          fallback={fallback}
          width={width}
        />
      )}
    </>
  );
}
