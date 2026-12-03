import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  debounce,
  filterCount,
  filtersActive,
  itemsQuery,
  NO_FILTERS,
  SEARCH_DEBOUNCE,
  withCategory,
} from './item-filters';

describe('itemsQuery (FIL-06/07, LIST-07)', () => {
  it('sends only the page size without filters', () => {
    expect(itemsQuery(NO_FILTERS, undefined, 20)).toEqual({ per_page: 20 });
  });
  it('maps filters to the API parameters and nothing else', () => {
    expect(
      itemsQuery(
        { search: 'brie', categories: { type: 'Soft', origin: 'France' }, hasPicture: true },
        true,
        20,
      ),
    ).toEqual({
      per_page: 20,
      rated: true,
      search: 'brie',
      'filter[has_image]': true,
      'filter[type]': 'Soft',
      'filter[origin]': 'France',
    });
  });
});

describe('filter counts (FIL-02/03)', () => {
  it('counts category and picture filters, not the search', () => {
    const f = { search: 'x', categories: { type: 'Soft' }, hasPicture: true };
    expect(filterCount(f)).toBe(2);
    expect(filterCount({ ...NO_FILTERS, search: 'x' })).toBe(0);
  });
  it('is active with a search or a filter; clear all (NO_FILTERS) is not', () => {
    expect(filtersActive({ ...NO_FILTERS, search: 'x' })).toBe(true);
    expect(filtersActive({ ...NO_FILTERS, hasPicture: true })).toBe(true);
    expect(filtersActive(NO_FILTERS)).toBe(false);
  });
});

describe('withCategory (FIL-05)', () => {
  it('sets, replaces and clears one category, keeping the others', () => {
    const a = withCategory(withCategory(NO_FILTERS, 'type', 'Soft'), 'origin', 'France');
    expect(a.categories).toEqual({ type: 'Soft', origin: 'France' });
    expect(withCategory(a, 'type', 'Hard').categories).toEqual({ origin: 'France', type: 'Hard' });
    expect(withCategory(a, 'type', '').categories).toEqual({ origin: 'France' });
  });
});

describe('debounce (FIL-01)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('runs once with the last arguments, 300 ms after the last call', () => {
    const fn = vi.fn();
    const run = debounce(fn, SEARCH_DEBOUNCE);
    run('b');
    vi.advanceTimersByTime(SEARCH_DEBOUNCE - 1);
    run('brie');
    vi.advanceTimersByTime(SEARCH_DEBOUNCE - 1);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledExactlyOnceWith('brie');
  });
  it('drops a pending run on cancel (clear all, leaving the page)', () => {
    const fn = vi.fn();
    const run = debounce(fn, SEARCH_DEBOUNCE);
    run('brie');
    run.cancel();
    vi.advanceTimersByTime(SEARCH_DEBOUNCE * 2);
    expect(fn).not.toHaveBeenCalled();
  });
});
