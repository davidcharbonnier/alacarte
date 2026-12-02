import type { components } from '@alacarte/api-client';
import { describe, expect, it } from 'vitest';
import { formatGrade, itemRatings } from './ratings';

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

it('formatGrade uses the language decimal separator (I18N-09)', () => {
  expect(formatGrade('en', 4.5)).toBe('4.5');
  expect(formatGrade('fr', 4.5)).toBe('4,5');
  expect(formatGrade('en', 4)).toBe('4.0');
});
