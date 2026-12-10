import icons from '@alacarte/tokens/icons.json';
import typeColors from '@alacarte/tokens/type-colors.json';
import { TYPE_COLORS, TYPE_ICONS, typeColor } from './components/type-icon';

describe('TypeIcon registry', () => {
  it('has one icon per allowlisted name, no more', () => {
    expect(Object.keys(TYPE_ICONS).sort()).toEqual([...icons].sort());
  });

  it('has the colour tokens of packages/tokens', () => {
    expect(Object.keys(TYPE_COLORS).sort()).toEqual(Object.keys(typeColors).sort());
  });

  it('resolves a colour per theme and nothing for unknown names', () => {
    expect(typeColor('claret', 'light')).toBe('#8C2443');
    expect(typeColor('claret', 'dark')).toBe('#EE9AB2');
    expect(typeColor('#ff0000', 'light')).toBeUndefined();
    expect(typeColor('toString', 'dark')).toBeUndefined();
    expect(typeColor(null, 'dark')).toBeUndefined();
  });
});
