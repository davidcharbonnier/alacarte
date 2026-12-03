import { QueryClient } from '@tanstack/react-query';
import { applyShare, invalidateSharing, shareToast, withViewers } from './share';

jest.mock('./api', () => ({ client: {}, $api: {} }));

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
    const share = jest.fn();
    const hide = jest.fn();
    await applyShare({ share: [], hide: [2] }, share, hide);
    expect(share).not.toHaveBeenCalled();
    expect(hide).toHaveBeenCalledWith([2]);
  });

  it('aborts on a failed share: hide never runs, the error is thrown', async () => {
    const hide = jest.fn();
    await expect(
      applyShare({ share: [1], hide: [2] }, () => Promise.reject(new Error('x')), hide),
    ).rejects.toThrow('x');
    expect(hide).not.toHaveBeenCalled();
  });

  it('throws a failed hide after a successful share', async () => {
    const share = jest.fn().mockResolvedValue(undefined);
    await expect(
      applyShare({ share: [1], hide: [2] }, share, () => Promise.reject(new Error('h'))),
    ).rejects.toThrow('h');
    expect(share).toHaveBeenCalled();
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
  it('invalidates viewer ratings, community, the rating and lists', async () => {
    const qc = new QueryClient();
    const spy = jest.spyOn(qc, 'invalidateQueries');
    await invalidateSharing(qc, 7, 10);
    const keys = spy.mock.calls.map(([f]) => f?.queryKey?.[1]);
    expect(keys).toEqual(
      expect.arrayContaining([
        '/api/rating/viewer/{id}',
        '/api/stats/community/{id}',
        '/api/rating/{id}',
        '/api/items/{type}',
        '/api/users/shareable',
      ]),
    );
  });
});

describe('withViewers (#133 carry-over)', () => {
  const u = (ID: number, display_name: string) => ({ ID, display_name, full_name: '' }) as never;
  it('adds current viewers missing from the shareable users, sorted, never the author', () => {
    const out = withViewers([u(3, 'amy'), u(2, 'Bob')], [u(1, 'Me'), u(2, 'Bob'), u(4, 'Cat')], 1);
    expect(out.map((x) => x.ID)).toEqual([3, 2, 4]);
  });
  it('is the shareable users when every viewer is in it', () => {
    expect(withViewers([u(2, 'Bob')], [u(2, 'Bob')], 1).map((x) => x.ID)).toEqual([2]);
  });
});
