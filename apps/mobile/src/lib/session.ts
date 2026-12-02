/** Message of the 403 the API sends on every `/api/*` route while the profile is incomplete. */
export const SETUP_REQUIRED = 'Profile setup required';

/** JWT `exp` is in the past, or the token is not a JWT with an `exp` (D-02). */
export function isExpired(token: string, now = Date.now()): boolean {
  try {
    const b64 = (token.split('.')[1] ?? '').replace(/-/g, '+').replace(/_/g, '/');
    const { exp } = JSON.parse(atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, '=')));
    return typeof exp !== 'number' || exp * 1000 <= now;
  } catch {
    return true;
  }
}

/** What an API response means for the session: 401 ends it (AUTH-14), the setup 403 routes to `/setup`. */
export function sessionEffect(status: number, body: unknown): 'sign-out' | 'setup' | null {
  if (status === 401) return 'sign-out';
  const message = (body as { error?: unknown } | null)?.error;
  return status === 403 && message === SETUP_REQUIRED ? 'setup' : null;
}
