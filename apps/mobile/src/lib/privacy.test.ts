import { QueryClient } from '@tanstack/react-query';
import { invalidatePrivacy } from './privacy';

jest.mock('./api', () => ({ client: {}, $api: {} }));

describe('invalidatePrivacy (PRIV-10, D-28)', () => {
  it('invalidates viewer ratings, community, lists, type counts and shareable users', async () => {
    const qc = new QueryClient();
    const spy = jest.spyOn(qc, 'invalidateQueries');
    await invalidatePrivacy(qc);
    expect(spy.mock.calls.map(([f]) => f?.queryKey?.[1])).toEqual([
      '/api/rating/viewer/{id}',
      '/api/stats/community/{id}',
      '/api/items/{type}',
      '/api/stats/type/{type}',
      '/api/users/shareable',
      '/api/me/items',
    ]);
  });
});
