import { createI18n } from '@alacarte/i18n';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { Landing, SignInLink } from './landing';
import { render } from './prerender';
import { RELEASES_URL } from './release';

const apk = { version: '3.1.0', url: 'https://github.com/x/releases/download/mobile-v3.1.0/a.apk' };
const view = (lng: 'en' | 'fr', release: typeof apk | null) =>
  renderToString(
    <I18nextProvider i18n={createI18n(lng)}>
      <Landing signIn={<SignInLink />} apk={release} />
    </I18nextProvider>,
  );

describe('landing', () => {
  it('has one h1, the sign-in link and the APK link with its version', () => {
    const html = view('en', apk);
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('href="/auth"');
    expect(html).toContain(`href="${apk.url}"`);
    expect(html).toContain('Version 3.1.0');
  });

  it('falls back to the releases page without an APK', () => {
    const html = view('en', null);
    expect(html).toContain(`href="${RELEASES_URL.replace(/&/g, '&amp;')}"`);
    expect(html).not.toContain('Version ');
  });

  it('renders French', () => {
    expect(view('fr', null)).toContain('Votre carnet de dégustation');
  });

  it.each([
    ['en', 'tasting notebook'],
    ['fr', 'carnet de dégustation'],
  ] as const)('pre-renders %s with its title and description', (language, words) => {
    const page = render(null, language);
    expect(page.html).toContain('<h1');
    expect(page.title).toContain(words);
    expect(page.description.length).toBeGreaterThan(50);
    expect(page.description.length).toBeLessThan(165);
  });
});
