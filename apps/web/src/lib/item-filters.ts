import { pruneCategories, type SchemaField } from '@alacarte/domain';
import { useEffect, useMemo, useRef, useState } from 'react';

/** FIL-01: delay between the last keystroke and the server search. */
export const SEARCH_DEBOUNCE = 300;

export type ItemFilters = {
  /** Trimmed text of the `search` query param, `''` for none. */
  search: string;
  /** FIL-06: schema field key to the chosen option value; a cleared category has no entry. */
  categories: Record<string, string>;
  /** FIL-07: `filter[has_image]=true`. */
  hasPicture: boolean;
};

export const NO_FILTERS: ItemFilters = { search: '', categories: {}, hasPicture: false };

/** FIL-02: filters behind the toggle badge (the search text is not counted). */
export const filterCount = (f: ItemFilters) =>
  Object.keys(f.categories).length + (f.hasPicture ? 1 : 0);

/** FIL-03/11/12 (D-29): search or any filter is on. */
export const filtersActive = (f: ItemFilters) => f.search !== '' || filterCount(f) > 0;

/**
 * Query of `GET /api/items/{type}`: only parameters the API declares (`search`, `rated`,
 * `filter[<field key>]`, `filter[has_image]`); nothing is filtered on the client (D-17).
 */
export function itemsQuery(filters: ItemFilters, rated: boolean | undefined, perPage: number) {
  return {
    per_page: perPage,
    ...(rated && { rated: true }),
    ...(filters.search && { search: filters.search }),
    ...(filters.hasPicture && { 'filter[has_image]': true }),
    ...Object.fromEntries(Object.entries(filters.categories).map(([k, v]) => [`filter[${k}]`, v])),
  };
}

/** FIL-05: sets a category; `''` clears it. */
export function withCategory(f: ItemFilters, key: string, value: string): ItemFilters {
  const { [key]: _, ...rest } = f.categories;
  return { ...f, categories: value ? { ...rest, [key]: value } : rest };
}

/** Runs `fn` with the last arguments once `ms` passed without a call; `cancel` drops a pending run. */
export function debounce<A extends unknown[]>(fn: (...args: A) => void, ms: number) {
  let id: ReturnType<typeof setTimeout> | undefined;
  const run = (...args: A) => {
    clearTimeout(id);
    id = setTimeout(() => fn(...args), ms);
  };
  run.cancel = () => clearTimeout(id);
  return run;
}

// FIL-13: filters per item type, for the session (module memory, gone on reload).
const remembered = new Map<string, ItemFilters>();

/**
 * Filter state of one item type, shared by both tabs (FIL-10). `text` follows the input at once;
 * `filters.search` catches up after `SEARCH_DEBOUNCE` ms, and a clear applies at once. Leaving the
 * type remembers the typed text even if the debounce has not fired.
 */
export function useItemFilters(type: string, fields: SchemaField[]) {
  const [filters, setFilters] = useState(() => remembered.get(type) ?? NO_FILTERS);
  const [text, setText] = useState(filters.search);
  // A refetched schema may no longer offer a chosen option (#313). Set during render, so the stale
  // slug is never requested.
  const categories = pruneCategories(filters.categories, fields);
  if (categories !== filters.categories) setFilters({ ...filters, categories });
  const latest = useRef({ filters, text });
  latest.current = { filters, text };
  const applySearch = useMemo(
    () => debounce((v: string) => setFilters((f) => ({ ...f, search: v.trim() })), SEARCH_DEBOUNCE),
    [],
  );
  useEffect(
    () => () => {
      applySearch.cancel();
      remembered.set(type, {
        ...latest.current.filters,
        search: latest.current.text.trim(),
      });
    },
    [type, applySearch],
  );
  return {
    filters,
    text,
    /** An emptied box applies at once; anything else waits for the debounce. */
    setText: (value: string) => {
      setText(value);
      if (value === '') {
        applySearch.cancel();
        setFilters((f) => ({ ...f, search: '' }));
      } else applySearch(value);
    },
    setCategory: (key: string, value: string) => setFilters((f) => withCategory(f, key, value)),
    togglePicture: () => setFilters((f) => ({ ...f, hasPicture: !f.hasPicture })),
    /** FIL-03 */
    clear: () => {
      applySearch.cancel();
      setText('');
      setFilters(NO_FILTERS);
    },
  };
}
