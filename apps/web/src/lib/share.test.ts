import type { components } from '@alacarte/api-client';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

// ./share loads ./api, which captures `fetch` when the client is created: install the mock first.
vi.hoisted(() => {
  globalThis.fetch = vi.fn();
});

import { applyShare, currentViewers, invalidateSharing, shareToast, withViewers } from './share';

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

describe('applyShare (SHARE-08, D-23)', () => {
  it('shares first, then hides', async () => {
    const order: string[] = [];
    await applyShare(
      { share: [1], hide: [2] },
      async () => void order.push('share'),
      async () => void order.push('hide'),
    );
    expect(order).toEqual(['share', 'hide']);
  });
  it('skips an empty side', async () => {
    const share = vi.fn();
    const hide = vi.fn();
    await applyShare({ share: [], hide: [2] }, share, hide);
    expect(share).not.toHaveBeenCalled();
    expect(hide).toHaveBeenCalledWith([2]);
  });
  it('aborts on a failed share: hide never runs, the error is thrown', async () => {
    const hide = vi.fn();
    await expect(
      applyShare({ share: [1], hide: [2] }, () => Promise.reject(new Error('x')), hide),
    ).rejects.toThrow('x');
    expect(hide).not.toHaveBeenCalled();
  });
  it('throws a failed hide after a successful share', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    await expect(
      applyShare({ share: [1], hide: [2] }, share, () => Promise.reject(new Error('h'))),
    ).rejects.toThrow('h');
    expect(share).toHaveBeenCalledWith([1]);
  });
});

describe('shareToast (SHARE-09)', () => {
  it('picks the message by what changed', () => {
    expect(shareToast({ share: [1], hide: [] })).toEqual({ key: 'shareRatingSuccess' });
    expect(shareToast({ share: [], hide: [1, 2] })).toEqual({
      key: 'ratingUnsharedFromUsers',
      count: 2,
    });
    expect(shareToast({ share: [1], hide: [2] })).toEqual({ key: 'sharingPreferencesUpdated' });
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
      ['get', '/api/rating/{id}', { params: { path: { id: 7 } } }],
      ['get', '/api/users/shareable'],
    ]);
  });
});

describe('withViewers (#133/#148 carry-over)', () => {
  const u = (ID: number, display_name: string) => ({ ID, display_name, full_name: '' }) as never;
  it('adds current viewers missing from the shareable users, sorted, never the author', () => {
    const out = withViewers([u(3, 'amy'), u(2, 'Bob')], [u(1, 'Me'), u(2, 'Bob'), u(4, 'Cat')], 1);
    expect(out.map((x) => x.ID)).toEqual([3, 2, 4]);
  });
  it('is the shareable users when every viewer is in it', () => {
    expect(withViewers([u(2, 'Bob')], [u(2, 'Bob')], 1).map((x) => x.ID)).toEqual([2]);
  });
});
