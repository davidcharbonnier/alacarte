import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { $api } from './api';
import { checkDisplayName, completeProfile } from './profile';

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
