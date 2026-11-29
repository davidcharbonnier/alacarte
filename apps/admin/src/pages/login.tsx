import { Alert, AlertDescription, AlertTitle } from '@alacarte/ui/components/alert';
import { Card, CardContent } from '@alacarte/ui/components/card';
import { type CredentialResponse, GoogleLogin } from '@react-oauth/google';
import { useNavigate } from '@tanstack/react-router';
import { CircleAlert } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../lib/auth/auth-context';

// ponytail: GoogleLogin gives us the JWT id_token directly via `credential`,
// which is exactly what the backend /auth/google endpoint needs. Mirror the
// Flutter client payload shape: {id_token, access_token}. id_token alone is
// sufficient for backend verification; access_token is included for parity.
export function LoginPage() {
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
              <AlertTitle>Google OAuth is not configured</AlertTitle>
              <AlertDescription>
                <code>VITE_GOOGLE_CLIENT_ID</code> is missing or still set to the placeholder.
              </AlertDescription>
            </Alert>
            <p className="text-sm text-muted-foreground">
              1. Create a <strong>Web application</strong> OAuth client in Google Cloud Console.
              <br />
              2. Add <code>http://localhost:3000</code> to <em>Authorized JavaScript origins</em>.
              <br />
              3. Put the client ID in <code>apps/admin/.env</code> as{' '}
              <code>VITE_GOOGLE_CLIENT_ID=...</code>.
              <br />
              4. Restart <code>pnpm dev</code> (Vite loads env at startup).
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const handleSuccess = async (response: CredentialResponse) => {
    setError(null);
    if (!response.credential) {
      setError('Google did not return an id_token. Please try again.');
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
      setError((err as Error).message || 'Authentication failed');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-[420px]">
        <CardContent className="flex flex-col items-center gap-6 p-8 text-center">
          <div>
            <h1 className="mb-1 text-2xl">À la carte Admin</h1>
            <p className="text-sm text-muted-foreground">
              Sign in with your Google account to continue
            </p>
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
              onError={() => setError('Google sign-in failed. Please try again.')}
              useOneTap={false}
              width="320"
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
