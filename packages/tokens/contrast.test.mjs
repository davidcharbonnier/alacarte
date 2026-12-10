// WCAG 2.2 AA check of theme.css (both themes), the type colours and the icon allowlist.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const css = read('./theme.css');
const block = (selector) => {
  const body = css.match(new RegExp(`^${selector} \\{([^}]*)\\}`, 'm'))?.[1] ?? '';
  return Object.fromEntries([...body.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
};
const themes = { light: block(':root'), dark: block('\\.dark') };

const rgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const lum = (hex) => {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
// `opacity` of `fg` over `bg`, for the `bg-x/10` tints used by components
const mix = (fg, bg, opacity) =>
  `#${rgb(fg)
    .map((v, i) => Math.round(v * opacity + rgb(bg)[i] * (1 - opacity)).toString(16).padStart(2, '0'))
    .join('')}`;

// [foreground, background, minimum]: 4.5 text, 3 controls and icons
const pairs = [
  ['foreground', 'background', 4.5],
  ['card-foreground', 'card', 4.5],
  ['popover-foreground', 'popover', 4.5],
  ['muted-foreground', 'background', 4.5],
  ['muted-foreground', 'card', 4.5],
  ['muted-foreground', 'muted', 4.5],
  ['foreground', 'muted', 4.5],
  ['primary-foreground', 'primary', 4.5],
  ['primary', 'background', 4.5],
  ['primary', 'card', 4.5],
  ['secondary-foreground', 'secondary', 4.5],
  // hovered cards and menu items sit on --secondary
  ['foreground', 'secondary', 4.5],
  ['muted-foreground', 'secondary', 4.5],
  ['personal', 'secondary', 4.5],
  ['recommendation', 'secondary', 4.5],
  ['community', 'secondary', 4.5],
  ['accent-foreground', 'accent', 4.5],
  ['accent', 'background', 4.5],
  ['accent', 'card', 4.5],
  ['accent-soft-foreground', 'accent-soft', 4.5],
  ['destructive-foreground', 'destructive', 4.5],
  ['destructive', 'background', 4.5],
  ['destructive', 'card', 4.5],
  ['success-foreground', 'success', 4.5],
  ['warning-foreground', 'warning', 4.5],
  ['info-foreground', 'info', 4.5],
  ['personal', 'background', 4.5],
  ['personal', 'card', 4.5],
  ['recommendation', 'background', 4.5],
  ['recommendation', 'card', 4.5],
  ['community', 'background', 4.5],
  ['community', 'card', 4.5],
  ['input', 'background', 3],
  ['input', 'card', 3],
  ['ring', 'background', 3],
  ['ring', 'card', 3],
];

for (const [theme, t] of Object.entries(themes)) {
  test(`${theme}: every semantic pair`, () => {
    for (const [fg, bg, min] of pairs) {
      assert.ok(t[fg] && t[bg], `missing --${fg} or --${bg}`);
      const r = ratio(t[fg], t[bg]);
      assert.ok(r >= min, `${theme} --${fg} on --${bg}: ${r.toFixed(2)} < ${min}`);
    }
  });
  test(`${theme}: destructive text on its 10% tint (Alert)`, () => {
    for (const surface of ['background', 'card']) {
      const r = ratio(t.destructive, mix(t.destructive, t[surface], 0.1));
      assert.ok(r >= 4.5, `${theme} destructive on tint over --${surface}: ${r.toFixed(2)}`);
    }
  });
  test(`${theme}: type colours on background and card`, () => {
    for (const [name, v] of Object.entries(JSON.parse(read('./type-colors.json')))) {
      for (const surface of ['background', 'card']) {
        const r = ratio(v[theme], t[surface]);
        assert.ok(r >= 4.5, `${theme} ${name} on --${surface}: ${r.toFixed(2)}`);
      }
    }
  });
}

test('light and dark define the same tokens', () => {
  assert.deepEqual(Object.keys(themes.light).sort(), Object.keys(themes.dark).sort());
});

test('icon allowlist: unique kebab-case names that exist in lucide', async () => {
  const { icons } = await import('lucide-react');
  const names = JSON.parse(read('./icons.json'));
  assert.equal(new Set(names).size, names.length);
  for (const name of names) {
    const pascal = name.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase());
    assert.ok(icons[pascal], `${name} is not a lucide icon`);
  }
});
