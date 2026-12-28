import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ColorPicker, type ColorPickerLabels } from './color-picker';

const fr: Record<string, string> = { claret: 'Bordeaux', ocean: 'Océan' };
const labels: ColorPickerLabels = {
  color: (name) => fr[name] ?? `couleur ${name}`,
  light: 'Thème clair',
  dark: 'Thème sombre',
};

describe('ColorPicker', () => {
  it('takes the swatch names, the preview names and the captions from labels', () => {
    const html = renderToStaticMarkup(
      <ColorPicker value="claret" onValueChange={() => {}} labels={labels} />,
    );
    expect(html).toContain('aria-label="Océan"');
    expect(html).toContain('title="Océan"');
    expect(html).toContain('>Bordeaux</span>');
    expect(html).toContain('Thème clair');
    expect(html).toContain('Thème sombre');
    expect(html).not.toMatch(/>Claret<| theme</);
  });
});
