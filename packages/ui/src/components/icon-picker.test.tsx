import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { filterIcons, IconPicker, type IconPickerLabels } from './icon-picker';

const fr: Record<string, string> = { beer: 'Bière', egg: 'Œuf', 'egg-fried': 'Œuf au plat' };
const labels: IconPickerLabels = {
  placeholder: 'Choisir une icône',
  title: 'Choix de l’icône',
  search: 'Rechercher des icônes',
  grid: 'Icônes',
  empty: (query) => `Rien pour ${query}`,
  icon: (name) => fr[name] ?? name,
};

describe('IconPicker', () => {
  it('searches the translated name, ignoring accents and the œ ligature', () => {
    expect(filterIcons('biere', labels.icon)).toEqual(['beer']);
    expect(filterIcons(' OEUF ', labels.icon)).toEqual(['egg', 'egg-fried']);
    expect(filterIcons('œuf', labels.icon)).toEqual(['egg', 'egg-fried']);
  });

  it('still finds an icon by its lucide name', () => {
    expect(filterIcons('beer', labels.icon)).toEqual(['beer']);
    expect(filterIcons('zzz', labels.icon)).toEqual([]);
  });

  it('shows the translated name of the chosen icon, else the placeholder', () => {
    const chosen = renderToStaticMarkup(
      <IconPicker value="beer" onValueChange={() => {}} labels={labels} />,
    );
    expect(chosen).toContain('Bière');
    const empty = renderToStaticMarkup(<IconPicker onValueChange={() => {}} labels={labels} />);
    expect(empty).toContain('Choisir une icône');
  });
});
