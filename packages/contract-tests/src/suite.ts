import { afterAll, beforeAll, describe, it } from 'vitest';
import { closeDb } from './db';
import { env } from './env';
import { expectGapFailure, matchGap } from './gaps';
import { rustGaps } from './rust-gaps';

type TestFn = () => Promise<void>;
type Test = ((title: string, fn: TestFn) => void) & {
  /** Pins a deliberate difference from Go: runs on Rust only, skipped on Go. */
  rustOnly: (title: string, fn: TestFn) => void;
};

/**
 * `describe` with Rust-gap support. A test listed in `rust-gaps.ts` runs as an expected failure
 * on the Rust target (and fails loudly if it passes); on Go it always runs normally.
 */
export function suite(name: string, define: (test: Test) => void) {
  const gaps = rustGaps[name] ?? [];
  const used = new Set<string>();

  describe(name, () => {
    const test: Test = Object.assign(
      (title: string, fn: TestFn) => {
        const gap = matchGap(gaps, title);
        if (!gap) return it(title, fn);
        used.add(gap);
        if (env.target !== 'rust') return it(title, fn);
        it(title, () => expectGapFailure(fn, `remove "${gap}" from rust-gaps.ts[${name}]`));
      },
      { rustOnly: (title: string, fn: TestFn) => it.skipIf(env.target !== 'rust')(title, fn) },
    );
    define(test);

    beforeAll(() => {
      const stale = gaps.filter((g) => !used.has(g));
      if (stale.length) {
        throw new Error(`rust-gaps.ts[${name}] entries match no test: ${stale.join(', ')}`);
      }
    });
    afterAll(closeDb);
  });
}
