import type { components } from '@alacarte/api-client';
import { MutationObserver, QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import {
  formatGrade,
  gradeAt,
  gradeForKey,
  invalidateRatings,
  itemRatings,
  RatingError,
  ratingErrors,
  ratingMutations,
  recentRatings,
} from './ratings';

// openapi-fetch captures `fetch` when the client is created: install the mock before ./api loads.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn();
  globalThis.fetch = mock;
  return mock;
});

const rating = (ID: number, item_id: number, user_id: number) =>
  ({ ID, item_id, user_id, grade: 4 }) as components['schemas']['Rating'];

describe('itemRatings (DET-08/09, RATE-12)', () => {
  const all = [rating(1, 5, 2), rating(2, 5, 1), rating(3, 6, 1), rating(4, 5, 1), rating(5, 5, 3)];
  it('splits the item ratings into the first own one and the others', () => {
    const { mine, others } = itemRatings(all, 5, 1);
    expect(mine?.ID).toBe(2);
    expect(others.map((r) => r.ID)).toEqual([1, 5]);
  });
  it('has no own rating when the viewer did not rate the item', () => {
    expect(itemRatings(all, 6, 2).mine).toBeUndefined();
    expect(itemRatings(all, 7, 1)).toEqual({ mine: undefined, others: [] });
  });
});

describe('recentRatings (Home)', () => {
  const at = (ID: number, schema_id: number, UpdatedAt: string) =>
    ({ ID, UpdatedAt, item: { schema_id } }) as components['schemas']['Rating'];
  it('keeps ratings of the given types, newest edit first, up to the limit', () => {
    const all = [
      at(1, 1, '2026-01-01'),
      at(2, 2, '2026-03-01'),
      at(3, 9, '2026-04-01'),
      at(4, 1, '2026-02-01'),
    ];
    expect(recentRatings(all, [{ id: 1 }, { id: 2 }]).map((x) => x.rating.ID)).toEqual([2, 4, 1]);
    expect(recentRatings(all, [{ id: 1 }, { id: 2 }], 2).map((x) => x.schema.id)).toEqual([2, 1]);
  });
});

it('formatGrade uses the language decimal separator (I18N-09)', () => {
  expect(formatGrade('en', 4.5)).toBe('4.5');
  expect(formatGrade('fr', 4.5)).toBe('4,5');
  expect(formatGrade('en', 4)).toBe('4.0');
});

describe('gradeAt (RATE-02)', () => {
  it('maps a position to the 0.5 step of the star half under the pointer', () => {
    expect(gradeAt(1, 200)).toBe(0.5);
    expect(gradeAt(20, 200)).toBe(0.5);
    expect(gradeAt(21, 200)).toBe(1);
    expect(gradeAt(100, 200)).toBe(2.5);
    expect(gradeAt(200, 200)).toBe(5);
  });
  it('clamps a drag past either edge and ignores an unmeasured row', () => {
    expect(gradeAt(-30, 200)).toBe(0);
    expect(gradeAt(400, 200)).toBe(5);
    expect(gradeAt(10, 0)).toBe(0);
    expect(gradeAt(10, Number.NaN)).toBe(0);
  });
});

describe('gradeForKey (RATE-02)', () => {
  it('steps by 0.5 with arrows, 1 with Page keys, clamped to 0-5', () => {
    expect(gradeForKey('ArrowRight', 2)).toBe(2.5);
    expect(gradeForKey('ArrowUp', 5)).toBe(5);
    expect(gradeForKey('ArrowLeft', 2)).toBe(1.5);
    expect(gradeForKey('ArrowDown', 0)).toBe(0);
    expect(gradeForKey('PageUp', 4.5)).toBe(5);
    expect(gradeForKey('PageDown', 0.5)).toBe(0);
  });
  it('jumps with Home and End, ignores other keys', () => {
    expect(gradeForKey('Home', 3)).toBe(0);
    expect(gradeForKey('End', 3)).toBe(5);
    expect(gradeForKey('Tab', 3)).toBeUndefined();
  });
});

describe('ratingErrors (RATE-04)', () => {
  it('needs a grade above 0 and at most 5', () => {
    expect(ratingErrors(0, '')).toEqual(['ratingRequired']);
    expect(ratingErrors(0.5, '')).toEqual([]);
    expect(ratingErrors(5, '')).toEqual([]);
    expect(ratingErrors(5.5, '')).toEqual(['ratingOutOfRange']);
  });
  it('caps the trimmed note at 1000 characters', () => {
    expect(ratingErrors(3, `  ${'x'.repeat(1000)}  `)).toEqual([]);
    expect(ratingErrors(3, 'x'.repeat(1001))).toEqual(['noteTooLong']);
    expect(ratingErrors(0, 'x'.repeat(1001))).toEqual(['ratingRequired', 'noteTooLong']);
  });
});

describe('RatingError.duplicate (issue #179)', () => {
  it('spots the unique-index 400 the API answers after a soft delete', () => {
    const sql =
      'ERROR: duplicate key value violates unique constraint "idx_ratings_user_item" (SQLSTATE 23505)';
    expect(new RatingError(400, sql).duplicate).toBe(true);
    expect(new RatingError(400, 'Invalid request body').duplicate).toBe(false);
    expect(new RatingError(500, sql).duplicate).toBe(false);
  });

  it('spots the fixed text of the Rust API', () => {
    const text = 'You have already rated this item';
    expect(new RatingError(400, text).duplicate).toBe(true);
    expect(new RatingError(500, text).duplicate).toBe(false);
  });
});

describe('rating mutations (RATE-05/09/10, D-27/D-28)', () => {
  const keys = (spy: { mock: { calls: unknown[][] } }) =>
    spy.mock.calls.map(([f]) => (f as { queryKey: unknown }).queryKey);
  const run = (name: 'create' | 'update' | 'remove', status: number, body: unknown = {}) => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => Response.json(body, { status }));
    const qc = new QueryClient();
    const spy = vi.spyOn(qc, 'invalidateQueries');
    const options = ratingMutations(qc)[name] as never;
    const vars = { grade: 4, note: 'n', item_id: 7 };
    const result = new MutationObserver(qc, options).mutate(
      (name === 'create' ? vars : { id: 3, ...vars }) as never,
    );
    return { spy, result };
  };
  const stale = [
    ['get', '/api/rating/viewer/{id}'],
    ['get', '/api/stats/community/{id}', { params: { path: { id: 7 } } }],
    ['get', '/api/items/{type}'],
    ['get', '/api/stats/type/{type}'],
    ['get', '/api/me/items'],
  ];

  it('invalidateRatings marks viewer ratings, the item community stats, lists and type stats', async () => {
    const qc = new QueryClient();
    const spy = vi.spyOn(qc, 'invalidateQueries');
    await invalidateRatings(qc, 7);
    expect(keys(spy)).toEqual(stale);
  });
  it('refetches viewer ratings and the item stats even when no screen uses them', async () => {
    const qc = new QueryClient();
    const spy = vi.spyOn(qc, 'invalidateQueries');
    await invalidateRatings(qc, 7);
    const types = spy.mock.calls.map(([f]) => (f as { refetchType?: string }).refetchType);
    expect(types).toEqual(['all', 'all', undefined, undefined, undefined]);
  });
  it.each([
    ['create', 'POST', '/api/rating/new'],
    ['update', 'PUT', '/api/rating/3'],
    ['remove', 'DELETE', '/api/rating/3'],
  ] as const)('%s calls the API and invalidates', async (name, method, path) => {
    const { spy, result } = run(name, 200);
    await result;
    const request = fetchMock.mock.calls[0][0] as Request;
    expect([request.method, new URL(request.url).pathname]).toEqual([method, path]);
    expect(keys(spy)).toEqual(stale);
    if (name !== 'remove') {
      expect(await request.json()).toEqual({ grade: 4, note: 'n', item_id: 7 });
    }
  });
  it('invalidates also when the call fails, and rejects with a RatingError', async () => {
    const { spy, result } = run('remove', 404, { error: 'not found' });
    await expect(result).rejects.toMatchObject({ status: 404 });
    expect(keys(spy)).toEqual(stale);
  });
  it('flags the duplicate 400 of a re-rate after delete, without exposing the SQL as a message key', async () => {
    const sql = 'ERROR: duplicate key value violates unique constraint (SQLSTATE 23505)';
    const { result } = run('create', 400, { error: sql });
    const error = await result.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RatingError);
    expect((error as RatingError).duplicate).toBe(true);
    const other = await run('create', 400, { error: 'Invalid request body' }).result.catch(
      (e: unknown) => e,
    );
    expect((other as RatingError).duplicate).toBe(false);
  });
});
