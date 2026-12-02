import { CircleHelp, Pizza, Wine } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { accentColor, resolveIcon } from './icons';

describe('resolveIcon', () => {
  it('maps Material names to lucide icons', () => {
    expect(resolveIcon('LocalPizza')).toBe(Pizza);
    expect(resolveIcon('WineBar')).toBe(Wine);
  });
  it('falls back to the help icon for unknown or missing names', () => {
    expect(resolveIcon('Nope')).toBe(CircleHelp);
    expect(resolveIcon(null)).toBe(CircleHelp);
  });
});

describe('accentColor', () => {
  it('accepts #RRGGBB, with or without #', () => {
    expect(accentColor('#FF9800')).toBe('#FF9800');
    expect(accentColor('FF9800')).toBe('#FF9800');
  });
  it('reads 8 digits as Flutter #AARRGGBB', () => {
    expect(accentColor('#80FF9800')).toBe('#FF980080');
  });
  it('rejects anything else so it never reaches a style attribute', () => {
    expect(accentColor('orange')).toBeUndefined();
    expect(accentColor('#f90')).toBeUndefined();
    expect(accentColor('red; background:url(x)')).toBeUndefined();
    expect(accentColor('')).toBeUndefined();
    expect(accentColor(undefined)).toBeUndefined();
  });
});
