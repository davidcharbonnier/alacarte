import type { SchemaField } from '@alacarte/domain';
import { act, renderHook } from '@testing-library/react-native';
import {
  filterCount,
  filtersActive,
  itemsQuery,
  NO_FILTERS,
  SEARCH_DEBOUNCE,
  useItemFilters,
} from './item-filters';

const choice = (key: string, ...values: string[]) =>
  ({
    key,
    label: { en: key, fr: key },
    field_type: 'select',
    order: 0,
    options: values.map((value) => ({ value, label: { en: value, fr: value } })),
  }) as SchemaField;
const fields = [choice('type', 'Soft'), choice('origin', 'France')];

describe('itemsQuery', () => {
  it('sends only the page size without filters', () => {
    expect(itemsQuery(NO_FILTERS, undefined, 20)).toEqual({ per_page: 20 });
  });

  it('maps filters to the API parameters (FIL-06/07, LIST-07)', () => {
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

  it('counts category and picture filters, not the search (FIL-02)', () => {
    const f = { search: 'x', categories: { type: 'Soft' }, hasPicture: true };
    expect(filterCount(f)).toBe(2);
    expect(filtersActive({ ...NO_FILTERS, search: 'x' })).toBe(true);
    expect(filterCount({ ...NO_FILTERS, search: 'x' })).toBe(0);
    expect(filtersActive(NO_FILTERS)).toBe(false);
  });
});

describe('useItemFilters', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('applies the search 300 ms after the last keystroke, trimmed (FIL-01)', async () => {
    const { result } = await renderHook(() => useItemFilters('debounce', fields));
    await act(() => result.current.setText('br'));
    await act(() => jest.advanceTimersByTimeAsync(SEARCH_DEBOUNCE - 1));
    await act(() => result.current.setText(' brie '));
    await act(() => jest.advanceTimersByTimeAsync(SEARCH_DEBOUNCE - 1));
    expect(result.current.filters.search).toBe('');
    await act(() => jest.advanceTimersByTimeAsync(1));
    expect(result.current.filters.search).toBe('brie');
    expect(result.current.text).toBe(' brie ');
  });

  it('sets and clears a category, toggles the picture filter (FIL-05/07)', async () => {
    const { result } = await renderHook(() => useItemFilters('cats', fields));
    await act(() => result.current.setCategory('type', 'Soft'));
    await act(() => result.current.setCategory('origin', 'France'));
    await act(() => result.current.togglePicture());
    expect(result.current.filters).toEqual({
      search: '',
      categories: { type: 'Soft', origin: 'France' },
      hasPicture: true,
    });
    await act(() => result.current.setCategory('type', ''));
    await act(() => result.current.togglePicture());
    expect(result.current.filters).toEqual({
      search: '',
      categories: { origin: 'France' },
      hasPicture: false,
    });
  });

  it('clear all resets text and every filter at once, with no pending search (FIL-03)', async () => {
    const { result } = await renderHook(() => useItemFilters('clear', fields));
    await act(() => result.current.setCategory('type', 'Soft'));
    await act(() => result.current.setText('brie'));
    await act(() => result.current.clear());
    await act(() => jest.advanceTimersByTimeAsync(SEARCH_DEBOUNCE * 2));
    expect(result.current.filters).toEqual(NO_FILTERS);
    expect(result.current.text).toBe('');
  });

  it('keeps the filters per type until the app restarts (FIL-13)', async () => {
    const first = await renderHook(() => useItemFilters('wine', fields));
    await act(() => first.result.current.setText('red'));
    await act(() => jest.advanceTimersByTimeAsync(SEARCH_DEBOUNCE));
    await act(() => first.result.current.togglePicture());
    await first.unmount();
    const again = await renderHook(() => useItemFilters('wine', fields));
    expect(again.result.current.filters).toEqual({
      search: 'red',
      categories: {},
      hasPicture: true,
    });
    expect(again.result.current.text).toBe('red');
    const gin = await renderHook(() => useItemFilters('gin', fields));
    expect(gin.result.current.filters).toEqual(NO_FILTERS);
  });

  it('keeps the typed text when leaving inside the debounce (FIL-13)', async () => {
    const first = await renderHook(() => useItemFilters('beer', fields));
    await act(() => first.result.current.setText('ipa'));
    await first.unmount();
    await act(() => jest.advanceTimersByTimeAsync(SEARCH_DEBOUNCE * 2));
    const again = await renderHook(() => useItemFilters('beer', fields));
    expect(again.result.current.filters.search).toBe('ipa');
    expect(again.result.current.text).toBe('ipa');
  });

  it('drops a renamed option when the schema is refetched, and forgets it (#313)', async () => {
    const renamed = [choice('type', 'soft_cheese'), choice('origin', 'France')];
    const first = await renderHook((f: SchemaField[]) => useItemFilters('rename', f), {
      initialProps: fields,
    });
    await act(() => first.result.current.setCategory('type', 'Soft'));
    await act(() => first.result.current.setCategory('origin', 'France'));
    await first.rerender(renamed);
    expect(first.result.current.filters.categories).toEqual({ origin: 'France' });
    await first.unmount();
    const again = await renderHook(() => useItemFilters('rename', fields));
    expect(again.result.current.filters.categories).toEqual({ origin: 'France' });
  });
});
