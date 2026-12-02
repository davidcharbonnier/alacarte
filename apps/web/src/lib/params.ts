import { notFound } from '@tanstack/react-router';

/** NAV-04: a non-numeric `itemId` or `ratingId` shows the error screen (NotFoundPage reads the key). */
export function requireNumericId(value: string, key: 'invalidItemId' | 'invalidRatingId') {
  if (!/^\d+$/.test(value)) throw notFound({ data: key });
}
