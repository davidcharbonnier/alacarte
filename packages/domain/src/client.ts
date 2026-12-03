import type { components } from '@alacarte/api-client';
import type { SchemaField } from './engine';

type Schemas = components['schemas'];

/** A user reference as the API returns it: the Go API sends `ID` or `id` (RATE-14). */
type UserRef = { ID?: number; id?: number };
type Names = Pick<Schemas['User'], 'display_name' | 'full_name'>;
/** The slice of a rating the helpers read; `Schemas['Rating']` fits. */
type RatingLike = Pick<Schemas['Rating'], 'item_id' | 'user_id' | 'grade'> & {
  viewers?: UserRef[];
};

const idOf = (u: UserRef) => u.ID ?? u.id;
const words = (s: string) => s.split(/\s+/).filter(Boolean);
const initial = (w: string) => (Array.from(w)[0] ?? '').toUpperCase();
const ligatures: Record<string, string> = { œ: 'oe', æ: 'ae', ø: 'o', ł: 'l', ß: 'ss' };
/** Lowercase and strip diacritics (no `Intl`, which this package bans). NFD does not split `œæøłß`, so they are mapped. */
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[œæøłß]/g, (c) => ligatures[c]);
const byKey =
  <T>(key: (t: T) => string) =>
  (a: T, b: T) => {
    const [x, y] = [key(a), key(b)];
    return x < y ? -1 : x > y ? 1 : 0;
  };

/** PROF-03: `First L.` from two or more words of the Google full name, else the single word. */
export function suggestedDisplayName(fullName: string): string {
  const w = words(fullName);
  return w.length > 1 ? `${w[0]} ${initial(w[w.length - 1])}.` : (w[0] ?? '');
}

/** BAR-01: first letters of the first and last word of the display name (full name when blank). */
export function initials({ display_name, full_name }: Names): string {
  const w = words(display_name.trim() || full_name);
  return w.length > 1 ? initial(w[0]) + initial(w[w.length - 1]) : initial(w[0] ?? '');
}

/** FIL-04: options sorted by label, ignoring case and diacritics. */
export function filterOptions(field: Pick<SchemaField, 'options'>) {
  return [...field.options].sort(byKey((o) => fold(o.label)));
}

/**
 * FIL-04, I18N-06 (D-11): `@alacarte/i18n` key of the ten known category fields (DSN-04); any other
 * field shows its schema label. The app translates the keys and passes the result to `filterChips`.
 */
export const CATEGORY_LABEL_KEYS: Record<string, string> = {
  type: 'type',
  origin: 'origin',
  producer: 'producer',
  profile: 'profileLabel',
  color: 'colorLabel',
  country: 'country',
  region: 'region',
  roaster: 'roasterLabel',
  processing_method: 'processingMethodLabel',
  roast_level: 'roastLevelLabel',
};

/**
 * FIL-04: one chip per `select`/`enum` field with options. Label: `labels[key]` (the app's category
 * map, DSN-04), then the schema label, then the key (D-11).
 */
export function filterChips(fields: SchemaField[], labels: Record<string, string> = {}) {
  return fields
    .filter((f) => (f.field_type === 'select' || f.field_type === 'enum') && f.options.length > 0)
    .sort((a, b) => a.order - b.order)
    .map((f) => ({
      key: f.key,
      label: (Object.hasOwn(labels, f.key) && labels[f.key]) || f.label || f.key,
      options: filterOptions(f),
    }));
}

export type RatingBadges = {
  /** LIST-10: the user's own grade (apps format it with `formatGrade`). */
  personal?: { grade: number };
  /** LIST-10: ratings by others that are visible to the user. */
  recommendation?: { count: number };
  /** LIST-09: `count` 0 means nobody rated (`text` `'0'`, grey badge); else `text` is `avg (count)`. */
  community: { average: number; count: number; text: string };
};

/** LIST-09/10: badges of one item. `ratings` are the user's visible ratings, `stats` the community aggregate. */
export function ratingBadges(
  ratings: RatingLike[],
  itemId: number,
  userId: number,
  stats?: Partial<Pick<Schemas['CommunityStats'], 'average_rating' | 'total_ratings'>> | null,
): RatingBadges {
  const ofItem = ratings.filter((r) => r.item_id === itemId);
  const mine = ofItem.find((r) => r.user_id === userId);
  const others = ofItem.filter(
    (r) => r.user_id !== userId && r.viewers?.some((v) => idOf(v) === userId),
  );
  const count = stats?.total_ratings ?? 0;
  const average = count > 0 ? (stats?.average_rating ?? 0) : 0;
  return {
    ...(mine && { personal: { grade: mine.grade } }),
    ...(others.length > 0 && { recommendation: { count: others.length } }),
    community: { average, count, text: count > 0 ? `${average.toFixed(1)} (${count})` : '0' },
  };
}

/** SHARE-03: previous connections first, then discoverable users, sorted by display name (full name fallback) ignoring case. */
export function mergeShareableUsers<U extends Names>(s: {
  previous_connections: U[];
  discoverable: U[];
}): U[] {
  return [...s.previous_connections, ...s.discoverable].sort(
    byKey((u) => (u.display_name || u.full_name).toLowerCase()),
  );
}

/** SHARE-08: ids to share (selected, not shared before) and to hide (shared before, no longer selected). */
export function shareDiff(original: number[], selected: number[]) {
  const [before, after] = [new Set(original), new Set(selected)];
  return {
    share: [...after].filter((id) => !before.has(id)),
    hide: [...before].filter((id) => !after.has(id)),
  };
}

export type ShareDiff = ReturnType<typeof shareDiff>;

/**
 * #133/#148: a current viewer who is not in the shareable list (not discoverable, never shared
 * with the user) is added, so the share dialog can still show and remove them. The author is never added.
 */
export function withViewers<U extends Names & { ID: number }>(
  users: U[],
  viewers: U[],
  myId: number,
): U[] {
  const known = new Set(users.map((u) => u.ID));
  const missing = viewers.filter((v) => v.ID !== myId && !known.has(v.ID));
  return mergeShareableUsers({ previous_connections: missing, discoverable: users });
}

/**
 * SHARE-08, D-23: share first, then hide; the first failure aborts the rest (nothing runs after a
 * rejected call) and is thrown to the caller.
 */
export async function applyShare(
  diff: ShareDiff,
  share: (ids: number[]) => Promise<unknown>,
  hide: (ids: number[]) => Promise<unknown>,
) {
  if (diff.share.length > 0) await share(diff.share);
  if (diff.hide.length > 0) await hide(diff.hide);
}

/** SHARE-09: the success toast key and its count for what the diff did; the app localizes it. */
export function shareToast(diff: ShareDiff) {
  if (diff.share.length > 0 && diff.hide.length > 0) return { key: 'sharingPreferencesUpdated' };
  if (diff.hide.length > 0) return { key: 'ratingUnsharedFromUsers', count: diff.hide.length };
  return { key: 'shareRatingSuccess' };
}

type Viewer = UserRef & { display_name?: string; full_name?: string; avatar?: string };
const othersOf = <V extends UserRef>(r: { viewers?: V[] }, userId: number) =>
  (r.viewers ?? []).filter((v) => idOf(v) != null && idOf(v) !== userId);

/** PRIV-08: how many viewers other than the author a rating has; a viewer without an id is skipped. */
export const otherViewerCount = (r: { viewers?: UserRef[] }, userId: number) =>
  othersOf(r, userId).length;

/** PRIV-07: the user's own ratings with a viewer other than the author, sorted by item name (case and diacritics ignored). */
export function sharedRatings<
  R extends Pick<RatingLike, 'user_id' | 'viewers'> & { item?: { name: string } },
>(ratings: R[], userId: number): R[] {
  return ratings
    .filter((r) => r.user_id === userId && othersOf(r, userId).length > 0)
    .sort(byKey((r) => fold(r.item?.name ?? '')));
}

/**
 * PRIV-06: the distinct recipients (by user id) of the user's own shared ratings, with how many
 * ratings each sees, sorted by name. Read from the ratings' viewers, not from the shareable list,
 * so a recipient who is not discoverable is still here.
 */
export function sharedRecipients(
  ratings: (Pick<RatingLike, 'user_id'> & { viewers?: Viewer[] })[],
  userId: number,
) {
  const out = new Map<number, { id: number; name: string; avatar: string; count: number }>();
  for (const r of sharedRatings(ratings, userId)) {
    for (const v of othersOf(r, userId)) {
      const id = idOf(v) as number;
      const row = out.get(id) ?? { id, name: '', avatar: '', count: 0 };
      // Later ratings fill what an earlier copy of the user lacked.
      row.name ||= v.display_name || v.full_name || '';
      row.avatar ||= v.avatar ?? '';
      row.count++;
      out.set(id, row);
    }
  }
  return [...out.values()].sort(byKey((u) => fold(u.name)));
}

/** PRIV-02: own ratings with a viewer other than the author, and the distinct recipients (by user id). */
export function privacySummary(ratings: Pick<RatingLike, 'user_id' | 'viewers'>[], userId: number) {
  return {
    sharedRatings: sharedRatings(ratings, userId).length,
    recipients: sharedRecipients(ratings, userId).length,
  };
}

// D-20: the five known types use the i18n names everywhere; any other schema shows its `display_name`.
const TYPE_NAME_KEY: Record<string, string> = {
  cheese: 'cheese',
  gin: 'gin',
  wine: 'wine',
  coffee: 'coffee',
  'chili-sauce': 'chiliSauce',
};

/** I18N-05: localized name of an item type (`t` is the app's translate function). */
export function typeName(name: string, displayName: string, t: (key: string) => string) {
  const key = Object.hasOwn(TYPE_NAME_KEY, name) ? TYPE_NAME_KEY[name] : undefined;
  return key ? t(key) : displayName;
}
