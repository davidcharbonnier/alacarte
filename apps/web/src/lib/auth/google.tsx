import { GoogleLogin, GoogleOAuthProvider, useGoogleOAuth } from '@react-oauth/google';
import type { ReactNode } from 'react';
import { config } from '../config';

// The only file that knows about Google's SDK: swapping the OAuth provider replaces this file and sign-in.ts.
export function GoogleProvider({ children }: { children: ReactNode }) {
  return <GoogleOAuthProvider clientId={config.googleClientId}>{children}</GoogleOAuthProvider>;
}

/** AUTH-12: stops Google's auto-select after sign-out; a no-op when the SDK has not loaded. */
export { googleLogout as googleSignOut } from '@react-oauth/google';

// D-14: Google renders its own branded button (real mark); `continue_with` gives "Continue with Google", localized by `locale`.
export function GoogleSignInButton({
  onIdToken,
  onError,
  locale,
  fallback,
  width = 320,
}: {
  onIdToken: (idToken: string) => void;
  onError: () => void;
  locale: string;
  /** Shown until Google's script has loaded (the button renders nothing before). */
  fallback?: ReactNode;
  /** 200 to 400: Google fixes the button's width. */
  width?: number;
}) {
  const { scriptLoadedSuccessfully } = useGoogleOAuth();
  if (fallback && !scriptLoadedSuccessfully) return fallback;
  return (
    <GoogleLogin
      onSuccess={({ credential }) => (credential ? onIdToken(credential) : onError())}
      onError={onError}
      text="continue_with"
      locale={locale}
      width={String(width)}
    />
  );
}
