import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? '';

describe('index.html pre-paint script', () => {
  function run(pathname: string, { language = '', browser = 'en-US', token = '' } = {}) {
    const classes: string[] = [];
    const replace = vi.fn();
    const setItem = vi.fn();
    let click = (_event: unknown) => {};
    runInNewContext(script, {
      localStorage: {
        getItem: (key: string) => (key === 'language' && language) || null,
        setItem,
      },
      sessionStorage: { getItem: () => token || null },
      navigator: { language: browser },
      matchMedia: () => ({ matches: false }),
      location: { pathname, search: '?a=1', hash: '#app', replace },
      document: {
        documentElement: { classList: { add: (c: string) => classes.push(c) } },
        addEventListener: (_type: string, listener: typeof click) => {
          click = listener;
        },
      },
    });
    return { hidden: classes.includes('spa'), to: replace.mock.calls[0]?.[0], setItem, click };
  }

  const visit = (...args: Parameters<typeof run>) => {
    const { hidden, to } = run(...args);
    return { hidden, to };
  };

  it('keeps the pre-render on / and /fr', () => {
    expect(visit('/')).toEqual({ hidden: false, to: undefined });
    expect(visit('/fr')).toEqual({ hidden: false, to: undefined });
    expect(visit('/fr/', { browser: 'fr-CA' })).toEqual({ hidden: false, to: undefined });
  });

  it('sends a signed-out visit to the page of its language', () => {
    expect(visit('/', { browser: 'fr-FR' })).toEqual({ hidden: true, to: '/fr?a=1#app' });
    expect(visit('/', { language: 'fr' })).toEqual({ hidden: true, to: '/fr?a=1#app' });
    expect(visit('/', { language: 'en', browser: 'fr-FR' })).toEqual({
      hidden: false,
      to: undefined,
    });
    expect(visit('/fr', { language: 'en' })).toEqual({ hidden: true, to: '/?a=1#app' });
  });

  it('hides it, without redirecting, when signed in or on another route', () => {
    expect(visit('/', { token: 'jwt', browser: 'fr-FR' })).toEqual({ hidden: true, to: undefined });
    expect(visit('/fr', { token: 'jwt' })).toEqual({ hidden: true, to: undefined });
    expect(visit('/auth', { browser: 'fr-FR' })).toEqual({ hidden: true, to: undefined });
  });

  it('saves the language of a clicked landing link', () => {
    const { click, setItem } = run('/fr');
    click({ target: { closest: () => null } });
    expect(setItem).not.toHaveBeenCalled();
    click({ target: { closest: () => ({ getAttribute: () => 'en' }) } });
    expect(setItem).toHaveBeenCalledWith('language', 'en');
  });
});
