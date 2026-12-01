import { GoogleLogin, GoogleOAuthProvider } from '@react-oauth/google';
import type { ReactNode } from 'react';
import { config } from '../config';

// The only file that knows about Google's SDK: swapping the OAuth provider replaces this file and sign-in.ts.
export function GoogleProvider({ children }: { children: ReactNode }) {
  return <GoogleOAuthProvider clientId={config.googleClientId}>{children}</GoogleOAuthProvider>;
}

export function GoogleSignInButton({
  onIdToken,
  onError,
}: {
  onIdToken: (idToken: string) => void;
  onError: () => void;
}) {
  return (
    <GoogleLogin
      onSuccess={({ credential }) => (credential ? onIdToken(credential) : onError())}
      onError={onError}
      width="320"
    />
  );
}
