import { type ItemPage, mergePages, nextPage } from './items';

const page = (n: number, ids: number[], totalPages = 3): ItemPage => ({
  items: ids.map((id) => ({ id, name: `i${id}` })) as ItemPage['items'],
  page: n,
  per_page: 20,
  total: 50,
  total_pages: totalPages,
});

describe('item pages', () => {
  it('asks for the next page until the last (LIST-06)', () => {
    expect(nextPage(page(1, []))).toBe(2);
    expect(nextPage(page(3, []))).toBeUndefined();
  });

  it('merges pages in server order and drops an id seen twice', () => {
    expect(mergePages([page(1, [1, 2, 3]), page(2, [3, 4])]).map((i) => i.id)).toEqual([
      1, 2, 3, 4,
    ]);
    expect(mergePages(undefined)).toEqual([]);
    expect(mergePages([{ ...page(1, []), items: null } as unknown as ItemPage])).toEqual([]);
  });
});
