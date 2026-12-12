import { Alert, AlertDescription, AlertTitle } from '@alacarte/ui/components/alert';
import { Card, CardContent } from '@alacarte/ui/components/card';
import { type CredentialResponse, GoogleLogin } from '@react-oauth/google';
import { useNavigate } from '@tanstack/react-router';
import { CircleAlert } from 'lucide-react';
import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useAuth } from '../lib/auth/auth-context';

// ponytail: GoogleLogin gives us the JWT id_token directly via `credential`,
// which is exactly what the backend /auth/google endpoint needs. Mirror the
// Flutter client payload shape: {id_token, access_token}. id_token alone is
// sufficient for backend verification; access_token is included for parity.
export function LoginPage() {
  const { t, i18n } = useTranslation();
  const { signInWithGoogle, checkAdmin, isLoading } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  if (!clientId || clientId === 'your_google_web_client_id_here') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Card className="w-full max-w-[520px]">
          <CardContent className="flex flex-col gap-4 p-8">
            <Alert variant="destructive">
              <CircleAlert />
              <AlertTitle>{t('admin.oauthNotConfigured')}</AlertTitle>
              <AlertDescription>
                <Trans i18nKey="admin.oauthMissing" components={{ code: <code /> }} />
              </AlertDescription>
            </Alert>
            <p className="text-sm text-muted-foreground">
              <Trans
                i18nKey="admin.oauthSteps"
                components={{ code: <code />, em: <em />, strong: <strong />, br: <br /> }}
              />
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const handleSuccess = async (response: CredentialResponse) => {
    setError(null);
    if (!response.credential) {
      setError(t('googleIdTokenFailed'));
      return;
    }
    try {
      await signInWithGoogle(response.credential, undefined);
      const isAdmin = await checkAdmin();
      if (!isAdmin) {
        navigate({ to: '/access-denied' });
        return;
      }
      navigate({ to: '/' });
    } catch (err) {
      setError((err as Error).message || t('authenticationFailed'));
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-[420px]">
        <CardContent className="flex flex-col items-center gap-6 p-8 text-center">
          <div>
            <h1 className="mb-1 text-2xl">{t('admin.appTitle')}</h1>
            <p className="text-sm text-muted-foreground">{t('admin.signInPrompt')}</p>
          </div>
          {error && (
            <Alert variant="destructive" className="text-left">
              <CircleAlert />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <div className={isLoading ? 'opacity-50' : undefined}>
            <GoogleLogin
              onSuccess={handleSuccess}
              onError={() => setError(t('signInFailed'))}
              useOneTap={false}
              locale={i18n.language}
              width="320"
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
