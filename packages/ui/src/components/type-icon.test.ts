import { readFileSync } from 'node:fs';
import icons from '@alacarte/tokens/icons.json';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PREVIEW_SURFACE } from './color-picker';
import { iconLabel, TYPE_ICONS, TypeIcon } from './type-icon';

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
  it('unknown icon falls back to the help icon, unknown colour to the muted foreground', () => {
    const html = (icon: string, color: string) =>
      renderToStaticMarkup(createElement(TypeIcon, { icon, color }));
    expect(html('legacy-name', '#E67E22')).toContain('lucide-circle-help');
    expect(html('legacy-name', '#E67E22')).toContain('text-muted-foreground');
    expect(html('wine', 'claret')).toContain('lucide-wine');
  });
});
