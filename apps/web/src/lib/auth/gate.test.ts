import { QueryClient } from '@tanstack/react-query';
import { isRedirect } from '@tanstack/react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  dropUserIfSetupRequired,
  isSetupRequired,
  redirectIfSignedIn,
  requireIncompleteProfile,
  requireProfile,
} from './gate';
import { setToken } from './session';

// openapi-fetch captures `fetch` when the client is created: install the mock before ./gate loads ../api.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn();
  globalThis.fetch = mock;
  return mock;
});

const jwt = `h.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))}.s`;
const respond = (status: number, body: unknown) =>
  fetchMock.mockImplementation(async () => Response.json(body, { status })); // fresh body per call
const setupRequired = () => respond(403, { error: 'Profile setup required' });

const store = new Map<string, string>();
const assign = vi.fn();
let queryClient: QueryClient;

/** The `to` of the redirect the guard threw, or undefined when it resolved. */
async function redirectOf(run: () => unknown) {
  try {
    await run();
  } catch (e) {
    if (isRedirect(e)) return e.options.to;
    throw e;
  }
}

beforeEach(() => {
  store.clear();
  assign.mockClear();
  fetchMock.mockReset();
  queryClient = new QueryClient();
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
  vi.stubGlobal('location', { assign, pathname: '/home' });
});

describe('isSetupRequired', () => {
  it('matches only the setup-required error body', () => {
    expect(isSetupRequired({ error: 'Profile setup required' })).toBe(true);
    expect(isSetupRequired({ error: 'Admin access required' })).toBe(false);
    expect(isSetupRequired(undefined)).toBe(false);
  });
});

describe('guards', () => {
  it('sends a signed-out user to /auth without calling the API', async () => {
    expect(await redirectOf(() => requireProfile(queryClient))).toBe('/auth');
    expect(await redirectOf(() => requireIncompleteProfile(queryClient))).toBe('/auth');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('lets a complete profile through, and sends it from /setup and /auth to /home', async () => {
    setToken(jwt);
    respond(200, { display_name: 'Ada L.' });
    expect(await redirectOf(() => requireProfile(queryClient))).toBeUndefined();
    expect(await redirectOf(() => requireIncompleteProfile(queryClient))).toBe('/home');
    expect(await redirectOf(redirectIfSignedIn)).toBe('/home');
  });

  it('routes a 403 "Profile setup required" to /setup and does not sign out', async () => {
    setToken(jwt);
    setupRequired();
    expect(await redirectOf(() => requireProfile(queryClient))).toBe('/setup');
    expect(await redirectOf(() => requireIncompleteProfile(queryClient))).toBeUndefined();
    expect(assign).not.toHaveBeenCalled();
  });

  it('signs out on a 401 and does not route to /setup', async () => {
    setToken(jwt);
    respond(401, { error: 'expired' });
    await expect(requireProfile(queryClient)).rejects.toEqual({ error: 'expired', status: 401 }); // `statusMiddleware` adds the status;
    expect(assign).toHaveBeenCalledWith('/auth');
  });

  it('a later setup 403 drops the cached user so /setup is not bounced back to /home', async () => {
    setToken(jwt);
    respond(200, { display_name: 'Ada L.' });
    await requireProfile(queryClient); // user cached as complete
    expect(await redirectOf(() => requireIncompleteProfile(queryClient))).toBe('/home');
    expect(dropUserIfSetupRequired(queryClient, { error: 'Profile setup required' })).toBe(true);
    setupRequired();
    expect(await redirectOf(() => requireIncompleteProfile(queryClient))).toBeUndefined();
    expect(dropUserIfSetupRequired(queryClient, { error: 'expired' })).toBe(false);
  });

  it('does not treat another 403 as setup required', async () => {
    setToken(jwt);
    respond(403, { error: 'Admin access required' });
    await expect(requireProfile(queryClient)).rejects.toEqual({
      error: 'Admin access required',
      status: 403,
    });
  });
});
