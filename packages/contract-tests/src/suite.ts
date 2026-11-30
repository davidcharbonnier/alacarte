import { afterAll, beforeAll, describe, it } from 'vitest';
import { closeDb } from './db';
import { env } from './env';
import { expectGapFailure, matchGap } from './gaps';
import { rustGaps } from './rust-gaps';

type TestFn = () => Promise<void>;

/**
 * `describe` with Rust-gap support. A test listed in `rust-gaps.ts` runs as an expected failure
 * on the Rust target (and fails loudly if it passes); on Go it always runs normally.
 */
export function suite(name: string, define: (test: (title: string, fn: TestFn) => void) => void) {
  const gaps = rustGaps[name] ?? [];
  const used = new Set<string>();

  describe(name, () => {
    define((title, fn) => {
      const gap = matchGap(gaps, title);
      if (!gap) return it(title, fn);
      used.add(gap);
      if (env.target !== 'rust') return it(title, fn);
      it(title, () => expectGapFailure(fn, `remove "${gap}" from rust-gaps.ts[${name}]`));
    });

    beforeAll(() => {
      const stale = gaps.filter((g) => !used.has(g));
      if (stale.length) {
        throw new Error(`rust-gaps.ts[${name}] entries match no test: ${stale.join(', ')}`);
      }
    });
    afterAll(closeDb);
  });
}
