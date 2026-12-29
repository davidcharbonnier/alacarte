import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

// ./privacy loads ./api, which captures `fetch` when the client is created: install the mock first.
vi.hoisted(() => {
  globalThis.fetch = vi.fn();
});

import { invalidatePrivacy, typeChips } from './privacy';

describe('invalidatePrivacy (PRIV-10, D-28)', () => {
  it('invalidates viewer ratings, community, lists, type counts and shareable users', async () => {
    const qc = new QueryClient();
    const spy = vi.spyOn(qc, 'invalidateQueries');
    await invalidatePrivacy(qc);
    expect(spy.mock.calls.map(([f]) => f?.queryKey)).toEqual([
      ['get', '/api/rating/viewer/{id}'],
      ['get', '/api/stats/community/{id}'],
      ['get', '/api/items/{type}'],
      ['get', '/api/stats/type/{type}'],
      ['get', '/api/users/shareable'],
      ['get', '/api/me/items'],
    ]);
  });
});

describe('typeChips (PRIV-07)', () => {
  const r = (schema_id: number) => ({ item: { schema_id } });
  const names: Record<number, string> = { 10: 'Cheese', 20: 'Gin' };
  it('counts shared ratings per type in first-appearance order', () => {
    expect(typeChips([r(20), r(10), r(20)], (id) => names[id])).toEqual([
      { id: 20, name: 'Gin', count: 2 },
      { id: 10, name: 'Cheese', count: 1 },
    ]);
  });
  it('leaves out a type without a name', () => {
    expect(typeChips([r(10), r(99)], (id) => names[id])).toEqual([
      { id: 10, name: 'Cheese', count: 1 },
    ]);
  });
  it('is empty without shared ratings', () => {
    expect(typeChips([], () => 'x')).toEqual([]);
  });
});
