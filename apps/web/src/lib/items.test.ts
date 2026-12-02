import type { components } from '@alacarte/api-client';
import { describe, expect, it } from 'vitest';
import { mergePages, nextPage } from './items';

type ItemPage = components['schemas']['ItemPage'];
const item = (id: number) => ({ id, name: `n${id}`, schema_type: 'wine', user_id: 1 }) as never;
const page = (p: number, ids: number[], total_pages = 3): ItemPage => ({
  items: ids.map(item),
  page: p,
  per_page: 2,
  total: 6,
  total_pages,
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
