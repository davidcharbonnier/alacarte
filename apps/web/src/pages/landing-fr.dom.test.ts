// @vitest-environment jsdom
import '../test/dom';
import { afterAll, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  window.history.replaceState(null, '', '/fr');
  vi.stubGlobal('scrollTo', () => {});
});

const { i18n } = await import('../lib/i18n');
const { router } = await import('../router');

describe('/fr', () => {
  afterAll(() => vi.unstubAllGlobals());

  it('is French while open only, and saves nothing', async () => {
    await router.load();
    expect(i18n.language).toBe('fr');
    await router.navigate({ to: '/auth' });
    expect(i18n.language).toBe('en');
    expect(localStorage.getItem('language')).toBeNull();
  });

  it('keeps the URL and anchor when English was saved elsewhere', async () => {
    localStorage.setItem('language', 'en');
    await router.navigate({ to: '/fr', hash: 'app' });
    expect(router.state.location.href).toBe('/fr#app');
  });
});
