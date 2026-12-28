import icons from '@alacarte/tokens/icons.json';
import colors from '@alacarte/tokens/type-colors.json';
import { describe, expect, it } from 'vitest';
import { createI18n } from './index';
import en from './locales/en.json';
import fr from './locales/fr.json';

const placeholders = (msg: string) => [...msg.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();

describe('locales', () => {
  it('EN and FR have the same keys', () => {
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
  });

  it('EN and FR use the same placeholders per key', () => {
    for (const [key, msg] of Object.entries(en)) {
      expect(placeholders(fr[key as keyof typeof fr]), key).toEqual(placeholders(msg));
    }
  });

  // admin builds `admin.icon.<name>` at run time
  it('names every icon of the allowlist', () => {
    expect(icons.filter((name) => !(`admin.icon.${name}` in en))).toEqual([]);
  });

  // admin builds `admin.color.<name>` at run time
  it('names every type colour', () => {
    expect(Object.keys(colors).filter((name) => !(`admin.color.${name}` in en))).toEqual([]);
  });
});

describe('createI18n', () => {
  it('interpolates without escaping', () => {
    expect(createI18n('en').t('rateItemName', { itemName: 'Brie & Co' })).toBe('Rate Brie & Co');
  });

  it('resolves plurals per language', () => {
    expect(createI18n('en').t('ratingsCount', { count: 1 })).toBe('1 rating');
    expect(createI18n('en').t('ratingsCount', { count: 2 })).toBe('2 ratings');
    expect(createI18n('fr').t('ratingsCount', { count: 0 })).toBe('0 évaluation');
    expect(createI18n('fr').t('ratingsCount', { count: 2 })).toBe('2 évaluations');
    expect(createI18n('fr').t('ratingsCount', { count: 1_000_000 })).toBe('1000000 évaluations');
  });

  it('resolves validation length plurals', () => {
    expect(createI18n('en').t('validationMinLength', { count: 1 })).toBe(
      'Minimum length is 1 character',
    );
    expect(createI18n('fr').t('validationMaxLength', { count: 50 })).toBe(
      'La longueur maximale est de 50 caractères',
    );
  });

  it('falls back to EN for unsupported language', () => {
    expect(createI18n('de' as never).t('settings')).toBe('Settings');
  });
});
