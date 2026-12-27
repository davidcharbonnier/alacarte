import { describe, expect, it, vi } from 'vitest';
import type { SchemaField } from './index';
import {
  applyShare,
  displayValue,
  filterChips,
  filterOptions,
  initials,
  itemDisplay,
  localized,
  mergeShareableUsers,
  otherViewerCount,
  privacySummary,
  pruneCategories,
  ratingBadges,
  shareDiff,
  sharedRatings,
  sharedRecipients,
  shareToast,
  suggestedDisplayName,
  withViewers,
} from './index';

const field = (
  over: Partial<SchemaField> & Pick<SchemaField, 'key' | 'field_type'>,
): SchemaField => ({
  label: { fr: `${over.key}-fr`, en: over.key },
  required: false,
  order: 0,
  options: [],
  validation: [],
  display: {},
  ...over,
});
const opt = (label: string) => ({
  value: label.toLowerCase(),
  label: { fr: `${label}-fr`, en: label },
});

describe('PROF-03 suggestedDisplayName', () => {
  it.each([
    ['Jane Doe', 'Jane D.'],
    ['Jean-Luc de la Fontaine', 'Jean-Luc F.'],
    ['  jane   éva  ', 'jane É.'],
    ['Madonna', 'Madonna'],
    ['', ''],
    ['   ', ''],
  ])('%j -> %j', (full, out) => expect(suggestedDisplayName(full)).toBe(out));
});

describe('BAR-01 initials', () => {
  const u = (display_name: string, full_name: string) => ({ display_name, full_name });
  it.each([
    [u('Jane D.', 'X Y'), 'JD'],
    [u('', 'jean luc martin'), 'JM'],
    [u('  ', 'Bob Ross'), 'BR'],
    [u('moi', ''), 'M'],
    [u('', ''), ''],
    [u('😀 smile', ''), '😀S'],
  ])('%j -> %j', (user, out) => expect(initials(user)).toBe(out));
});

describe('FIL-04 filter options and chips', () => {
  it('sorts options ignoring case and diacritics, keeps ties stable', () => {
    const labels = filterOptions(
      {
        options: ['zèbre', 'Éclair', 'eclair', 'apple', 'Zoo'].map(opt),
      },
      'en',
    ).map((o) => o.label);
    expect(labels).toEqual(['apple', 'Éclair', 'eclair', 'zèbre', 'Zoo']);
  });

  it('folds ligatures NFD leaves whole', () => {
    const labels = filterOptions(
      {
        options: ['Zurich', 'Cuvée', 'Cœur', 'Øresund', 'Strasse', 'Straße'].map(opt),
      },
      'en',
    ).map((o) => o.label);
    expect(labels).toEqual(['Cœur', 'Cuvée', 'Øresund', 'Strasse', 'Straße', 'Zurich']);
  });

  it('builds a chip per select/enum field with options, texts in the language', () => {
    const fields = [
      field({ key: 'text', field_type: 'text', order: 1 }),
      field({ key: 'empty', field_type: 'select', order: 2 }),
      field({
        key: 'region',
        field_type: 'select',
        order: 4,
        label: { fr: 'Région', en: 'Region' },
        options: [opt('b'), opt('A')],
      }),
      field({ key: 'color', field_type: 'enum', order: 3, options: [opt('x')] }),
    ];
    expect(filterChips(fields, 'en').map((c) => [c.key, c.label])).toEqual([
      ['color', 'color'],
      ['region', 'Region'],
    ]);
    expect(filterChips(fields, 'fr')[1].label).toBe('Région');
    expect(filterChips(fields, 'en')[1].options.map((o) => o.label)).toEqual(['A', 'b']);
    expect(filterChips(fields, 'fr')[1].options.map((o) => o.label)).toEqual(['A-fr', 'b-fr']);
  });
});

describe('pruneCategories (#313)', () => {
  const fields = [
    field({ key: 'type', field_type: 'select', options: [opt('soft'), opt('hard')] }),
    field({ key: 'name', field_type: 'text' }),
  ];
  it('returns the same object when every chosen option still exists', () => {
    const categories = { type: 'soft' };
    expect(pruneCategories(categories, fields)).toBe(categories);
  });
  it('drops a renamed option, a removed field and a field that is no longer a choice', () => {
    expect(pruneCategories({ type: 'Soft', origin: 'fr', name: 'x' }, fields)).toEqual({});
  });
});

describe('LIST-09/10 ratingBadges', () => {
  const me = 1;
  const ratings = [
    { item_id: 5, user_id: me, grade: 4, viewers: [] },
    { item_id: 5, user_id: 2, grade: 3, viewers: [{ ID: me }] },
    { item_id: 5, user_id: 3, grade: 2, viewers: [{ id: me }] },
    { item_id: 5, user_id: 4, grade: 1, viewers: [{ ID: 9 }] },
    { item_id: 5, user_id: 6, grade: 1 },
    { item_id: 7, user_id: 2, grade: 5, viewers: [{ ID: me }] },
  ];

  it('combines personal, recommendation and community', () => {
    expect(ratingBadges(ratings, 5, me, { total_ratings: 3, average_rating: 3.456 })).toEqual({
      personal: { grade: 4 },
      recommendation: { count: 2 },
      community: { average: 3.456, count: 3, text: '3.5 (3)' },
    });
  });

  it('omits personal and recommendation when absent; community is grey 0 without stats', () => {
    const empty = { community: { average: 0, count: 0, text: '0' } };
    expect(ratingBadges(ratings, 99, me)).toEqual(empty);
    expect(ratingBadges([], 5, me, null)).toEqual(empty);
    expect(ratingBadges([], 5, me, { total_ratings: 0, average_rating: 4 })).toEqual(empty);
    expect(ratingBadges(ratings, 7, 2)).toEqual({
      personal: { grade: 5 },
      ...empty,
    });
  });
});

describe('SHARE-03 mergeShareableUsers', () => {
  const u = (display_name: string, full_name = '') => ({ display_name, full_name });
  it('merges both lists and sorts by display name (full name fallback), ignoring case', () => {
    const out = mergeShareableUsers({
      previous_connections: [u('bob'), u('', 'carl')],
      discoverable: [u('Alice'), u('Dave')],
    });
    expect(out.map((x) => x.display_name || x.full_name)).toEqual(['Alice', 'bob', 'carl', 'Dave']);
  });

  it('does not mutate its input', () => {
    const s = { previous_connections: [u('b')], discoverable: [u('a')] };
    mergeShareableUsers(s);
    expect(s.previous_connections).toEqual([u('b')]);
  });
});

describe('SHARE-08 shareDiff', () => {
  it('splits added and removed ids', () => {
    expect(shareDiff([1, 2, 3], [2, 3, 4, 5])).toEqual({ share: [4, 5], hide: [1] });
  });
  it('is empty when nothing changed, ignoring order and duplicates', () => {
    expect(shareDiff([1, 2], [2, 1, 1])).toEqual({ share: [], hide: [] });
    expect(shareDiff([], [])).toEqual({ share: [], hide: [] });
  });
});

describe('PRIV-02 privacySummary', () => {
  const me = 1;
  it('counts recipients by id, not display name, over own shared ratings', () => {
    const ratings = [
      {
        user_id: me,
        viewers: [{ ID: 2, display_name: 'Sam' }, { id: 3, display_name: 'Sam' }, { ID: me }],
      },
      { user_id: me, viewers: [{ ID: 2 }] },
      { user_id: me, viewers: [{ ID: me }] },
      { user_id: me, viewers: [{}] },
      { user_id: me },
      { user_id: 9, viewers: [{ ID: 4 }] },
    ];
    expect(privacySummary(ratings, me)).toEqual({ sharedRatings: 2, recipients: 2 });
  });
  it('is zero without ratings', () => {
    expect(privacySummary([], me)).toEqual({ sharedRatings: 0, recipients: 0 });
  });
});

describe('D-25 typed checkbox value', () => {
  const organic = field({ key: 'organic', field_type: 'checkbox' });
  it('keeps booleans, never the strings true/false', () => {
    expect(displayValue(organic, true, 'en')).toBe(true);
    expect(displayValue(organic, false, 'en')).toBe(false);
    expect(displayValue(organic, null, 'en')).toBe('');
    expect(displayValue(field({ key: 'n', field_type: 'number' }), 3, 'en')).toBe('3');
  });
  it('itemDisplay keeps unchecked rows and boolean subtitle', () => {
    const schema = {
      fields: [
        organic,
        field({ key: 'x', field_type: 'checkbox', order: 1, display: { secondary: true } }),
      ],
    };
    expect(itemDisplay(schema, { organic: false, x: true }, 'en')).toEqual({
      subtitle: true,
      rows: [
        { key: 'organic', label: 'organic', value: false },
        { key: 'x', label: 'x', value: true },
      ],
    });
  });
});

describe('PRIV-06/07 sharedRatings, sharedRecipients', () => {
  const me = 1;
  const ratings = [
    { user_id: me, item: { name: 'Zeta' }, viewers: [{ ID: 2, display_name: 'bob', avatar: 'a' }] },
    {
      user_id: me,
      item: { name: 'Émeu' },
      viewers: [{ ID: 2, display_name: 'bob' }, { ID: 3, display_name: 'Ana' }, { ID: me }],
    },
    { user_id: me, item: { name: 'Private' }, viewers: [{ ID: me }] },
    { user_id: 9, item: { name: 'Not mine' }, viewers: [{ ID: me }, { ID: 4 }] },
  ];
  it('lists own shared ratings by item name', () => {
    expect(sharedRatings(ratings, me).map((r) => r.item.name)).toEqual(['Émeu', 'Zeta']);
  });
  it('counts ratings per recipient by id, sorted by name, author and others excluded', () => {
    expect(sharedRecipients(ratings, me)).toEqual([
      { id: 3, name: 'Ana', avatar: '', count: 1 },
      { id: 2, name: 'bob', avatar: 'a', count: 2 },
    ]);
  });
});

describe('SHARE-08, D-23 applyShare', () => {
  it('shares first, then hides', async () => {
    const order: string[] = [];
    await applyShare(
      { share: [1], hide: [2] },
      async () => void order.push('share'),
      async () => void order.push('hide'),
    );
    expect(order).toEqual(['share', 'hide']);
  });
  it('skips an empty side', async () => {
    const share = vi.fn();
    const hide = vi.fn();
    await applyShare({ share: [], hide: [2] }, share, hide);
    expect(share).not.toHaveBeenCalled();
    expect(hide).toHaveBeenCalledWith([2]);
  });
  it('aborts on a failed share: hide never runs, the error is thrown', async () => {
    const hide = vi.fn();
    await expect(
      applyShare({ share: [1], hide: [2] }, () => Promise.reject(new Error('x')), hide),
    ).rejects.toThrow('x');
    expect(hide).not.toHaveBeenCalled();
  });
  it('throws a failed hide after a successful share', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    await expect(
      applyShare({ share: [1], hide: [2] }, share, () => Promise.reject(new Error('h'))),
    ).rejects.toThrow('h');
    expect(share).toHaveBeenCalledWith([1]);
  });
});

describe('SHARE-09 shareToast', () => {
  it('picks the message by what changed', () => {
    expect(shareToast({ share: [1], hide: [] })).toEqual({ key: 'shareRatingSuccess' });
    expect(shareToast({ share: [], hide: [1, 2] })).toEqual({
      key: 'ratingUnsharedFromUsers',
      count: 2,
    });
    expect(shareToast({ share: [1], hide: [2] })).toEqual({ key: 'sharingPreferencesUpdated' });
  });
});

describe('#133/#148 withViewers', () => {
  const u = (ID: number, display_name: string) => ({ ID, display_name, full_name: '' });
  it('adds current viewers missing from the shareable users, sorted, never the author', () => {
    const out = withViewers([u(3, 'amy'), u(2, 'Bob')], [u(1, 'Me'), u(2, 'Bob'), u(4, 'Cat')], 1);
    expect(out.map((x) => x.ID)).toEqual([3, 2, 4]);
  });
  it('is the shareable users when every viewer is in it', () => {
    expect(withViewers([u(2, 'Bob')], [u(2, 'Bob')], 1).map((x) => x.ID)).toEqual([2]);
  });
});

describe('PRIV-08 otherViewerCount', () => {
  it('counts viewers except the author and those without an id', () => {
    expect(otherViewerCount({ viewers: [{ ID: 1 }, { ID: 2 }, { id: 3 }, {}] }, 1)).toBe(2);
    expect(otherViewerCount({}, 1)).toBe(0);
  });
});

describe('localized', () => {
  const t = { fr: 'Fromage', en: 'Cheese' };
  it('picks the language, falls back to English', () => {
    expect(localized(t, 'fr')).toBe('Fromage');
    expect(localized(t, 'de')).toBe('Cheese');
    expect(localized(t, 'constructor')).toBe('Cheese');
  });
  it('shows the option label of a stored slug in the language', () => {
    const f = field({ key: 'kind', field_type: 'select', options: [opt('Soft')] });
    expect(displayValue(f, 'soft', 'fr')).toBe('Soft-fr');
    expect(displayValue(f, 'gone', 'fr')).toBe('gone');
  });
});
