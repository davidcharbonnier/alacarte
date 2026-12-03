// Import first in a DOM test file (the file also starts with `// @vitest-environment jsdom`).
// Registers jest-dom matchers, unmounts after each test (vitest has no globals, so Testing Library
// cannot do it itself) and shims the two things jsdom lacks: pointer capture (StarInput, Radix Select)
// and scrollIntoView (Radix Select). ResizeObserver is not needed by the tested components: add it here
// when a new one needs it.
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(cleanup);

const captured = new WeakMap<Element, Set<number>>();
const ids = (el: Element) => {
  const set = captured.get(el) ?? new Set<number>();
  captured.set(el, set);
  return set;
};
Object.assign(Element.prototype, {
  setPointerCapture(this: Element, id: number) {
    ids(this).add(id);
  },
  hasPointerCapture(this: Element, id: number) {
    return ids(this).has(id);
  },
  releasePointerCapture(this: Element, id: number) {
    ids(this).delete(id);
  },
  scrollIntoView() {},
});
