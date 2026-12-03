// @vitest-environment jsdom
import '../test/dom';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NO_FILTERS, SEARCH_DEBOUNCE, useItemFilters } from './item-filters';

// The remembered filters are module memory: every test uses its own type name.
let n = 0;
let type: string;
beforeEach(() => {
  vi.useFakeTimers();
  type = `type-${++n}`;
});
afterEach(() => vi.useRealTimers());

const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe('useItemFilters search (FIL-01)', () => {
  it('starts empty', () => {
    const { result } = renderHook(() => useItemFilters(type));
    expect(result.current.filters).toEqual(NO_FILTERS);
    expect(result.current.text).toBe('');
  });
  it('text follows the input at once, filters.search waits for the debounce and is trimmed', () => {
    const { result } = renderHook(() => useItemFilters(type));
    act(() => result.current.setText(' bri'));
    act(() => result.current.setText(' brie '));
    expect(result.current.text).toBe(' brie ');
    wait(SEARCH_DEBOUNCE - 1);
    expect(result.current.filters.search).toBe('');
    wait(1);
    expect(result.current.filters.search).toBe('brie');
    expect(result.current.text).toBe(' brie ');
  });
  it('each keystroke restarts the delay: one search for the last text', () => {
    const { result } = renderHook(() => useItemFilters(type));
    act(() => result.current.setText('b'));
    wait(SEARCH_DEBOUNCE - 50);
    act(() => result.current.setText('br'));
    wait(SEARCH_DEBOUNCE - 50);
    expect(result.current.filters.search).toBe('');
    wait(50);
    expect(result.current.filters.search).toBe('br');
  });
  it('an emptied box applies at once and cancels the pending search', () => {
    const { result } = renderHook(() => useItemFilters(type));
    act(() => result.current.setText('brie'));
    wait(SEARCH_DEBOUNCE);
    act(() => result.current.setText('brie2'));
    act(() => result.current.setText(''));
    expect(result.current.filters.search).toBe('');
    wait(SEARCH_DEBOUNCE * 2);
    expect(result.current.filters.search).toBe('');
  });
});

describe('useItemFilters categories and picture (FIL-05/07)', () => {
  it('sets and clears one category, toggles the picture flag', () => {
    const { result } = renderHook(() => useItemFilters(type));
    act(() => result.current.setCategory('type', 'Soft'));
    act(() => result.current.setCategory('origin', 'France'));
    act(() => result.current.togglePicture());
    expect(result.current.filters).toEqual({
      search: '',
      categories: { type: 'Soft', origin: 'France' },
      hasPicture: true,
    });
    act(() => result.current.setCategory('type', ''));
    act(() => result.current.togglePicture());
    expect(result.current.filters).toEqual({
      search: '',
      categories: { origin: 'France' },
      hasPicture: false,
    });
  });
});

describe('useItemFilters clear all (FIL-03)', () => {
  it('resets text, search, categories and picture at once, and drops a pending search', () => {
    const { result } = renderHook(() => useItemFilters(type));
    act(() => result.current.setText('brie'));
    wait(SEARCH_DEBOUNCE);
    act(() => result.current.setCategory('type', 'Soft'));
    act(() => result.current.togglePicture());
    act(() => result.current.setText('brie2'));
    act(() => result.current.clear());
    expect(result.current.filters).toEqual(NO_FILTERS);
    expect(result.current.text).toBe('');
    wait(SEARCH_DEBOUNCE * 2);
    expect(result.current.filters).toEqual(NO_FILTERS);
  });
});

describe('useItemFilters per type (FIL-10/13)', () => {
  it('a type keeps its filters when left and reopened; another type starts clean', () => {
    const a = renderHook(() => useItemFilters(type));
    act(() => a.result.current.setText('brie'));
    wait(SEARCH_DEBOUNCE);
    act(() => a.result.current.setCategory('type', 'Soft'));
    a.unmount();

    const again = renderHook(() => useItemFilters(type));
    expect(again.result.current.filters).toEqual({
      search: 'brie',
      categories: { type: 'Soft' },
      hasPicture: false,
    });
    expect(again.result.current.text).toBe('brie');
    expect(renderHook(() => useItemFilters(`${type}-other`)).result.current.filters).toEqual(
      NO_FILTERS,
    );
  });
  it('clear all is remembered too', () => {
    const a = renderHook(() => useItemFilters(type));
    act(() => a.result.current.togglePicture());
    act(() => a.result.current.clear());
    a.unmount();
    expect(renderHook(() => useItemFilters(type)).result.current.filters).toEqual(NO_FILTERS);
  });
  it('text typed inside the debounce survives leaving, and no late search fires', () => {
    const a = renderHook(() => useItemFilters(type));
    act(() => a.result.current.setText(' bri'));
    wait(SEARCH_DEBOUNCE - 100);
    a.unmount();
    wait(SEARCH_DEBOUNCE);
    const again = renderHook(() => useItemFilters(type));
    expect(again.result.current.text).toBe('bri');
    expect(again.result.current.filters.search).toBe('bri');
  });
});
