import { expect } from 'vitest';
import { createAdmin } from '../src/auth';
import { createItem, createSchema, itemFields } from '../src/fixtures';
import { call, expectError } from '../src/http';
import { suite } from '../src/suite';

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

suite('schema', (test) => {
  test('POST /admin/schemas validates the body', async () => {
    const admin = await createAdmin();
    const post = (json: unknown) => call('POST', '/admin/schemas', { token: admin.token, json });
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
  });

  test('POST /admin/schemas creates a schema and rejects duplicates', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const dup = await call('POST', '/admin/schemas', {
      token: admin.token,
      json: { name, display_name: 'Again', plural_name: 'Agains' },
    });
    expectError(dup, 400, 'Schema with this name already exists');
    expect(await detail(name)).toMatchObject({
      status: 200,
      body: { name, display_name: 'Cheese', plural_name: 'Cheeses', version: 1 },
    });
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
        icon: 'gin',
        color: '#123456',
        unique_fields: ['name'],
      },
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      name,
      display_name: 'Gin',
      plural_name: 'Gins',
      icon: 'gin',
      color: '#123456',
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
      icon: 'cheese',
      color: '#ffcc00',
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
    await createItem(admin, name, { name: 'Brie' });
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
          icon: 'brie',
          color: '#000000',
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
      icon: 'brie',
      color: '#000000',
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
    await createItem(admin, name, { name: 'Brie' });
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
