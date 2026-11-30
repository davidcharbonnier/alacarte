import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { expectGapFailure, matchGap } from './gaps';
import { rustGaps } from './rust-gaps';

it('matches exact titles, prefixes and the whole suite', () => {
  expect(matchGap(['GET /a works'], 'GET /a works')).toBe('GET /a works');
  expect(matchGap(['GET /a works'], 'GET /a works too')).toBeUndefined();
  expect(matchGap(['GET /a*'], 'GET /a works')).toBe('GET /a*');
  expect(matchGap(['GET /a*'], 'GET /b works')).toBeUndefined();
  expect(matchGap(['*'], 'anything')).toBe('*');
  expect(matchGap([], 'anything')).toBeUndefined();
});

it('a gap test must fail: passing is an error', async () => {
  await expectGapFailure(() => Promise.reject(new Error('missing')), 'hint');
  await expect(expectGapFailure(() => Promise.resolve(), 'remove "x"')).rejects.toThrow(
    'now passes on rust: remove "x"',
  );
});

it('every rust-gaps key names a suite', () => {
  const dir = new URL('../tests/', import.meta.url);
  const names = readdirSync(dir).flatMap((f) =>
    [...readFileSync(new URL(f, dir), 'utf8').matchAll(/suite\('([^']+)'/g)].map((m) => m[1]),
  );
  expect(names).toEqual(expect.arrayContaining(Object.keys(rustGaps)));
});
