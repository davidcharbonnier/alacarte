import { describe, expect, it } from 'vitest';
import { localize } from './vite.landing';

const template =
  '<html lang="en"><head><title>À la carte</title></head><body><!--landing--></body></html>';
const page = { html: '<h1>Bonjour $&</h1>', title: 'Carnet "à" <toi>', description: 'd' };

describe('localize', () => {
  it('sets the language, the escaped title and tags, and the markup', () => {
    const html = localize(template, page, 'fr', 'fr_FR');
    expect(html).toContain('<html lang="fr">');
    expect(html).toContain('<title>Carnet &quot;à&quot; &lt;toi></title>');
    expect(html).toContain('<meta property="og:locale" content="fr_FR">');
    expect(html).toContain('<body><h1>Bonjour $&</h1></body>');
  });

  it.each(['<html lang="en">', '<title>À la carte</title>', '</head>', '<!--landing-->'])(
    'fails the build without %s',
    (marker) => {
      expect(() => localize(template.replace(marker, ''), page, 'fr', 'fr_FR')).toThrow(
        'not found',
      );
    },
  );
});
