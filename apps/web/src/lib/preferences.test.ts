import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  followSystemTheme,
  isDark,
  readLanguage,
  readTheme,
  resolveLanguage,
  saveLanguage,
  setTheme,
} from './preferences';

const store = new Map<string, string>();
const classes = new Set<string>();
let systemDark = false;
let onSystemChange = () => {};

beforeEach(() => {
  store.clear();
  classes.clear();
  systemDark = false;
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
  });
  vi.stubGlobal('document', {
    documentElement: {
      classList: { toggle: (c: string, on: boolean) => (on ? classes.add(c) : classes.delete(c)) },
    },
  });
  vi.stubGlobal('matchMedia', () => ({
    get matches() {
      return systemDark;
    },
    addEventListener: (_: string, cb: () => void) => {
      onSystemChange = cb;
    },
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe('theme preference (SET-02)', () => {
  it('defaults to system and restores what was saved', () => {
    expect(readTheme()).toBe('system');
    setTheme('dark');
    expect(readTheme()).toBe('dark');
  });

  it('ignores a corrupt value', () => {
    store.set('theme', 'purple');
    expect(readTheme()).toBe('system');
  });

  it('isDark: light and dark are fixed, system follows the OS', () => {
    expect(isDark('dark', false)).toBe(true);
    expect(isDark('light', true)).toBe(false);
    expect(isDark('system', true)).toBe(true);
    expect(isDark('system', false)).toBe(false);
  });

  it('applies .dark on <html> and persists', () => {
    setTheme('dark');
    expect(classes.has('dark')).toBe(true);
    expect(store.get('theme')).toBe('dark');
    setTheme('light');
    expect(classes.has('dark')).toBe(false);
  });

  it('system follows the OS live, a fixed choice does not', () => {
    followSystemTheme();
    setTheme('system');
    systemDark = true;
    onSystemChange();
    expect(classes.has('dark')).toBe(true);
    setTheme('light');
    onSystemChange();
    expect(classes.has('dark')).toBe(false);
  });

  it('still applies when storage is unavailable', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    expect(readTheme()).toBe('system');
    setTheme('dark');
    expect(classes.has('dark')).toBe(true);
  });
});

describe('language preference (I18N-03/04)', () => {
  it('defaults to auto and restores what was saved', () => {
    expect(readLanguage()).toBe('auto');
    saveLanguage('fr');
    expect(readLanguage()).toBe('fr');
  });

  it('ignores a corrupt value', () => {
    store.set('language', 'de');
    expect(readLanguage()).toBe('auto');
  });

  it('saved choice wins over the browser', () => {
    expect(resolveLanguage('fr', 'en')).toBe('fr');
    expect(resolveLanguage('en', 'fr')).toBe('en');
  });

  it('auto follows a supported browser language, else English', () => {
    expect(resolveLanguage('auto', 'fr')).toBe('fr');
    expect(resolveLanguage('auto', 'de')).toBe('en');
    expect(resolveLanguage('auto', undefined)).toBe('en');
  });
});
