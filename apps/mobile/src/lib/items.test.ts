import {
  type ItemPage,
  mergeEntries,
  mergePages,
  nextPage,
  personalFirst,
  rememberedTab,
  rememberTab,
} from './items';

const page = (n: number, ids: number[], totalPages = 3): ItemPage => ({
  items: ids.map((id) => ({ id, name: `i${id}` })) as ItemPage['items'],
  page: n,
  per_page: 20,
  total: 50,
  total_pages: totalPages,
});

describe('item pages', () => {
  it('merges cross-type pages and drops an item seen twice', () => {
    const entries = (...ids: number[]) => ({ items: ids.map((id) => ({ item: { id } })) });
    expect(mergeEntries([entries(1, 2), entries(2, 3)]).map((e) => e.item.id)).toEqual([1, 2, 3]);
    expect(mergeEntries(undefined)).toEqual([]);
  });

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

describe('my list', () => {
  const ids = (items: { id: number }[]) => items.map((i) => i.id);
  const items = [1, 2, 3, 4].map((id) => ({ id, name: `i${id}` })) as ItemPage['items'];

  it('puts rated items first and keeps server order inside each group (LIST-07)', () => {
    expect(ids(personalFirst(items, new Set([4, 2])))).toEqual([2, 4, 1, 3]);
    expect(ids(personalFirst(items, new Set()))).toEqual([1, 2, 3, 4]);
  });

  it('remembers the tab per type, All by default (NAV-08)', () => {
    expect(rememberedTab('wine')).toBe('all');
    rememberTab('wine', 'mine');
    expect(rememberedTab('wine')).toBe('mine');
    expect(rememberedTab('gin')).toBe('all');
  });
});
