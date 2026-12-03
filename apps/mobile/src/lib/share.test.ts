import { QueryClient } from '@tanstack/react-query';
import { invalidateSharing } from './share';

jest.mock('./api', () => ({ client: {}, $api: {} }));

describe('invalidateSharing (D-28, DET-10)', () => {
  it('invalidates viewer ratings, community, the item rating route (item id) and lists', async () => {
    const qc = new QueryClient();
    const spy = jest.spyOn(qc, 'invalidateQueries');
    await invalidateSharing(qc, 7);
    const keys = spy.mock.calls.map(([f]) => f?.queryKey);
    expect(keys).toEqual(
      expect.arrayContaining([
        ['get', '/api/rating/{id}', { params: { path: { id: 7 } } }],
        ['get', '/api/stats/community/{id}', { params: { path: { id: 7 } } }],
        ['get', '/api/rating/viewer/{id}'],
        ['get', '/api/items/{type}'],
        ['get', '/api/users/shareable'],
      ]),
    );
  });
});
