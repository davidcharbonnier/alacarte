import { expect } from 'vitest';
import { createAdmin, createUser, uid } from '../src/auth';
import { createItem, createRating, createSchema, type ItemList } from '../src/fixtures';
import { call, expectError } from '../src/http';
import { suite } from '../src/suite';

const unknownType = () => `nope-${uid()}`;
const unknownId = 2_000_000_000;
const fields = [
  { key: 'name', label: 'Name', field_type: 'text', required: true },
  { key: 'brand', label: 'Brand', field_type: 'text' },
  { key: 'abv', label: 'ABV', field_type: 'number', validation: { min: 0, max: 100 } },
];
const ginSchema = (admin: Parameters<typeof createSchema>[0]) =>
  createSchema(admin, { unique_fields: ['name', 'brand'] }, fields);

suite('item-admin', (test) => {
  test('GET /admin/items/:type/:id/delete-impact counts ratings, sharings and users', async () => {
    const admin = await createAdmin();
    const a = await createUser();
    const b = await createUser();
    const viewer = await createUser();
    const type = await createSchema(admin);
    const item = await createItem(admin, type, { name: 'Brie' });
    const ra = await createRating(a, item.id);
    await createRating(b, item.id);
    await call('PUT', `/api/rating/${ra.ID}/share`, {
      token: a.token,
      json: { user_ids: [viewer.id, b.id] },
    });

    const res = await call<{
      can_delete: boolean;
      warnings: string[];
      impact: {
        ratings_count: number;
        users_affected: number;
        sharings_count: number;
        affected_users: { id: number; display_name: string; ratings_count: number }[];
      };
    }>('GET', `/admin/items/${type}/${item.id}/delete-impact`, { token: admin.token });
    expect(res.status).toBe(200);
    expect(res.body.can_delete).toBe(true);
    expect(res.body.warnings).toEqual([
      'This will permanently delete all ratings for this item',
      'Users who rated this item will lose their ratings',
    ]);
    expect(res.body.impact).toMatchObject({
      ratings_count: 2,
      users_affected: 2,
      sharings_count: 2,
    });
    expect([...res.body.impact.affected_users].sort((x, y) => x.id - y.id)).toEqual(
      [
        { id: a.id, display_name: a.displayName, ratings_count: 1 },
        { id: b.id, display_name: b.displayName, ratings_count: 1 },
      ].sort((x, y) => x.id - y.id),
    );
  });

  test('GET /admin/items/:type/:id/delete-impact is empty for an unrated item', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin);
    const item = await createItem(admin, type, { name: 'Brie' });
    const res = await call('GET', `/admin/items/${type}/${item.id}/delete-impact`, {
      token: admin.token,
    });
    expect(res).toMatchObject({
      status: 200,
      body: {
        can_delete: true,
        impact: { ratings_count: 0, users_affected: 0, sharings_count: 0, affected_users: [] },
      },
    });
  });

  test('GET /admin/items/:type/:id/delete-impact handles bad references', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin);
    const get = (path: string) =>
      call('GET', `/admin/items/${path}/delete-impact`, { token: admin.token });
    expectError(await get(`${type}/abc`), 400, 'Invalid item ID');
    expectError(await get(`${type}/${unknownId}`), 404, 'item not found');
  });

  test('POST /admin/items/:type/seed adds valid items, skips duplicates and reports errors', async () => {
    const admin = await createAdmin();
    const type = await ginSchema(admin);
    const items = [
      { name: 'Tanq', brand: 'A', abv: 40 },
      { name: 'Bomb', brand: 'B', abv: 47 },
      { name: 'Bad', brand: 'C', abv: 500 },
      { name: 'Tanq', brand: 'A', abv: 41 },
      { brand: 'noname' },
    ];
    const seed = () =>
      call<{ added: number; skipped: number; errors: string[] }>(
        'POST',
        `/admin/items/${type}/seed`,
        { token: admin.token, json: { data: { items } } },
      );

    const first = await seed();
    expect(first.status).toBe(200);
    expect(Object.keys(first.body).sort()).toEqual(['added', 'errors', 'skipped']);
    expect(first.body).toMatchObject({ added: 2, skipped: 1 });
    expect(first.body.errors).toHaveLength(2);
    const second = await seed();
    expect(second.body).toMatchObject({ added: 0, skipped: 3 });

    const list = await call<ItemList>('GET', `/api/items/${type}`, { token: admin.token });
    expect(list.body.items.map((i) => [i.name, i.brand, i.abv, i.user_id])).toEqual([
      ['Bomb', 'B', 47, admin.id],
      ['Tanq', 'A', 40, admin.id],
    ]);
  });

  test('POST /admin/items/:type/seed validates its input', async () => {
    const admin = await createAdmin();
    const type = await ginSchema(admin);
    const seed = (json?: unknown, path = type) =>
      call('POST', `/admin/items/${path}/seed`, { token: admin.token, json });

    expectError(await seed({}), 400, "either 'url' or 'data' must be provided");
    expectError(await seed({ data: { items: [] } }), 400, 'No items to seed');
    expectError(await seed({ data: { other: 1 } }), 400, 'No items to seed');
    expect((await seed({ data: [1] })).status).toBe(400);
    expect((await call('POST', `/admin/items/${type}/seed`, { token: admin.token })).status).toBe(
      400,
    );
    expectError(await seed({ data: { items: [] } }, unknownType()), 404, 'Schema not found');
  });

  test('POST /admin/items/:type/validate reports problems without writing', async () => {
    const admin = await createAdmin();
    const type = await ginSchema(admin);
    const validate = (items: unknown[]) =>
      call<{ valid: boolean; errors: string[]; item_count: number }>(
        'POST',
        `/admin/items/${type}/validate`,
        {
          token: admin.token,
          json: { data: { items } },
        },
      );

    expect(await validate([{ name: 'X', brand: 'Y' }])).toMatchObject({
      status: 200,
      body: { valid: true, errors: [], item_count: 1 },
    });
    expect(await validate([])).toMatchObject({
      status: 200,
      body: { valid: true, errors: [], item_count: 0 },
    });
    const bad = await validate([{ name: 'X', abv: 500, zzz: 1 }, { brand: 'q' }]);
    expect(bad.status).toBe(200);
    expect(bad.body).toEqual({
      valid: false,
      item_count: 2,
      errors: [
        'Item 1: ABV must be at most 100',
        `Item 1: Field 'zzz' is not defined in schema '${type}'`,
        "Item 1: missing unique field 'brand'",
        'Item 2: Name is required',
        "Item 2: missing unique field 'name'",
      ],
    });
    const list = await call<ItemList>('GET', `/api/items/${type}`, { token: admin.token });
    expect(list.body.total).toBe(0);
  });

  test('POST /admin/items/:type/validate validates its input', async () => {
    const admin = await createAdmin();
    const type = await ginSchema(admin);
    expectError(
      await call('POST', `/admin/items/${type}/validate`, { token: admin.token, json: {} }),
      400,
      "either 'url' or 'data' must be provided",
    );
    expectError(
      await call('POST', `/admin/items/${unknownType()}/validate`, {
        token: admin.token,
        json: { data: { items: [] } },
      }),
      404,
      'Schema not found',
    );
  });
});
