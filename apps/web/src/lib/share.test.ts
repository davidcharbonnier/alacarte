import type { components } from '@alacarte/api-client';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

// ./share loads ./api, which captures `fetch` when the client is created: install the mock first.
vi.hoisted(() => {
  globalThis.fetch = vi.fn();
});

import { currentViewers, invalidateSharing } from './share';

describe('currentViewers (SHARE-04)', () => {
  const rating = (viewers?: { ID: number }[]) => ({ viewers }) as components['schemas']['Rating'];
  it('lists the viewer ids without the author', () => {
    expect(currentViewers(rating([{ ID: 1 }, { ID: 2 }, { ID: 3 }]), 1)).toEqual([2, 3]);
  });
  it('is empty for a private rating', () => {
    expect(currentViewers(rating(), 1)).toEqual([]);
    expect(currentViewers(rating([]), 1)).toEqual([]);
  });
});

describe('invalidateSharing (D-28, DET-10)', () => {
  it('invalidates viewer ratings, community stats, lists, type counts the rating and shareable users', async () => {
    const qc = new QueryClient();
    const spy = vi.spyOn(qc, 'invalidateQueries');
    await invalidateSharing(qc, 7);
    expect(spy.mock.calls.map(([f]) => f?.queryKey)).toEqual([
      ['get', '/api/rating/viewer/{id}'],
      ['get', '/api/stats/community/{id}', { params: { path: { id: 7 } } }],
      ['get', '/api/items/{type}'],
      ['get', '/api/stats/type/{type}'],
      ['get', '/api/me/items'],
      ['get', '/api/rating/{id}', { params: { path: { id: 7 } } }],
      ['get', '/api/users/shareable'],
    ]);
  });
});
