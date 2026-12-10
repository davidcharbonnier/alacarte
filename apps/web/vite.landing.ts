import path from 'node:path';
import { createServer, type Plugin } from 'vite';
import { fetchMobileRelease } from './src/landing/release';

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/**
 * Pre-renders the signed-out `/` into `index.html` at build time: `<!--landing-->` gets the markup of
 * `src/landing/landing.tsx` (rendered by `src/landing/prerender.tsx` through a throwaway Vite SSR
 * server), and the title, description and Open Graph tags are added. The latest `mobile-v*` APK is looked up on
 * GitHub once and shared by that render and the client bundle (`__MOBILE_RELEASE__`).
 */
export function landing(root: string): Plugin {
  let apk: Awaited<ReturnType<typeof fetchMobileRelease>> = null;
  return {
    name: 'landing',
    async config(_, { command }) {
      if (command === 'build') apk = await fetchMobileRelease();
      return { define: { __MOBILE_RELEASE__: JSON.stringify(apk) } };
    },
    transformIndexHtml: {
      order: 'pre',
      async handler(html, ctx) {
        if (ctx.server) return html; // dev server: the app renders the landing itself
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
          const page = render(apk) as { html: string; title: string; description: string };
          const meta = (attrs: Record<string, string>) => ({
            tag: 'meta',
            attrs,
            injectTo: 'head' as const,
          });
          return {
            html: html
              .replace('<!--landing-->', () => page.html)
              .replace(/<title>.*?<\/title>/, () => `<title>${escapeHtml(page.title)}</title>`),
            tags: [
              meta({ name: 'description', content: page.description }),
              meta({ property: 'og:type', content: 'website' }),
              meta({ property: 'og:site_name', content: 'À la carte' }),
              meta({ property: 'og:title', content: page.title }),
              meta({ property: 'og:description', content: page.description }),
              meta({ property: 'og:locale', content: 'en_US' }),
              meta({ name: 'twitter:card', content: 'summary' }),
            ],
          };
        } finally {
          await ssr.close();
        }
      },
    },
  };
}
