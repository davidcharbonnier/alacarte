import { Alert, AlertDescription } from '@alacarte/ui/components/alert';
import { Card, CardContent } from '@alacarte/ui/components/card';
import { useNavigate } from '@tanstack/react-router';
import { CircleAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GoogleSignInButton } from '../lib/auth/google';
import { signInWithIdToken } from '../lib/auth/sign-in';

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onIdToken(idToken: string) {
    setBusy(true);
    setError(null);
    try {
      await signInWithIdToken(idToken);
      await navigate({ to: '/' });
    } catch {
      setError(t('error'));
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-full items-center justify-center bg-background p-4">
      <Card className="w-full max-w-[420px]">
        <CardContent className="flex flex-col items-center gap-6 p-8 text-center">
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
            <p className="text-sm text-muted-foreground">{t('signingIn')}</p>
          ) : (
            <GoogleSignInButton onIdToken={onIdToken} onError={() => setError(t('error'))} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
