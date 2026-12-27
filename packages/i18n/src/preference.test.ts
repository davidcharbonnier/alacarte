import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserResolved, readLanguage, saveLanguage } from './browser';
import { parseLanguage, resolveLanguage } from './index';

const store = new Map<string, string>();
const stubStorage = () =>
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
  });
afterEach(() => {
  store.clear();
  vi.unstubAllGlobals();
});

describe('language preference (I18N-03/04)', () => {
  it('parses a stored value, else auto', () => {
    expect(parseLanguage('fr')).toBe('fr');
    expect(parseLanguage('auto')).toBe('auto');
    expect(parseLanguage('de')).toBe('auto');
    expect(parseLanguage(undefined)).toBe('auto');
  });

  it('saved choice wins over the device', () => {
    expect(resolveLanguage('fr', 'en')).toBe('fr');
    expect(resolveLanguage('en', 'fr')).toBe('en');
  });

  it('auto follows a supported device language, else English', () => {
    expect(resolveLanguage('auto', 'fr')).toBe('fr');
    expect(resolveLanguage('auto', 'de')).toBe('en');
    expect(resolveLanguage('auto', undefined)).toBe('en');
  });

  it('keeps the choice in localStorage', () => {
    stubStorage();
    expect(readLanguage()).toBe('auto');
    saveLanguage('fr');
    expect(store.get('language')).toBe('fr');
    expect(readLanguage()).toBe('fr');
  });

  it('works without storage', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    expect(readLanguage()).toBe('auto');
    expect(() => saveLanguage('fr')).not.toThrow();
  });

  it('auto follows the browser locale', () => {
    vi.stubGlobal('navigator', { language: 'fr-CA' });
    expect(browserResolved('auto')).toBe('fr');
    expect(browserResolved('en')).toBe('en');
  });
});
