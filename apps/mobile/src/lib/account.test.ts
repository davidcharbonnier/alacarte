import { confirmsDeletion } from './account';

describe('confirmsDeletion (D-13)', () => {
  it('needs the exact name, trimmed', () => {
    expect(confirmsDeletion('Alice B.', 'Alice B.')).toBe(true);
    expect(confirmsDeletion('  Alice B. ', 'Alice B.')).toBe(true);
    expect(confirmsDeletion('alice b.', 'Alice B.')).toBe(false);
    expect(confirmsDeletion('Alice', 'Alice B.')).toBe(false);
    expect(confirmsDeletion('', 'Alice B.')).toBe(false);
  });
  it('never confirms against an empty name', () => {
    expect(confirmsDeletion('', '')).toBe(false);
    expect(confirmsDeletion('  ', '')).toBe(false);
  });
});
