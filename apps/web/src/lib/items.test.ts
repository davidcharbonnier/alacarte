import type { components } from '@alacarte/api-client';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import {
  itemQuery,
  itemsKey,
  mergeEntries,
  mergePages,
  nextPage,
  personalFirst,
  rememberedTab,
  rememberTab,
} from './items';

// openapi-fetch captures `fetch` when the client is created: install the mock before ./api loads.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn();
  globalThis.fetch = mock;
  return mock;
});

type ItemPage = components['schemas']['ItemPage'];
const item = (id: number) => ({ id, name: `n${id}`, schema_type: 'wine', user_id: 1 }) as never;
const page = (p: number, ids: number[], total_pages = 3): ItemPage => ({
  items: ids.map(item),
  page: p,
  per_page: 2,
  total: 6,
  total_pages,
});

describe('mergeEntries', () => {
  const entries = (...ids: number[]) => ({ items: ids.map((id) => ({ item: { id } })) });
  it('concatenates the pages of a cross-type list and shows a shifted item once', () => {
    expect(mergeEntries([entries(1, 2), entries(2, 3)]).map((e) => e.item.id)).toEqual([1, 2, 3]);
  });
});

describe('mergePages (LIST-06, LIST-15)', () => {
  it('concatenates pages in server order', () => {
    const ids = mergePages([page(1, [1, 2]), page(2, [3, 4])]).map((i) => i.id);
    expect(ids).toEqual([1, 2, 3, 4]);
  });
  it('shows an item that shifted onto the next page once', () => {
    const ids = mergePages([page(1, [1, 2]), page(2, [2, 3])]).map((i) => i.id);
    expect(ids).toEqual([1, 2, 3]);
  });
  it('is empty without pages', () => {
    expect(mergePages([])).toEqual([]);
  });
});

describe('nextPage', () => {
  it('continues until the last page', () => {
    expect(nextPage(page(1, [1, 2]))).toBe(2);
    expect(nextPage(page(3, [5, 6]))).toBeUndefined();
    expect(nextPage(page(1, [], 0))).toBeUndefined();
  });
});

describe('NAV-08 remembered tab', () => {
  it('defaults to All and remembers the choice per type', () => {
    expect(rememberedTab('wine')).toBe('all');
    rememberTab('wine', 'mine');
    expect(rememberedTab('wine')).toBe('mine');
    expect(rememberedTab('gin')).toBe('all');
  });
});

describe('LIST-07 list keys', () => {
  it('keeps the rated list apart from the all list', () => {
    expect(itemsKey('wine', true)[2]).toMatchObject({ params: { query: { rated: true } } });
    expect(itemsKey('wine', false)[2]).not.toHaveProperty('params.query.rated');
  });
});

describe('LIST-07 personalFirst', () => {
  it('puts rated items first, each group in server order', () => {
    const ids = personalFirst(
      [1, 2, 3, 4].map((id) => ({ id })),
      new Set([3, 1]),
    ).map((i) => i.id);
    expect(ids).toEqual([1, 3, 2, 4]);
  });
});

describe('itemQuery (DET-01)', () => {
  const run = (status: number, body: unknown) => {
    fetchMock.mockImplementation(async () => Response.json(body, { status }));
    return new QueryClient().fetchQuery({ ...itemQuery('wine', 7), retry: false });
  };
  it('returns the item', async () => {
    expect(await run(200, { id: 7 })).toEqual({ id: 7 });
    expect(new URL(fetchMock.mock.calls.at(-1)?.[0].url).pathname).toBe('/api/items/wine/7');
  });
  it('rejects with the HTTP status and the error body', async () => {
    await expect(run(404, { error: 'nope' })).rejects.toEqual({ error: 'nope', status: 404 });
    await expect(run(500, { error: 'boom' })).rejects.toMatchObject({ status: 500 });
  });
  it('does not retry a 404 or a setup 403, retries other failures up to 3 times', () => {
    const { retry } = itemQuery('wine', 7);
    expect(retry(0, { status: 404 })).toBe(false);
    expect(retry(0, { error: 'Profile setup required', status: 403 })).toBe(false);
    expect(retry(2, { status: 500 })).toBe(true);
    expect(retry(3, { status: 500 })).toBe(false);
  });
});
