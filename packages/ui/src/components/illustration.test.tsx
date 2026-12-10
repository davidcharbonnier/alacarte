import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ILLUSTRATIONS, Illustration } from './illustration';
import { StatePanel } from './state-panel';

describe('Illustration', () => {
  it.each(ILLUSTRATIONS)('%s is decorative and draws only with tokens', (name) => {
    const html = renderToStaticMarkup(<Illustration name={name} />);
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toMatch(/#[0-9a-f]{3,6}/i);
    expect(html).toContain('var(--');
  });

  it('draws the type icon in the slot only when given one, in the type colour', () => {
    expect(renderToStaticMarkup(<Illustration name="plate" />)).not.toContain('lucide');
    const html = renderToStaticMarkup(<Illustration name="plate" icon="wine" color="claret" />);
    expect(html).toContain('lucide-wine');
    expect(html).toContain('--type-light:#8C2443');
  });

  it('StatePanel shows the illustration instead of the icon', () => {
    const html = renderToStaticMarkup(<StatePanel illustration="error" title="Could not load" />);
    expect(html).toContain('<svg');
    expect(html).toContain('Could not load');
  });
});
