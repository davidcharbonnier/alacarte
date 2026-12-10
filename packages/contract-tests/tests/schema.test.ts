import { describe, expect, test } from 'vitest';
import { createAdmin } from '../src/auth';
import { createItem, createSchema, type Item, insertItem, itemFields } from '../src/fixtures';
import { call, expectError } from '../src/http';

type SchemaField = {
  key: string;
  label: string;
  field_type: string;
  required: boolean;
  order: number;
  group?: string;
  options: { value: string; label: string }[];
  validation: unknown;
  display: unknown;
};
type SchemaDetail = {
  name: string;
  display_name: string;
  plural_name: string;
  icon: string;
  color: string;
  is_active: boolean;
  unique_fields: string[];
  version: number;
  version_hash: string;
  item_count: number;
  fields: SchemaField[];
  versions: { version: number; is_active: boolean; fields: unknown[]; schema_id: number }[];
};
type SchemaSummary = Omit<SchemaDetail, 'version' | 'version_hash' | 'versions' | 'item_count'> & {
  id: number;
  item_count?: number;
};

const detail = (name: string) => call<SchemaDetail>('GET', `/api/schemas/${name}`);
const unknownSchema = () => `nope-${Math.random().toString(36).slice(2, 10)}`;

describe('schema', () => {
  test('POST /admin/schemas validates the body', async () => {
    const admin = await createAdmin();
    const post = (json: object) =>
      call('POST', '/admin/schemas', {
        token: admin.token,
        json: { icon: 'wine', color: 'slate', ...json },
      });
    expectError(await post({ name: 'x' }), 400, 'name, display_name, and plural_name are required');
    const malformed = await call('POST', '/admin/schemas', {
      token: admin.token,
      headers: { 'Content-Type': 'application/json' },
    });
    expect(malformed.status).toBe(400);
    expectError(
      await post({
        name: unknownSchema(),
        display_name: 'X',
        plural_name: 'Xs',
        fields: [{ key: 'x', label: 'X', field_type: 'enum2' }],
      }),
      400,
      "Invalid field type 'enum2' for field 'x'",
    );
    expectError(
      await post({ name: unknownSchema(), display_name: 'X', plural_name: 'Xs', fields: [null] }),
      400,
      "Invalid field type '' for field ''",
    );
  });

  test('POST and PUT /admin/schemas reject icon and colour names outside the token lists', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const base = { display_name: 'X', plural_name: 'Xs' };
    const post = (json: object) =>
      call('POST', '/admin/schemas', {
        token: admin.token,
        json: { name: unknownSchema(), ...base, ...json },
      });
    const put = (json: object) =>
      call('PUT', `/admin/schemas/${name}`, { token: admin.token, json });
    expectError(
      await post({ icon: 'LocalPizza', color: 'slate' }),
      400,
      "Invalid icon 'LocalPizza'",
    );
    expectError(await post({ icon: 'wine', color: '#8C2443' }), 400, "Invalid color '#8C2443'");
    expectError(await post({ icon: 'wine' }), 400, "Invalid color ''");
    expectError(await put({ icon: 'cheese' }), 400, "Invalid icon 'cheese'");
    expectError(await put({ color: '#000000' }), 400, "Invalid color '#000000'");
    // An empty value on update means "unchanged".
    expect((await put({ icon: '', display_name: 'Fromage' })).status).toBe(200);
    expect((await detail(name)).body).toMatchObject({ icon: 'wine', color: 'butter' });
  });

  test('a schema ETag changes with its icon and colour', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const before = (await detail(name)).body.version_hash;
    await call('PUT', `/admin/schemas/${name}`, { token: admin.token, json: { color: 'plum' } });
    expect((await detail(name)).body.version_hash).not.toBe(before);
  });

  test('POST /admin/schemas creates a schema and rejects duplicates', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const dup = await call('POST', '/admin/schemas', {
      token: admin.token,
      json: { name, display_name: 'Again', plural_name: 'Agains', icon: 'wine', color: 'slate' },
    });
    expectError(dup, 400, 'Schema with this name already exists');
    expect(await detail(name)).toMatchObject({
      status: 200,
      body: { name, display_name: 'Cheese', plural_name: 'Cheeses', version: 1 },
    });
  });

  test('POST /admin/schemas answers 409 for the name of a deleted schema', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    await call('DELETE', `/admin/schemas/${name}`, { token: admin.token });
    const again = await call('POST', '/admin/schemas', {
      token: admin.token,
      json: { name, display_name: 'Again', plural_name: 'Agains', icon: 'wine', color: 'slate' },
    });
    expectError(again, 409, 'A schema with this name already exists');
  });

  test('POST /admin/schemas without fields stores a version with null fields', async () => {
    const admin = await createAdmin();
    const name = unknownSchema();
    const res = await call('POST', '/admin/schemas', {
      token: admin.token,
      json: { name, display_name: 'Bare', plural_name: 'Bares', icon: 'wine', color: 'slate' },
    });
    expect(res.status).toBe(200);
    const bare = await detail(name);
    expect(bare.body).toMatchObject({ fields: [], unique_fields: [], version: 1 });
    expect(bare.body.versions[0].fields).toBeNull();
    const version = await call<{ fields: unknown }>('GET', `/admin/schemas/${name}/versions/1`, {
      token: admin.token,
    });
    expect(version.body.fields).toBeNull();
  });

  test('GET /api/schemas lists schemas ordered by name', async () => {
    const admin = await createAdmin();
    const suffix = unknownSchema();
    const names = [`b-${suffix}`, `a-${suffix}`];
    for (const name of names) await createSchema(admin, { name });
    const res = await call<{ schemas: SchemaSummary[] }>('GET', '/api/schemas');
    const listed = res.body.schemas.map((s) => s.name).filter((n) => n.endsWith(suffix));
    expect(listed).toEqual([...names].sort());
  });

  test('GET /api/schemas/:type only answers 304 for the exact ETag', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const etag = (await detail(name)).headers.get('etag') as string;
    const quoted = await call('GET', `/api/schemas/${name}`, {
      headers: { 'If-None-Match': `"${etag}"` },
    });
    expect(quoted.status).toBe(200);
  });

  test('PUT /admin/schemas/:type treats a null body like an empty one', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const res = await call('PUT', `/admin/schemas/${name}`, {
      token: admin.token,
      headers: { 'Content-Type': 'application/json' },
      raw: 'null',
    });
    expect(res).toMatchObject({ status: 200, body: { message: 'No changes to save' } });
  });

  test('PUT /admin/schemas/:type with an empty fields array removes the fields only', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const res = await call<{ message: string; updated: boolean; schema: SchemaDetail }>(
      'PUT',
      `/admin/schemas/${name}`,
      { token: admin.token, json: { fields: [] } },
    );
    expect(res).toMatchObject({
      status: 200,
      body: { message: 'Schema updated successfully', updated: true },
    });
    expect(res.body.schema).toMatchObject({ fields: [], version: 1 });
    expect(res.body.schema.versions).toHaveLength(1);
    expect(res.body.schema.versions[0].fields).toHaveLength(itemFields.length);
  });

  test('PUT /admin/schemas/:type rewrites known fields, adds new ones and drops the rest', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const res = await call<{ schema: SchemaDetail }>('PUT', `/admin/schemas/${name}`, {
      token: admin.token,
      json: {
        fields: [
          { key: 'score', label: 'Rating', field_type: 'text', group: '' },
          { key: 'name', label: 'Name', field_type: 'text' },
          { key: 'fresh', label: 'Fresh', field_type: 'enum', options: ['a'] },
        ],
      },
    });
    expect(res.body.schema.fields).toEqual([
      {
        key: 'score',
        label: 'Rating',
        field_type: 'text',
        required: false,
        order: 0,
        group: '',
        options: [],
        validation: [],
        display: {},
      },
      {
        key: 'name',
        label: 'Name',
        field_type: 'text',
        required: false,
        order: 1,
        options: [],
        validation: [],
        display: {},
      },
      {
        key: 'fresh',
        label: 'Fresh',
        field_type: 'enum',
        required: false,
        order: 2,
        options: [{ value: 'a', label: 'a' }],
        validation: [],
        display: {},
      },
    ]);
  });

  test('POST /admin/schemas returns the created schema row', async () => {
    const admin = await createAdmin();
    const name = `type-${Math.random().toString(36).slice(2, 10)}`;
    const res = await call<Record<string, unknown>>('POST', '/admin/schemas', {
      token: admin.token,
      json: {
        name,
        display_name: 'Gin',
        plural_name: 'Gins',
        icon: 'martini',
        color: 'ocean',
        unique_fields: ['name'],
      },
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      name,
      display_name: 'Gin',
      plural_name: 'Gins',
      icon: 'martini',
      color: 'ocean',
      is_active: true,
      unique_fields: '["name"]',
    });
    expect(res.body.id).toBeGreaterThan(0);
  });

  test('GET /api/schemas is public and lists active schemas with fields', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const res = await call<{ schemas: SchemaSummary[] }>('GET', '/api/schemas');
    expect(res.status).toBe(200);
    const mine = res.body.schemas.find((s) => s.name === name);
    expect(mine).toMatchObject({
      name,
      display_name: 'Cheese',
      plural_name: 'Cheeses',
      icon: 'wine',
      color: 'butter',
      is_active: true,
      unique_fields: ['name'],
    });
    expect(mine).not.toHaveProperty('item_count');
    expect(mine?.fields.map((f) => f.key)).toEqual(itemFields.map((f) => f.key));
    expect(mine?.fields.map((f) => f.order)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  test('GET /api/schemas normalises field options, validation, display and group', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin, {}, [
      {
        key: 'name',
        label: 'Name',
        field_type: 'text',
        required: true,
        validation: { minLength: 2 },
        display: { searchable: true },
      },
      {
        key: 'kind',
        label: 'Kind',
        field_type: 'select',
        options: ['soft', { value: 'hard', label: 'Hard' }],
        group: 'info',
      },
    ]);
    const res = await call<{ schemas: SchemaSummary[] }>('GET', '/api/schemas');
    const fields = res.body.schemas.find((s) => s.name === name)?.fields;
    expect(fields).toEqual([
      {
        key: 'name',
        label: 'Name',
        field_type: 'text',
        required: true,
        order: 0,
        options: [],
        validation: { minLength: 2 },
        display: { searchable: true },
      },
      {
        key: 'kind',
        label: 'Kind',
        field_type: 'select',
        required: false,
        order: 1,
        group: 'info',
        options: [
          { value: 'soft', label: 'soft' },
          { value: 'hard', label: 'hard' },
        ],
        validation: [],
        display: {},
      },
    ]);
  });

  test('GET /api/schemas supports include_counts and include_inactive', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    await insertItem(admin, name);
    const counted = await call<{ schemas: SchemaSummary[] }>(
      'GET',
      '/api/schemas?include_counts=true',
    );
    expect(counted.body.schemas.find((s) => s.name === name)?.item_count).toBe(1);

    await call('PUT', `/admin/schemas/${name}`, { token: admin.token, json: { is_active: false } });
    const active = await call<{ schemas: SchemaSummary[] } | { schemas: null }>(
      'GET',
      '/api/schemas',
    );
    expect((active.body.schemas ?? []).some((s) => s.name === name)).toBe(false);
    const all = await call<{ schemas: SchemaSummary[] }>(
      'GET',
      '/api/schemas?include_inactive=true',
    );
    expect(all.body.schemas.find((s) => s.name === name)).toMatchObject({ is_active: false });
  });

  test('GET /api/schemas/:type returns the detail with versions and caching headers', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const res = await detail(name);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      name,
      is_active: true,
      unique_fields: ['name'],
      version: 1,
      item_count: 0,
    });
    expect(res.body.version_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(res.headers.get('etag')).toBe(res.body.version_hash);
    expect(res.headers.get('cache-control')).toBe('public, max-age=300');
    expect(res.body.fields).toHaveLength(itemFields.length);
    expect(res.body.versions).toHaveLength(1);
    expect(res.body.versions[0]).toMatchObject({ version: 1, is_active: true });
    expect(res.body.versions[0].fields).toHaveLength(itemFields.length);
  });

  test('GET /api/schemas/:type answers 304 for a matching If-None-Match', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const etag = (await detail(name)).headers.get('etag') as string;
    const res = await call('GET', `/api/schemas/${name}`, { headers: { 'If-None-Match': etag } });
    expect(res).toMatchObject({ status: 304, body: '' });
  });

  test('GET /api/schemas/:type returns 404 for an unknown schema', async () => {
    expectError(await detail(unknownSchema()), 404, 'Schema not found');
  });

  test('PUT /admin/schemas/:type reports no change for an empty or identical payload', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const put = (json: unknown) =>
      call<{ message: string; updated: boolean; schema: SchemaDetail }>(
        'PUT',
        `/admin/schemas/${name}`,
        { token: admin.token, json },
      );
    expect(await put({})).toMatchObject({
      status: 200,
      body: { message: 'No changes to save', updated: false },
    });
    expect(await put({ fields: itemFields })).toMatchObject({
      status: 200,
      body: { message: 'No changes to save', updated: false },
    });
    expect((await detail(name)).body.version).toBe(1);
  });

  test('PUT /admin/schemas/:type updates metadata without a new version', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const res = await call<{ message: string; updated: boolean; schema: SchemaDetail }>(
      'PUT',
      `/admin/schemas/${name}`,
      {
        token: admin.token,
        json: {
          display_name: 'Fromage',
          plural_name: 'Fromages',
          icon: 'beer',
          color: 'slate',
          unique_fields: ['name', 'brand'],
        },
      },
    );
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ message: 'Settings updated', updated: true });
    expect(res.body.schema).toMatchObject({
      name,
      display_name: 'Fromage',
      plural_name: 'Fromages',
      icon: 'beer',
      color: 'slate',
      unique_fields: ['name', 'brand'],
      version: 1,
    });
  });

  test('PUT /admin/schemas/:type with new fields creates a version and syncs the fields', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const before = (await detail(name)).body.version_hash;
    const fields = [itemFields[0], { key: 'extra', label: 'Extra', field_type: 'text' }];
    const res = await call<{ message: string; updated: boolean; schema: SchemaDetail }>(
      'PUT',
      `/admin/schemas/${name}`,
      {
        token: admin.token,
        json: { fields },
      },
    );
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ message: 'Schema updated successfully', updated: true });
    expect(res.body.schema.version).toBe(2);
    expect(res.body.schema.fields.map((f) => f.key)).toEqual(['name', 'extra']);

    const after = await detail(name);
    expect(after.body.versions.map((v) => [v.version, v.is_active])).toEqual([
      [1, false],
      [2, true],
    ]);
    expect(after.body.version_hash).not.toBe(before);
    expect(after.body.version_hash).toBe(res.body.schema.version_hash);
    expect(after.body.fields.map((f) => f.key)).toEqual(['name', 'extra']);
  });

  test('PUT /admin/schemas/:type strips retired keys and re-types changed ones on the items', async () => {
    const admin = await createAdmin();
    const [nameField, brand, score] = itemFields.slice(0, 3);
    const name = await createSchema(admin, {}, [nameField, brand, score]);
    const item = await createItem(admin, name, { name: 'Brie', brand: 'Bel', score: 7.5 });
    const put = (fields: unknown[]) =>
      call('PUT', `/admin/schemas/${name}`, { token: admin.token, json: { fields } });
    const read = async () =>
      (await call<Item>('GET', `/api/items/${name}/${item.id}`, { token: admin.token })).body;

    // brand retired, score number -> text
    const asText = { key: 'score', label: 'Score', field_type: 'text' };
    expect((await put([nameField, asText])).status).toBe(200);
    const retyped = await read();
    expect(retyped.field_values).toEqual({ name: 'Brie', score: '7.5' });
    expect(retyped.score).toBe('7.5');
    expect(retyped).not.toHaveProperty('brand');

    // the key comes back empty; score text -> number
    expect((await put([nameField, brand, score])).status).toBe(200);
    const back = await read();
    expect(back.field_values).toEqual({ name: 'Brie', score: 7.5 });
    expect(back.score).toBe(7.5);
    expect(back).not.toHaveProperty('brand');
  });

  test('a JSON number in a unique text field gives the same text as a number field re-typed to text', async () => {
    const admin = await createAdmin();
    const nameField = { key: 'name', label: 'Name', field_type: 'text', required: true };
    const code = (field_type: string) => ({ key: 'code', label: 'Code', field_type });
    const name = await createSchema(admin, { unique_fields: ['code'] }, [
      nameField,
      code('number'),
    ]);
    const item = await createItem(admin, name, { name: 'A', code: 1234567 });
    const put = (fields: unknown[]) =>
      call('PUT', `/admin/schemas/${name}`, { token: admin.token, json: { fields } });
    expect((await put([nameField, code('text')])).status).toBe(200);
    const read = await call<Item>('GET', `/api/items/${name}/${item.id}`, { token: admin.token });
    expect(read.body.field_values).toEqual({ name: 'A', code: '1234567' });
    for (const sent of [1234567, '1234567']) {
      const dup = await call('POST', `/api/items/${name}`, {
        token: admin.token,
        json: { name: 'B', code: sent },
      });
      expectError(dup, 400, 'duplicate item');
    }
  });

  test('PUT /admin/schemas/:type validates field types and the schema name', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    expectError(
      await call('PUT', `/admin/schemas/${name}`, {
        token: admin.token,
        json: { fields: [{ key: 'x', label: 'X', field_type: 'bogus' }] },
      }),
      400,
      "Invalid field type 'bogus' for field 'x'",
    );
    expectError(
      await call('PUT', `/admin/schemas/${unknownSchema()}`, { token: admin.token, json: {} }),
      404,
      'Schema not found',
    );
  });

  test('GET /admin/schemas/:type/versions/:version returns one version', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const res = await call<{
      version: number;
      fields: unknown[];
      is_active: boolean;
      created_at: string;
    }>('GET', `/admin/schemas/${name}/versions/1`, { token: admin.token });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ version: 1, is_active: true });
    expect(res.body.fields).toHaveLength(itemFields.length);
    expect(Number.isNaN(Date.parse(res.body.created_at))).toBe(false);
  });

  test('GET /admin/schemas/:type/versions/:version validates its parameters', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const get = (type: string, version: string) =>
      call('GET', `/admin/schemas/${type}/versions/${version}`, { token: admin.token });
    expectError(await get(name, 'x'), 400, 'Invalid version number');
    expectError(await get(name, '1.0'), 400, 'Invalid version number');
    expect((await get(name, '+1')).status).toBe(200);
    expectError(await get(name, '9'), 404, 'Schema version not found');
    expectError(await get(unknownSchema(), '1'), 404, 'Schema not found');
  });

  test('DELETE /admin/schemas/:type deletes an empty schema', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    expect(await call('DELETE', `/admin/schemas/${name}`, { token: admin.token })).toMatchObject({
      status: 200,
      body: { message: 'Schema deleted successfully' },
    });
    expectError(await detail(name), 404, 'Schema not found');
  });

  test('DELETE /admin/schemas/:type refuses a schema that still has items', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    await insertItem(admin, name);
    expectError(
      await call('DELETE', `/admin/schemas/${name}`, { token: admin.token }),
      400,
      'Cannot delete schema with existing items. Delete items first or deactivate the schema.',
    );
    expectError(
      await call('DELETE', `/admin/schemas/${unknownSchema()}`, { token: admin.token }),
      404,
      'Schema not found',
    );
  });
});
