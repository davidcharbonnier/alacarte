import { readFileSync } from 'node:fs';
import icons from '@alacarte/tokens/icons.json';
import { describe, expect, it } from 'vitest';
import { PREVIEW_SURFACE } from './color-picker';
import { iconLabel, TYPE_ICONS } from './type-icon';

const theme = readFileSync(new URL('../../../tokens/theme.css', import.meta.url), 'utf8');
const card = (block: string) => theme.match(new RegExp(`${block} \\{[^}]*--card: (#\\w+);`))?.[1];

describe('type icons', () => {
  it('registry matches the allowlist', () => {
    expect(Object.keys(TYPE_ICONS).sort()).toEqual([...icons].sort());
  });
  it('labels read as words', () => {
    expect(iconLabel('chef-hat')).toBe('Chef hat');
    expect(iconLabel('flower-2')).toBe('Flower');
  });
  it('preview surfaces are the card colour of each theme', () => {
    expect(PREVIEW_SURFACE).toEqual({ light: card(':root'), dark: card('\\.dark') });
  });
});
