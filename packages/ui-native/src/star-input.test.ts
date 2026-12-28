import { gradeAt } from './components/star-input';

describe('gradeAt (RATE-02)', () => {
  it('maps a position to the 0.5 step of the star half under the finger', () => {
    expect(gradeAt(1, 220)).toBe(0.5);
    expect(gradeAt(22, 220)).toBe(0.5);
    expect(gradeAt(23, 220)).toBe(1);
    expect(gradeAt(110, 220)).toBe(2.5);
    expect(gradeAt(220, 220)).toBe(5);
  });

  it('clamps a drag past either edge', () => {
    expect(gradeAt(-30, 220)).toBe(0);
    expect(gradeAt(400, 220)).toBe(5);
  });

  it('gives 0 for an unmeasured row', () => {
    expect(gradeAt(10, 0)).toBe(0);
    expect(gradeAt(10, Number.NaN)).toBe(0);
  });
});
