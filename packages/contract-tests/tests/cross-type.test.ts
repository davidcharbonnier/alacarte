import { describe, expect, test } from 'vitest';
import { createAdmin, createUser, type TestUser, uid } from '../src/auth';
import { db } from '../src/db';
import {
  createItem,
  createRating,
  createSchema,
  type Item,
  insertRating,
  text,
} from '../src/fixtures';
import { call, expectError } from '../src/http';

type Entry = {
  type: {
    name: string;
    display_name: { fr: string; en: string };
    plural_name: { fr: string; en: string };
    icon: string;
    color: string;
  };
  item: Item;
  rating?: { id: number; grade: number; note: string; created_at: string; updated_at: string };
};

type Page = {
  items: Entry[];
  total: number;
  page: number;
  per_page: number;
  total_pages: number;
};

const myItems = async (user: TestUser, query = '') => {
  const res = await call<Page>('GET', `/api/me/items${query}`, { token: user.token });
  expect(res.status).toBe(200);
  return res.body;
};

const search = async (user: TestUser, q: string, query = '') => {
  const res = await call<Page>('GET', `/api/search?q=${encodeURIComponent(q)}${query}`, {
    token: user.token,
  });
  expect(res.status).toBe(200);
  return res.body;
};

const ids = (page: Page) => page.items.map((e) => e.item.id);

const deactivate = async (admin: TestUser, type: string) => {
  const res = await call('PUT', `/admin/schemas/${type}`, {
    token: admin.token,
    json: { is_active: false },
  });
  expect(res.status).toBe(200);
};

/** An admin, two types with their own icon and colour, and an item of each owned by the admin. */
async function twoTypes() {
  const admin = await createAdmin();
  const wine = await createSchema(admin, { icon: 'wine', color: 'butter' });
  const beer = await createSchema(admin, {
    icon: 'beer',
    color: 'malt',
    display_name: text('Beer'),
    plural_name: text('Beers'),
  });
  const a = await createItem(admin, wine, { name: 'Alpha', brand: 'Bel', score: 7 });
  const b = await createItem(admin, beer, { name: 'Beta' });
  return { admin, wine, beer, a, b };
}

describe('cross-type', () => {
  test('GET /api/me/items lists the rated items of every type, latest rating change first', async () => {
    const { wine, beer, a, b } = await twoTypes();
    const user = await createUser();
    const first = await createRating(user, a.id, 3.5, 'first');
    await createRating(user, b.id, 5, 'second');

    const page = await myItems(user);
    expect(page).toMatchObject({ total: 2, page: 1, per_page: 20, total_pages: 1 });
    expect(ids(page)).toEqual([b.id, a.id]);
    expect(page.items[0].type).toEqual({
      name: beer,
      display_name: text('Beer'),
      plural_name: text('Beers'),
      icon: 'beer',
      color: 'malt',
    });
    expect(page.items[1].type).toMatchObject({ name: wine, icon: 'wine', color: 'butter' });
    expect(page.items[1].item).toEqual(a);
    expect(page.items[1].rating).toMatchObject({ id: first.ID, grade: 3.5, note: 'first' });
    expect(Number.isNaN(Date.parse(page.items[1].rating?.updated_at ?? ''))).toBe(false);

    const edit = await call('PUT', `/api/rating/${first.ID}`, {
      token: user.token,
      json: { grade: 4, item_id: a.id },
    });
    expect(edit.status).toBe(200);
    expect(ids(await myItems(user))).toEqual([a.id, b.id]);
  });

  test('GET /api/me/items paginates', async () => {
    const { a, b } = await twoTypes();
    const user = await createUser();
    await createRating(user, a.id);
    await createRating(user, b.id);

    const second = await myItems(user, '?per_page=1&page=2');
    expect(second).toMatchObject({ total: 2, page: 2, per_page: 1, total_pages: 2 });
    expect(ids(second)).toEqual([a.id]);
    expect(await myItems(user, '?page=3&per_page=1')).toMatchObject({ items: [], total: 2 });
    expect(await myItems(user, '?page=0&per_page=1000')).toMatchObject({ page: 1, per_page: 100 });
  });

  test("GET /api/me/items never lists other users' ratings, shared or not", async () => {
    const { admin, a, b } = await twoTypes();
    const user = await createUser();
    await insertRating(admin, a.id);
    await insertRating(admin, b.id, [user]);
    expect(await myItems(user)).toMatchObject({ items: [], total: 0, total_pages: 0 });

    const own = await createRating(user, b.id, 2, 'mine');
    const page = await myItems(user);
    expect(page.total).toBe(1);
    expect(page.items[0].rating).toMatchObject({ id: own.ID, note: 'mine' });
  });

  test('GET /api/me/items leaves out deleted ratings, deleted items and inactive types', async () => {
    const { admin, beer, a, b } = await twoTypes();
    const user = await createUser();
    const c = await createItem(admin, beer, { name: 'Gamma' });
    const rating = await createRating(user, a.id);
    await createRating(user, b.id);
    await createRating(user, c.id);

    await call('DELETE', `/api/rating/${rating.ID}`, { token: user.token });
    await db().query('UPDATE items SET deleted_at = now() WHERE id = $1', [c.id]);
    expect(ids(await myItems(user))).toEqual([b.id]);

    await deactivate(admin, beer);
    expect(await myItems(user)).toMatchObject({ items: [], total: 0 });
  });

  test('GET /api/me/items needs a signed-in user with a completed profile', async () => {
    expectError(await call('GET', '/api/me/items'), 401, 'Authentication required');
    const partial = await createUser({ profileCompleted: false });
    const res = await call('GET', '/api/me/items', { token: partial.token });
    expect(res.status).toBe(403);
  });

  test('GET /api/search matches names and text values of every type', async () => {
    const { admin, wine, beer } = await twoTypes();
    const user = await createUser();
    // unique per run: the database is shared
    const term = `zq${uid()}`;
    const byName = await createItem(admin, wine, { name: `A ${term}` });
    const byText = await createItem(admin, beer, { name: 'Bb', brand: `the ${term} house` });
    const byTextarea = await createItem(admin, wine, { name: 'Cc', notes: `${term}!` });

    const page = await search(user, term.toUpperCase());
    expect(page).toMatchObject({ total: 3, page: 1, per_page: 20, total_pages: 1 });
    // by item name
    expect(ids(page)).toEqual([byName.id, byText.id, byTextarea.id]);
    expect(page.items[1]).toEqual({
      type: {
        name: beer,
        display_name: text('Beer'),
        plural_name: text('Beers'),
        icon: 'beer',
        color: 'malt',
      },
      item: byText,
    });
  });

  test('GET /api/search reads no key, number, option slug or type text', async () => {
    const admin = await createAdmin();
    const term = `zq${uid()}`;
    const type = await createSchema(admin, { display_name: text(term) }, [
      { key: 'name', label: text(term), field_type: 'text', required: true },
      { key: `k_${term}`, label: text('Key'), field_type: 'number' },
      {
        key: 'kind',
        label: text('Kind'),
        field_type: 'select',
        options: [{ value: term, label: text(term) }],
      },
    ]);
    await createItem(admin, type, { name: 'Plain', [`k_${term}`]: 1, kind: term });
    expect(await search(admin, term)).toMatchObject({ items: [], total: 0 });

    const number = await createSchema(admin);
    // unique per run, so no other item can match it
    const score = 1 + Math.floor(Math.random() * 1e9) / 1e9;
    await createItem(admin, number, { name: `n${uid()}`, score, organic: true });
    expect(await search(admin, String(score))).toMatchObject({ items: [], total: 0 });

    // other items may hold "true" as text, so read every page
    for (let n = 1, pages = 1; n <= pages; n++) {
      const hit = await search(admin, 'true', `&per_page=100&page=${n}`);
      expect(hit.items.filter((e) => e.type.name === number)).toEqual([]);
      pages = hit.total_pages;
    }
  });

  test('GET /api/search takes %, _ and accents literally', async () => {
    const { admin, wine } = await twoTypes();
    const term = `zq${uid()}`;
    const item = await createItem(admin, wine, { name: 'Éé', brand: `${term} 100% crème_x` });

    expect(ids(await search(admin, `${term} 100%`))).toEqual([item.id]);
    expect(ids(await search(admin, `${term} 100% CRÈME_`))).toEqual([item.id]);
    expect((await search(admin, `${term} 1_0%`)).total).toBe(0);
    expect((await search(admin, `${term}%crème`)).total).toBe(0);
    expect((await search(admin, `${term} 100% creme`)).total).toBe(0);
    // surrounding blanks are not part of the term
    expect(ids(await search(admin, `  ${term} 100%  `))).toEqual([item.id]);
  });

  test('GET /api/search leaves out deleted items and inactive types', async () => {
    const { admin, wine, beer } = await twoTypes();
    const user = await createUser();
    const term = `zq${uid()}`;
    const kept = await createItem(admin, wine, { name: `${term} kept` });
    const deleted = await createItem(admin, wine, { name: `${term} deleted` });
    await createItem(admin, beer, { name: `${term} hidden` });

    const res = await call('DELETE', `/api/items/${wine}/${deleted.id}`, { token: admin.token });
    expect(res.status).toBe(200);
    await deactivate(admin, beer);
    const page = await search(user, term);
    expect(ids(page)).toEqual([kept.id]);
    expect(page.total).toBe(1);
  });

  test('GET /api/search paginates', async () => {
    const { admin, wine, beer } = await twoTypes();
    const term = `zq${uid()}`;
    const first = await createItem(admin, beer, { name: `${term} 1` });
    const second = await createItem(admin, wine, { name: `${term} 2` });

    expect(ids(await search(admin, term, '&per_page=1'))).toEqual([first.id]);
    const page = await search(admin, term, '&per_page=1&page=2');
    expect(page).toMatchObject({ total: 2, page: 2, per_page: 1, total_pages: 2 });
    expect(ids(page)).toEqual([second.id]);
  });

  test('GET /api/search needs a term', async () => {
    const user = await createUser();
    for (const path of [
      '/api/search',
      '/api/search?q=',
      '/api/search?q=%20%20',
      '/api/search?q=%00',
    ]) {
      expectError(
        await call('GET', path, { token: user.token }),
        400,
        'Query parameter q is required',
      );
    }
  });

  test('GET /api/search needs a signed-in user with a completed profile', async () => {
    expectError(await call('GET', '/api/search?q=a'), 401, 'Authentication required');
    const partial = await createUser({ profileCompleted: false });
    const res = await call('GET', '/api/search?q=a', { token: partial.token });
    expect(res.status).toBe(403);
  });
});
