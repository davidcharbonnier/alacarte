import { HttpError } from '@alacarte/domain';
import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteAccount, flagAccountDeleted, takeAccountDeleted } from './account';
import { $api } from './api';
import { checkDisplayName, completeProfile, updateDisplayName } from './profile';

// openapi-fetch captures `fetch` when the client is created: install the mock before ./api loads.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn();
  globalThis.fetch = mock;
  return mock;
});
const respond = (status: number, body: unknown) =>
  fetchMock.mockImplementation(async () => Response.json(body, { status }));

beforeEach(() => {
  fetchMock.mockReset();
});

describe('checkDisplayName', () => {
  it('sends the name as a query parameter and returns availability', async () => {
    respond(200, { available: false });
    expect(await checkDisplayName('Ann B.')).toBe(false);
    const request: Request = fetchMock.mock.calls[0][0];
    expect(new URL(request.url).pathname).toBe('/profile/check-display-name');
    expect(new URL(request.url).searchParams.get('display_name')).toBe('Ann B.');
  });

  it('D-16: rejects on an error response', async () => {
    respond(500, { error: 'boom' });
    await expect(checkDisplayName('Ann')).rejects.toThrow();
  });

  it('D-16: rejects on a network failure', async () => {
    fetchMock.mockRejectedValue(new TypeError('offline'));
    await expect(checkDisplayName('Ann')).rejects.toThrow('offline');
  });
});

describe('completeProfile', () => {
  const queryKey = $api.queryOptions('get', '/api/user/me').queryKey;
  const body = { display_name: 'Ann B.', discoverable: false };

  it('posts the profile and drops the cached user', async () => {
    respond(200, { message: 'ok' });
    const queryClient = new QueryClient();
    queryClient.setQueryData(queryKey, { display_name: '' });
    await completeProfile(queryClient, body);
    const request: Request = fetchMock.mock.calls[0][0];
    expect(request.method).toBe('POST');
    expect(new URL(request.url).pathname).toBe('/profile/complete');
    expect(await request.json()).toEqual(body);
    expect(queryClient.getQueryData(queryKey)).toBeUndefined();
  });

  it('throws and keeps the cache when the API refuses', async () => {
    respond(400, { error: 'Invalid profile data' });
    const queryClient = new QueryClient();
    queryClient.setQueryData(queryKey, { display_name: '' });
    await expect(completeProfile(queryClient, body)).rejects.toThrow('Invalid profile data');
    expect(queryClient.getQueryData(queryKey)).toBeDefined();
  });
});

describe('updateDisplayName (SET-05)', () => {
  const queryKey = $api.queryOptions('get', '/api/user/me').queryKey;

  it('patches the name and caches the returned user', async () => {
    respond(200, { user: { display_name: 'Ann B.' } });
    const queryClient = new QueryClient();
    expect(await updateDisplayName(queryClient, 'Ann B.')).toBeNull();
    const request: Request = fetchMock.mock.calls[0][0];
    expect(request.method).toBe('PATCH');
    expect(new URL(request.url).pathname).toBe('/api/user/me');
    expect(await request.json()).toEqual({ display_name: 'Ann B.' });
    expect(queryClient.getQueryData(queryKey)).toEqual({ display_name: 'Ann B.' });
  });

  it('returns the failing status as an HttpError and keeps the cache', async () => {
    respond(400, { error: 'bad' });
    const queryClient = new QueryClient();
    queryClient.setQueryData(queryKey, { display_name: 'Old' });
    expect(await updateDisplayName(queryClient, 'x')).toEqual(new HttpError(400));
    expect(queryClient.getQueryData(queryKey)).toEqual({ display_name: 'Old' });
  });

  it('returns the error when there is no response', async () => {
    const offline = new TypeError('offline');
    fetchMock.mockRejectedValue(offline);
    expect(await updateDisplayName(new QueryClient(), 'x')).toBe(offline);
  });
});

describe('deleteAccount (SET-08)', () => {
  it('sends DELETE /api/user/me', async () => {
    respond(200, { message: 'ok' });
    await deleteAccount();
    const request: Request = fetchMock.mock.calls[0][0];
    expect(request.method).toBe('DELETE');
    expect(new URL(request.url).pathname).toBe('/api/user/me');
  });

  it('rejects on an error response or a network failure', async () => {
    respond(500, { error: 'boom' });
    await expect(deleteAccount()).rejects.toThrow('500');
    fetchMock.mockRejectedValue(new TypeError('offline'));
    await expect(deleteAccount()).rejects.toThrow('offline');
  });
});

describe('account-deleted flag', () => {
  it('is shown once', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    });
    expect(takeAccountDeleted()).toBe(false);
    flagAccountDeleted();
    expect(takeAccountDeleted()).toBe(true);
    expect(takeAccountDeleted()).toBe(false);
    vi.unstubAllGlobals();
  });
});
