import { beforeEach, describe, expect, it, vi } from 'vitest';
import { client } from '../api';
import { getFullName, getToken, setFullName, setToken, signOut } from './session';
import { signInWithIdToken } from './sign-in';

// openapi-fetch captures `fetch` when the client is created: install the mock before ../api loads.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn();
  globalThis.fetch = mock;
  return mock;
});

const jwt = (exp: number) => `h.${btoa(JSON.stringify({ exp }))}.s`;
const inOneHour = () => Math.floor(Date.now() / 1000) + 3600;

const respond = (status: number, body: unknown) =>
  fetchMock.mockResolvedValue(Response.json(body, { status }));

const store = new Map<string, string>();
const assign = vi.fn();

beforeEach(() => {
  store.clear();
  assign.mockClear();
  fetchMock.mockReset();
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
  vi.stubGlobal('location', { assign, pathname: '/' });
});

describe('session', () => {
  it('returns a valid token', () => {
    const token = jwt(inOneHour());
    setToken(token);
    expect(getToken()).toBe(token);
  });

  it('drops an expired token', () => {
    setToken(jwt(1));
    expect(getToken()).toBeNull();
    expect(store.size).toBe(0);
  });

  it('decodes a base64url payload', () => {
    // real JWTs are base64url: this payload must contain `-` or `_`
    const payload = btoa(JSON.stringify({ exp: inOneHour(), s: '???>>>' }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    expect(payload).toMatch(/[-_]/);
    const token = `h.${payload}.s`;
    setToken(token);
    expect(getToken()).toBe(token);
  });

  it('treats a malformed token as expired', () => {
    setToken('not-a-jwt');
    expect(getToken()).toBeNull();
  });

  it('signOut clears the token and goes to /auth', () => {
    setToken(jwt(inOneHour()));
    setFullName('Ann Brown');
    signOut();
    expect(getToken()).toBeNull();
    expect(getFullName()).toBe('');
    expect(assign).toHaveBeenCalledWith('/auth');
  });
});

describe('api client', () => {
  it('sends the Bearer token', async () => {
    const token = jwt(inOneHour());
    setToken(token);
    respond(200, {});
    await client.GET('/api/user/me');
    expect(fetchMock.mock.calls[0][0].headers.get('Authorization')).toBe(`Bearer ${token}`);
  });

  it('aborts a request after the 30 s timeout (CACHE-05)', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    respond(200, {});
    await client.GET('/api/user/me');
    expect(timeout).toHaveBeenCalledWith(30_000);
    expect(fetchMock.mock.calls[0][0].signal.aborted).toBe(false);
  });

  it('signs out on a 401', async () => {
    respond(401, { error: 'expired' });
    await client.GET('/api/user/me');
    expect(assign).toHaveBeenCalledWith('/auth');
  });

  it('does not sign out on a 401 while on /auth', async () => {
    vi.stubGlobal('location', { assign, pathname: '/auth' });
    respond(401, { error: 'nope' });
    await client.GET('/api/user/me');
    expect(assign).not.toHaveBeenCalled();
  });
});

describe('signInWithIdToken', () => {
  it('stores the JWT returned by /auth/google', async () => {
    const token = jwt(inOneHour());
    respond(200, { token, user: { ID: 1, full_name: 'Ann Brown' } });
    await signInWithIdToken('google-id-token');
    const request: Request = fetchMock.mock.calls[0][0];
    expect(request.url).toBe('http://api.test/auth/google');
    expect(await request.json()).toEqual({ id_token: 'google-id-token' });
    expect(getToken()).toBe(token);
    expect(getFullName()).toBe('Ann Brown');
  });

  it('throws the API error message and stores nothing', async () => {
    respond(400, { error: 'Invalid Google token' });
    await expect(signInWithIdToken('bad')).rejects.toThrow('Invalid Google token');
    expect(getToken()).toBeNull();
  });
});
