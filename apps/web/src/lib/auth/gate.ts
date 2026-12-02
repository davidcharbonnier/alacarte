import type { QueryClient } from '@tanstack/react-query';
import { redirect } from '@tanstack/react-router';
import { $api } from '../api';
import { getToken } from './session';

const SETUP_REQUIRED = 'Profile setup required';

/** An incomplete profile gets `403 "Profile setup required"` (not a 401) on every /api/* route, `/api/user/me` included. */
export function isSetupRequired(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'error' in error &&
    error.error === SETUP_REQUIRED
  );
}

/** A 403 "Profile setup required" on a later request: forget the cached user so the /setup guard asks the API again. True when it was one. */
export function dropUserIfSetupRequired(queryClient: QueryClient, error: unknown): boolean {
  if (!isSetupRequired(error)) return false;
  queryClient.removeQueries({ queryKey: $api.queryOptions('get', '/api/user/me').queryKey });
  return true;
}

/** Signed out → /auth. Otherwise `GET /api/user/me` decides: 200 is a complete profile, 403 setup required. A 401 signs out in lib/api.ts. */
async function profileState(queryClient: QueryClient): Promise<'ready' | 'setup'> {
  if (!getToken()) throw redirect({ to: '/auth' });
  try {
    // retry: false so an API outage reaches the error screen at once
    await queryClient.ensureQueryData({
      ...$api.queryOptions('get', '/api/user/me'),
      retry: false,
    });
    return 'ready';
  } catch (error) {
    if (isSetupRequired(error)) return 'setup';
    throw error;
  }
}

/** NAV-02 for every screen but /auth and /setup. */
export async function requireProfile(queryClient: QueryClient) {
  if ((await profileState(queryClient)) === 'setup') throw redirect({ to: '/setup' });
}

/** NAV-02 for /setup: a complete profile goes to /home. */
export async function requireIncompleteProfile(queryClient: QueryClient) {
  if ((await profileState(queryClient)) === 'ready') throw redirect({ to: '/home' });
}

/** NAV-02 for /auth: a session goes on to /home (and from there to /setup when needed). */
export function redirectIfSignedIn() {
  if (getToken()) throw redirect({ to: '/home' });
}
