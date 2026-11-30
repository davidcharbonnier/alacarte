import { expect, test } from 'vitest';
import { jpegRotated, jpegSize } from './jpeg';

test('jpegSize reads the stored (unrotated) size', () => {
  expect(jpegSize(jpegRotated)).toEqual({ width: 120, height: 100 });
});
