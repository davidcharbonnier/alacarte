import path from 'node:path';
import type { Language } from '@alacarte/i18n';
import { createServer, type Plugin } from 'vite';
import { fetchMobileRelease } from './src/landing/release';
import { headersFile } from './vite.headers';

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

type Page = { html: string; title: string; description: string };

const PAGES: { file: string; language: Language; locale: string }[] = [
  { file: 'index.html', language: 'en', locale: 'en_US' },
  { file: 'fr.html', language: 'fr', locale: 'fr_FR' },
];

/** The built index.html with the pre-rendered markup, language, title, description and Open Graph tags. */
export function localize(template: string, page: Page, language: Language, locale: string): string {
  const meta = [
    ['name', 'description', page.description],
    ['property', 'og:type', 'website'],
    ['property', 'og:site_name', 'À la carte'],
    ['property', 'og:title', page.title],
    ['property', 'og:description', page.description],
    ['property', 'og:locale', locale],
    ['name', 'twitter:card', 'summary'],
  ].map(([key, name, content = '']) => `<meta ${key}="${name}" content="${escapeHtml(content)}">`);
  const edits: [string | RegExp, string][] = [
    ['<html lang="en">', `<html lang="${language}">`],
    [/<title>.*?<\/title>/, `<title>${escapeHtml(page.title)}</title>`],
    ['</head>', `${meta.join('\n')}\n</head>`],
    ['<!--landing-->', page.html],
  ];
  return edits.reduce((html, [marker, value]) => {
    // a missed marker would silently ship the wrong language or an empty page
    if (html.search(marker) < 0) throw new Error(`landing: ${marker} not found in index.html`);
    return html.replace(marker, () => value);
  }, template);
}

/**
 * Pre-renders the signed-out landing at build time (`src/landing/landing.tsx`, rendered by
 * `src/landing/prerender.tsx` through a throwaway Vite SSR server): `index.html` (English) and
 * `fr.html` (French, served at `/fr`), and writes the host's `_headers`. The latest `mobile-v*` APK
 * is looked up on GitHub once and shared by those renders and the client bundle
 * (`__MOBILE_RELEASE__`). The dev server pre-renders nothing: the app renders the landing itself.
 */
export function landing(root: string): Plugin {
  let apk: Awaited<ReturnType<typeof fetchMobileRelease>> = null;
  let apiUrl: string | undefined;
  return {
    name: 'landing',
    enforce: 'post', // generateBundle must see the finished index.html
    async config(_, { command }) {
      if (command === 'build') apk = await fetchMobileRelease(process.env.GITHUB_TOKEN);
      return { define: { __MOBILE_RELEASE__: JSON.stringify(apk) } };
    },
    configResolved(config) {
      apiUrl = config.env.VITE_API_URL;
    },
    async generateBundle(_, bundle) {
      const index = bundle['index.html'];
      if (index?.type !== 'asset') this.error('landing: index.html is not in the bundle');
      const template = String(index.source);
      const ssr = await createServer({
        root,
        configFile: false,
        appType: 'custom',
        logLevel: 'warn',
        server: { middlewareMode: true, hmr: false, watch: null },
        optimizeDeps: { noDiscovery: true },
        resolve: { alias: { '@': path.resolve(root, 'src') } },
      });
      try {
        const { render } = await ssr.ssrLoadModule('/src/landing/prerender.tsx');
        for (const { file, language, locale } of PAGES) {
          const html = localize(template, render(apk, language) as Page, language, locale);
          if (file === 'index.html') index.source = html;
          else this.emitFile({ type: 'asset', fileName: file, source: html });
        }
      } finally {
        await ssr.close();
      }
      this.emitFile({ type: 'asset', fileName: '_headers', source: headersFile(template, apiUrl) });
    },
  };
}
