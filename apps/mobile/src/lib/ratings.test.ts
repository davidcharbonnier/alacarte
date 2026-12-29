import { QueryClient } from '@tanstack/react-query';
import { formatGrade, invalidateRatings, RatingError, ratingErrors } from './ratings';

jest.mock('./api', () => ({ client: {}, $api: {} }));

describe('ratingErrors (RATE-04)', () => {
  it('needs a grade above 0 and at most 5', () => {
    expect(ratingErrors(0, '')).toEqual(['ratingRequired']);
    expect(ratingErrors(0.5, '')).toEqual([]);
    expect(ratingErrors(5, '')).toEqual([]);
    expect(ratingErrors(5.5, '')).toEqual(['ratingOutOfRange']);
  });

  it('caps the trimmed note at 1000 characters', () => {
    expect(ratingErrors(3, 'x'.repeat(1000))).toEqual([]);
    expect(ratingErrors(3, `  ${'x'.repeat(1000)}  `)).toEqual([]);
    expect(ratingErrors(3, 'x'.repeat(1001))).toEqual(['noteTooLong']);
  });

  it('lists every problem', () => {
    expect(ratingErrors(0, 'x'.repeat(1001))).toEqual(['ratingRequired', 'noteTooLong']);
  });
});

describe('RatingError.duplicate', () => {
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

describe('invalidateRatings (D-27, D-28)', () => {
  it('invalidates viewer ratings, the item community stats, lists and type stats', async () => {
    const qc = new QueryClient();
    const spy = jest.spyOn(qc, 'invalidateQueries');
    await invalidateRatings(qc, 7);
    expect(spy.mock.calls.map(([f]) => f?.queryKey)).toEqual([
      ['get', '/api/rating/viewer/{id}'],
      ['get', '/api/stats/community/{id}', { params: { path: { id: 7 } } }],
      ['get', '/api/items/{type}'],
      ['get', '/api/stats/type/{type}'],
      ['get', '/api/me/items'],
    ]);
  });
});

describe('formatGrade', () => {
  it('shows one decimal in the locale format', () => {
    expect(formatGrade(3, 'en')).toBe('3.0');
    expect(formatGrade(4.5, 'fr')).toBe('4,5');
  });
});
