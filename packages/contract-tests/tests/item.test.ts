import { describe, expect, test } from 'vitest';
import { createAdmin, createUser, uid } from '../src/auth';
import {
  createItem,
  createSchema,
  type Item,
  type ItemList,
  insertRating,
  text,
  type ValidationFailure,
} from '../src/fixtures';
import { call, expectError } from '../src/http';

const unknownType = () => `nope-${uid()}`;
const unknownId = 2_000_000_000;

describe('item', () => {
  test('POST /api/items/:type creates an item from flat fields', async () => {
    const admin = await createAdmin();
    const user = await createUser();
    const type = await createSchema(admin);
    const res = await call<Item>('POST', `/api/items/${type}`, {
      token: user.token,
      json: { name: 'Brie', brand: 'Bel', score: 7.5, kind: 'soft', organic: true, notes: 'n' },
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      name: 'Brie',
      brand: 'Bel',
      score: 7.5,
      kind: 'soft',
      organic: true,
      notes: 'n',
      schema_type: type,
      image_url: null,
      user_id: user.id,
      field_values: {
        name: 'Brie',
        brand: 'Bel',
        score: 7.5,
        kind: 'soft',
        organic: true,
        notes: 'n',
      },
    });
    expect(res.body.id).toBeGreaterThan(0);
    expect(Number.isNaN(Date.parse(res.body.created_at))).toBe(false);
    expect(Number.isNaN(Date.parse(res.body.updated_at))).toBe(false);
  });

  test('POST /api/items/:type accepts values nested under field_values', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin);
    const res = await call<Item>('POST', `/api/items/${type}`, {
      token: admin.token,
      json: { name: 'Comte', field_values: { name: 'Comte', brand: 'Jura' } },
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      name: 'Comte',
      brand: 'Jura',
      field_values: { name: 'Comte', brand: 'Jura' },
    });
  });

  test('POST /api/items/:type reports every validation failure', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin);
    const res = await call<ValidationFailure & { errors: { details?: unknown }[] }>(
      'POST',
      `/api/items/${type}`,
      {
        token: admin.token,
        json: { name: 'B', score: 11, kind: 'blue', organic: 'x', zzz: 1 },
      },
    );
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('validation_failed');
    expect(res.body.errors).toEqual([
      {
        field: 'name',
        label: 'Name',
        code: 'min_length',
        message: 'Name must be at least 2 characters',
        details: { min: 2, actual: 1 },
      },
      {
        field: 'score',
        label: 'Score',
        code: 'max_value',
        message: 'Score must be at most 10',
        details: { max: 10, actual: 11 },
      },
      {
        field: 'kind',
        label: 'Kind',
        code: 'invalid_option',
        message: 'Kind must be one of: Soft, Hard',
        details: { allowed: ['soft', 'hard'], actual: 'blue' },
      },
      {
        field: 'organic',
        label: 'Organic',
        code: 'type_mismatch',
        message: 'Organic must be a boolean',
        details: { expected: 'boolean', actual: 'string' },
      },
      {
        field: 'zzz',
        code: 'unknown_field',
        message: `Field 'zzz' is not defined in schema '${type}'`,
      },
    ]);
  });

  test('POST /api/items/:type requires required fields and numeric numbers', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin);
    const required = await call<ValidationFailure>('POST', `/api/items/${type}`, {
      token: admin.token,
      json: {},
    });
    expect(required).toMatchObject({
      status: 400,
      body: {
        error: 'validation_failed',
        errors: [{ field: 'name', label: 'Name', code: 'required', message: 'Name is required' }],
      },
    });
    const number = await call<ValidationFailure>('POST', `/api/items/${type}`, {
      token: admin.token,
      json: { name: 'Brie', score: 'abc' },
    });
    expect(number.body.errors).toEqual([
      expect.objectContaining({
        field: 'score',
        code: 'type_mismatch',
        message: 'Score must be a number',
      }),
    ]);
  });

  test('POST /api/items/:type rejects a duplicate on the unique fields', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin);
    await createItem(admin, type, { name: 'Brie' });
    expectError(
      await call('POST', `/api/items/${type}`, { token: admin.token, json: { name: 'Brie' } }),
      400,
      'duplicate item',
    );
  });

  test('POST /api/items/:type handles unknown schemas, inactive schemas and bad bodies', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin);
    expectError(
      await call('POST', `/api/items/${unknownType()}`, {
        token: admin.token,
        json: { name: 'x' },
      }),
      404,
      'Schema not found',
    );
    const malformed = await call('POST', `/api/items/${type}`, {
      token: admin.token,
      headers: { 'Content-Type': 'application/json' },
    });
    expect(malformed.status).toBe(400);
    await call('PUT', `/admin/schemas/${type}`, { token: admin.token, json: { is_active: false } });
    expectError(
      await call('POST', `/api/items/${type}`, { token: admin.token, json: { name: 'Brie' } }),
      404,
      'Schema not found',
    );
  });

  test('GET /api/items/:type/:id returns the item', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin);
    const item = await createItem(admin, type, { name: 'Brie', score: 3 });
    const res = await call<Item>('GET', `/api/items/${type}/${item.id}`, { token: admin.token });
    expect(res).toMatchObject({
      status: 200,
      body: { id: item.id, name: 'Brie', score: 3, schema_type: type, user_id: admin.id },
    });
    expect(Object.keys(res.body).sort()).toEqual(
      [
        'created_at',
        'field_values',
        'id',
        'image_url',
        'name',
        'schema_type',
        'score',
        'updated_at',
        'user_id',
      ].sort(),
    );
  });

  test('GET /api/items/:type/:id returns 404 or 400 for bad references', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin);
    const other = await createSchema(admin);
    const item = await createItem(admin, type, { name: 'Brie' });
    expectError(
      await call('GET', `/api/items/${type}/${unknownId}`, { token: admin.token }),
      404,
      'item not found',
    );
    expectError(
      await call('GET', `/api/items/${other}/${item.id}`, { token: admin.token }),
      404,
      'item not found',
    );
    expectError(
      await call('GET', `/api/items/${type}/abc`, { token: admin.token }),
      400,
      'Invalid item ID',
    );
    expectError(
      await call('GET', `/api/items/${unknownType()}/${item.id}`, { token: admin.token }),
      404,
      /^schema '.+' not found$/,
    );
  });

  test('items routes require authentication', async () => {
    for (const [method, path] of [
      ['GET', '/api/items/x'],
      ['GET', '/api/items/x/1'],
      ['POST', '/api/items/x'],
      ['PUT', '/api/items/x/1'],
      ['DELETE', '/api/items/x/1'],
      ['POST', '/api/items/x/1/image'],
      ['DELETE', '/api/items/x/1/image'],
      ['GET', '/api/stats/type/x'],
    ]) {
      expectError(await call(method, path), 401, 'Authentication required');
    }
  });

  test('GET /api/items/:type paginates with defaults and clamps', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin);
    for (const name of ['Brie', 'Comte', 'Edam']) await createItem(admin, type, { name });
    const list = (q: string) =>
      call<ItemList>('GET', `/api/items/${type}${q}`, { token: admin.token });
    const names = (r: { body: ItemList }) => r.body.items.map((i) => i.name);

    const all = await list('');
    expect(all.status).toBe(200);
    expect(Object.keys(all.body).sort()).toEqual([
      'items',
      'page',
      'per_page',
      'total',
      'total_pages',
    ]);
    expect(all.body).toMatchObject({ total: 3, page: 1, per_page: 20, total_pages: 1 });
    expect(names(all)).toEqual(['Brie', 'Comte', 'Edam']);

    const first = await list('?per_page=2&page=1');
    expect(names(first)).toEqual(['Brie', 'Comte']);
    expect(first.body).toMatchObject({ total: 3, page: 1, per_page: 2, total_pages: 2 });
    expect(names(await list('?per_page=2&page=2'))).toEqual(['Edam']);
    expect((await list('?per_page=0&page=0')).body).toMatchObject({ page: 1, per_page: 20 });
    expect((await list('?per_page=500')).body.per_page).toBe(100);
    expect((await list('?page=abc')).body.page).toBe(1);
  });

  test('GET /api/items/:type returns an empty page when nothing matches', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin);
    const res = await call<ItemList>('GET', `/api/items/${type}`, { token: admin.token });
    expect(res.body).toMatchObject({ items: [], total: 0, page: 1, per_page: 20, total_pages: 0 });
  });

  test('GET /api/items/:type sorts by name, created_at and field keys', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin);
    await createItem(admin, type, { name: 'Brie', score: 7.5 });
    await createItem(admin, type, { name: 'Comte' });
    await createItem(admin, type, { name: 'Edam', score: 3 });
    const names = async (sort: string) =>
      (
        await call<ItemList>('GET', `/api/items/${type}?sort=${sort}`, { token: admin.token })
      ).body.items.map((i) => i.name);

    expect(await names('name')).toEqual(['Brie', 'Comte', 'Edam']);
    expect(await names('-name')).toEqual(['Edam', 'Comte', 'Brie']);
    expect(await names('-created_at')).toEqual(['Edam', 'Comte', 'Brie']);
    expect(await names('score')).toEqual(['Edam', 'Brie', 'Comte']);
    expect(await names('-score')).toEqual(['Comte', 'Brie', 'Edam']);
    expect(await names('bogus')).toEqual(['Brie', 'Comte', 'Edam']);
  });

  test('GET /api/items/:type sorts a number field by value', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin);
    await createItem(admin, type, { name: 'Ten', score: 10 });
    await createItem(admin, type, { name: 'Nine', score: 9 });
    await createItem(admin, type, { name: 'Two', score: 2 });
    const names = async (sort: string) =>
      (
        await call<ItemList>('GET', `/api/items/${type}?sort=${sort}`, { token: admin.token })
      ).body.items.map((i) => i.name);
    expect(await names('score')).toEqual(['Two', 'Nine', 'Ten']);
    expect(await names('-score')).toEqual(['Ten', 'Nine', 'Two']);
  });

  test('GET /api/items/:type searches field values case-insensitively', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin, {}, [
      { key: 'name', label: text('Name'), field_type: 'text', required: true },
      { key: 'brand', label: text('Brand'), field_type: 'text' },
    ]);
    await createItem(admin, type, { name: 'Brie', brand: 'Bel' });
    await createItem(admin, type, { name: 'Comte', brand: 'Jura' });
    const names = async (q: string) =>
      (
        await call<ItemList>('GET', `/api/items/${type}?search=${q}`, { token: admin.token })
      ).body.items.map((i) => i.name);
    expect(await names('BRIE')).toEqual(['Brie']);
    expect(await names('jura')).toEqual(['Comte']);
    expect(await names('zzz')).toEqual([]);
  });

  test('GET /api/items/:type search reads text field values, not key names or other types', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin);
    await createItem(admin, type, { name: 'Brie', brand: 'Bel', score: 4.5, organic: true });
    const names = async (q: string) =>
      (
        await call<ItemList>('GET', `/api/items/${type}?search=${q}`, { token: admin.token })
      ).body.items.map((i) => i.name);
    expect(await names('bel')).toEqual(['Brie']);
    for (const q of ['brand', 'score', 'organic', 'name', '4.5', 'true']) {
      expect(await names(q), q).toEqual([]);
    }
  });

  test('GET /api/items/:type filters by field and ignores unknown filters', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin);
    await createItem(admin, type, { name: 'Brie', kind: 'soft' });
    await createItem(admin, type, { name: 'Comte', brand: 'Jura', kind: 'hard' });
    const names = async (q: string) =>
      (
        await call<ItemList>('GET', `/api/items/${type}?${q}`, { token: admin.token })
      ).body.items.map((i) => i.name);
    expect(await names('filter[kind]=soft')).toEqual(['Brie']);
    expect(await names('filter[brand]=Jura')).toEqual(['Comte']);
    expect(await names('filter[kind]=soft&filter[brand]=Jura')).toEqual([]);
    expect(await names('filter[bogus]=1')).toEqual(['Brie', 'Comte']);
    expect(await names('filter[has_image]=true')).toEqual([]);
    expect(await names('filter[has_image]=false')).toEqual(['Brie', 'Comte']);
  });

  test('GET /api/items/:type reads a filter value as the field type', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin);
    await createItem(admin, type, { name: 'Brie', score: 4, organic: true });
    await createItem(admin, type, { name: 'Comte', score: 4.5, organic: false });
    const names = async (q: string) =>
      (
        await call<ItemList>('GET', `/api/items/${type}?${q}`, { token: admin.token })
      ).body.items.map((i) => i.name);
    expect(await names('filter[score]=4')).toEqual(['Brie']);
    expect(await names('filter[score]=4.0')).toEqual(['Brie']);
    expect(await names('filter[score]=4.5')).toEqual(['Comte']);
    expect(await names('filter[score]=abc')).toEqual([]);
    // a number sent as a string is stored as a number
    const edam = await createItem(admin, type, { name: 'Edam', score: '7', organic: '1' });
    expect(edam.field_values).toMatchObject({ score: 7, organic: true });
    expect(await names('filter[score]=7')).toEqual(['Edam']);
    expect(await names('filter[organic]=true')).toEqual(['Brie', 'Edam']);
    expect(await names('filter[organic]=false')).toEqual(['Comte']);
  });

  test('POST /api/items/:type stores 4.0 and 1e5 as numbers, so filters and the unique check match 4 and 100000', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin, { unique_fields: ['score'] }, [
      { key: 'name', label: text('Name'), field_type: 'text', required: true },
      { key: 'score', label: text('Score'), field_type: 'number' },
    ]);
    const post = (body: string) =>
      call<Item>('POST', `/api/items/${type}`, {
        token: admin.token,
        raw: body,
        headers: { 'Content-Type': 'application/json' },
      });
    expect((await post('{"name":"Four","score":4.0}')).status).toBe(200);
    expect((await post('{"name":"Big","score":1e5}')).status).toBe(200);
    const names = async (q: string) =>
      (
        await call<ItemList>('GET', `/api/items/${type}?${q}`, { token: admin.token })
      ).body.items.map((i) => i.name);
    expect(await names('filter[score]=4')).toEqual(['Four']);
    expect(await names('filter[score]=100000')).toEqual(['Big']);
    for (const body of [
      '{"name":"X","score":4}',
      '{"name":"X","score":100000}',
      '{"name":"X","score":1e5}',
    ]) {
      expectError(await post(body), 400, 'duplicate item');
    }
  });

  test('GET /api/items/:type?rated=true lists items the caller rated or was shared', async () => {
    const admin = await createAdmin();
    const me = await createUser();
    const author = await createUser();
    const type = await createSchema(admin);
    const mine = await createItem(admin, type, { name: 'Mine' });
    const shared = await createItem(admin, type, { name: 'Shared' });
    await createItem(admin, type, { name: 'Unrated' });
    const private_ = await createItem(admin, type, { name: 'Private' });
    await insertRating(me, mine.id);
    await insertRating(author, shared.id, [me]);
    await insertRating(author, private_.id);

    const res = await call<ItemList>('GET', `/api/items/${type}?rated=true`, { token: me.token });
    expect(res.body.items.map((i) => i.name)).toEqual(['Mine', 'Shared']);
    expect(
      (await call<ItemList>('GET', `/api/items/${type}`, { token: me.token })).body.total,
    ).toBe(4);
  });

  test('GET /api/items/:type returns 404 for an unknown schema', async () => {
    const admin = await createAdmin();
    expectError(
      await call('GET', `/api/items/${unknownType()}`, { token: admin.token }),
      404,
      'Schema not found',
    );
  });

  test('GET /api/stats/type/:type counts items and the caller ratings', async () => {
    const admin = await createAdmin();
    const user = await createUser();
    const type = await createSchema(admin);
    const a = await createItem(admin, type, { name: 'Brie' });
    await createItem(admin, type, { name: 'Comte' });
    await insertRating(user, a.id);
    expect(await call('GET', `/api/stats/type/${type}`, { token: user.token })).toMatchObject({
      status: 200,
      body: { total_items: 2, user_rated_count: 1 },
    });
    expectError(
      await call('GET', `/api/stats/type/${unknownType()}`, { token: user.token }),
      404,
      'Schema not found',
    );
  });

  test('PUT /api/items/:type/:id updates provided fields and keeps the others', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin);
    const item = await createItem(admin, type, {
      name: 'Brie',
      brand: 'Bel',
      score: 7.5,
      kind: 'soft',
    });
    const res = await call<Item>('PUT', `/api/items/${type}/${item.id}`, {
      token: admin.token,
      json: { brand: 'Bel2', score: 9 },
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: item.id,
      name: 'Brie',
      brand: 'Bel2',
      score: 9,
      kind: 'soft',
      field_values: { name: 'Brie', brand: 'Bel2', score: 9, kind: 'soft' },
    });
    expect(Date.parse(res.body.updated_at)).toBeGreaterThanOrEqual(Date.parse(item.updated_at));
  });

  test('PUT /api/items/:type/:id clears a field set to null', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin);
    const item = await createItem(admin, type, { name: 'Brie', brand: 'Bel' });
    const res = await call<Item>('PUT', `/api/items/${type}/${item.id}`, {
      token: admin.token,
      json: { brand: null },
    });
    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty('brand');
    expect(res.body.field_values).toEqual({ name: 'Brie' });
  });

  test('PUT /api/items/:type/:id validates the fields', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin);
    const item = await createItem(admin, type, { name: 'Brie' });
    const bad = await call<ValidationFailure>('PUT', `/api/items/${type}/${item.id}`, {
      token: admin.token,
      json: { score: 99, zzz: 1 },
    });
    expect(bad.status).toBe(400);
    expect(bad.body.errors.map((e) => [e.field, e.code])).toEqual(
      expect.arrayContaining([
        ['score', 'max_value'],
        ['zzz', 'unknown_field'],
      ]),
    );
    const empty = await call<ValidationFailure>('PUT', `/api/items/${type}/${item.id}`, {
      token: admin.token,
      json: { name: '' },
    });
    expect(empty).toMatchObject({
      status: 400,
      body: {
        error: 'validation_failed',
        errors: [{ field: 'name', code: 'required', message: 'Name is required' }],
      },
    });
  });

  test('PUT /api/items/:type/:id rejects a name that duplicates another item', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin);
    const item = await createItem(admin, type, { name: 'Brie' });
    await createItem(admin, type, { name: 'Comte' });
    expectError(
      await call('PUT', `/api/items/${type}/${item.id}`, {
        token: admin.token,
        json: { name: 'Comte' },
      }),
      400,
      'duplicate item',
    );
  });

  test('PUT /api/items/:type/:id checks a partial update with the stored unique fields', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin, { unique_fields: ['name', 'brand'] });
    await createItem(admin, type, { name: 'Brie', brand: 'Bel' });
    const item = await createItem(admin, type, { name: 'Comte', brand: 'Bel' });
    const other = await createItem(admin, type, { name: 'Brie', brand: 'Jura' });
    const put = (id: number, json: Record<string, unknown>) =>
      call<Item>('PUT', `/api/items/${type}/${id}`, { token: admin.token, json });
    expectError(await put(item.id, { name: 'Brie' }), 400, 'duplicate item');
    expectError(await put(other.id, { brand: 'Bel' }), 400, 'duplicate item');
    const read = await call<Item>('GET', `/api/items/${type}/${item.id}`, { token: admin.token });
    expect(read.body).toMatchObject({ name: 'Comte', brand: 'Bel' });
    // the item is not a duplicate of itself
    expect((await put(item.id, { name: 'Comte' })).status).toBe(200);
    expect((await put(item.id, { brand: 'Bel' })).status).toBe(200);
    // without all the unique fields there is nothing to compare, as on create
    expect((await put(item.id, { brand: null })).status).toBe(200);
    expect((await put(item.id, { name: 'Brie' })).status).toBe(200);
  });

  test('PUT /api/items/:type/:id is limited to the owner', async () => {
    const admin = await createAdmin();
    const other = await createUser();
    const type = await createSchema(admin);
    const item = await createItem(admin, type, { name: 'Brie' });
    expectError(
      await call('PUT', `/api/items/${type}/${item.id}`, {
        token: other.token,
        json: { brand: 'x' },
      }),
      403,
      'You can only update your own items',
    );
  });

  test('PUT /api/items/:type/:id handles bad references', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin);
    const put = (path: string) =>
      call('PUT', `/api/items/${path}`, { token: admin.token, json: { brand: 'x' } });
    expectError(await put(`${type}/abc`), 400, 'Invalid item ID');
    expectError(await put(`${type}/${unknownId}`), 400, 'item not found');
    const unknown = unknownType();
    expect(await put(`${unknown}/1`)).toMatchObject({
      status: 400,
      body: {
        error: 'validation_failed',
        errors: [{ code: 'unknown_schema', message: `Schema '${unknown}' not found` }],
      },
    });
  });

  test('DELETE /api/items/:type/:id deletes an own item', async () => {
    const admin = await createAdmin();
    const user = await createUser();
    const type = await createSchema(admin);
    const item = await createItem(user, type, { name: 'Brie' });
    expect(
      await call('DELETE', `/api/items/${type}/${item.id}`, { token: user.token }),
    ).toMatchObject({
      status: 200,
      body: { message: 'Item deleted successfully' },
    });
    expectError(
      await call('GET', `/api/items/${type}/${item.id}`, { token: user.token }),
      404,
      'item not found',
    );
  });

  test('DELETE /api/items/:type/:id lets an admin delete any item and blocks others', async () => {
    const admin = await createAdmin();
    const owner = await createUser();
    const other = await createUser();
    const type = await createSchema(admin);
    const a = await createItem(owner, type, { name: 'Brie' });
    const b = await createItem(owner, type, { name: 'Comte' });
    expectError(
      await call('DELETE', `/api/items/${type}/${a.id}`, { token: other.token }),
      403,
      'You can only delete your own items',
    );
    expect(
      (await call('DELETE', `/api/items/${type}/${b.id}`, { token: admin.token })).status,
    ).toBe(200);
  });

  test('DELETE /api/items/:type/:id handles bad references', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin);
    const del = (path: string) => call('DELETE', `/api/items/${path}`, { token: admin.token });
    expectError(await del(`${type}/abc`), 400, 'Invalid item ID');
    expectError(await del(`${type}/${unknownId}`), 400, 'item not found');
    expect((await del(`${unknownType()}/1`)).status).toBe(400);
  });
});
