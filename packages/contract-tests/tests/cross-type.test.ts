import { describe, expect, test } from 'vitest';
import { createAdmin, createUser, type TestUser } from '../src/auth';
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
});
