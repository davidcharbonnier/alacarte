import { readLanguage, readTheme, saveLanguage, saveTheme } from './preferences';
import { prefs } from './storage';

describe('theme preference (SET-02)', () => {
  it('defaults to system', () => {
    expect(readTheme()).toBe('system');
  });
  it('restores what was saved', () => {
    saveTheme('dark');
    expect(readTheme()).toBe('dark');
    saveTheme('light');
    expect(readTheme()).toBe('light');
  });
  it('ignores a corrupt value', () => {
    prefs.set('theme', 'purple');
    expect(readTheme()).toBe('system');
  });
});

describe('language preference (I18N-03)', () => {
  it('defaults to auto and restores what was saved', () => {
    expect(readLanguage()).toBe('auto');
    saveLanguage('fr');
    expect(readLanguage()).toBe('fr');
  });
  it('ignores a corrupt value', () => {
    prefs.set('language', 'de');
    expect(readLanguage()).toBe('auto');
  });
});
