import { describe, expect, test } from 'vitest';
import { createAdmin } from '../src/auth';
import {
  createItem,
  createSchema,
  type Item,
  insertItem,
  itemFields,
  itemGroups,
  text,
} from '../src/fixtures';
import { call, expectError } from '../src/http';

type Text = { fr: string; en: string };
type SchemaField = {
  key: string;
  label: Text;
  field_type: string;
  required: boolean;
  order: number;
  group?: string;
  options: { value: string; label: Text }[];
  validation: unknown;
  display: unknown;
};
type SchemaDetail = {
  name: string;
  display_name: Text;
  plural_name: Text;
  groups: { key: string; label: Text }[];
  icon: string;
  color: string;
  is_active: boolean;
  unique_fields: string[];
  version: number;
  version_hash: string;
  item_count: number;
  fields: SchemaField[];
  versions: {
    version: number;
    is_active: boolean;
    fields: unknown[];
    schema_id: number;
    display_name: Text;
    plural_name: Text;
    groups: { key: string; label: Text }[];
  }[];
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
        display_name: text('X'),
        plural_name: text('Xs'),
        fields: [{ key: 'x', label: text('X'), field_type: 'enum2' }],
      }),
      400,
      "Invalid field type 'enum2' for field 'x'",
    );
    expectError(
      await post({
        name: unknownSchema(),
        display_name: text('X'),
        plural_name: text('Xs'),
        fields: [null],
      }),
      400,
      "Invalid field type '' for field ''",
    );
  });

  test('POST /admin/schemas refuses a unique field that is not one of the fields sent', async () => {
    const admin = await createAdmin();
    const name = unknownSchema();
    const post = (extra: object) =>
      call('POST', '/admin/schemas', {
        token: admin.token,
        json: {
          name,
          display_name: text('X'),
          plural_name: text('Xs'),
          icon: 'wine',
          color: 'slate',
          unique_fields: ['nmae'],
          ...extra,
        },
      });
    expectError(
      await post({ fields: [{ key: 'name', label: text('Name'), field_type: 'text' }] }),
      400,
      'Nothing was saved: unique_fields names keys that are not fields: nmae',
    );
    // nothing was saved, so the name is free; without fields the key may come later
    expect((await post({ fields: [] })).status).toBe(200);
  });

  test('POST and PUT /admin/schemas reject icon and colour names outside the token lists', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const base = { display_name: text('X'), plural_name: text('Xs') };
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
    expect((await put({ icon: '', display_name: text('Fromage') })).status).toBe(200);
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
      json: {
        name,
        display_name: text('Again'),
        plural_name: text('Agains'),
        icon: 'wine',
        color: 'slate',
      },
    });
    expectError(dup, 400, 'Schema with this name already exists');
    expect(await detail(name)).toMatchObject({
      status: 200,
      body: { name, display_name: text('Cheese'), plural_name: text('Cheeses'), version: 1 },
    });
  });

  test('POST /admin/schemas answers 409 for the name of a deleted schema', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    await call('DELETE', `/admin/schemas/${name}`, { token: admin.token });
    const again = await call('POST', '/admin/schemas', {
      token: admin.token,
      json: {
        name,
        display_name: text('Again'),
        plural_name: text('Agains'),
        icon: 'wine',
        color: 'slate',
      },
    });
    expectError(again, 409, 'A schema with this name already exists');
  });

  test('POST /admin/schemas without fields stores a version with null fields', async () => {
    const admin = await createAdmin();
    const name = unknownSchema();
    const res = await call('POST', '/admin/schemas', {
      token: admin.token,
      json: {
        name,
        display_name: text('Bare'),
        plural_name: text('Bares'),
        icon: 'wine',
        color: 'slate',
      },
    });
    expect(res.status).toBe(200);
    const bare = await detail(name);
    expect(bare.body).toMatchObject({ fields: [], unique_fields: [], version: 1 });
    expect(bare.body.versions[0].fields).toBeNull();
    const version = await call<{ fields: unknown }>('GET', `/admin/schemas/${name}/versions/1`, {
      token: admin.token,
    });
    expect(version.body.fields).toBeNull();
    // no fields to drop: an empty list is no change
    const put = await call('PUT', `/admin/schemas/${name}`, {
      token: admin.token,
      json: { fields: [] },
    });
    expect(put.body).toMatchObject({ updated: false, schema: { version: 1 } });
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

  test('PUT /admin/schemas/:type with an empty fields array removes the fields in a new version', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const before = (await detail(name)).body.version_hash;
    const put = (json: object) =>
      call<{ message: string; updated: boolean; schema: SchemaDetail }>(
        'PUT',
        `/admin/schemas/${name}`,
        { token: admin.token, json },
      );
    const res = await put({ fields: [] });
    expect(res).toMatchObject({
      status: 200,
      body: { message: 'Schema updated successfully', updated: true },
    });
    expect(res.body.schema).toMatchObject({ fields: [], version: 2 });
    expect(res.body.schema.version_hash).not.toBe(before);
    expect(res.body.schema.versions.map((v) => [v.version, v.is_active])).toEqual([
      [1, false],
      [2, true],
    ]);
    expect(res.body.schema.versions[0].fields).toHaveLength(itemFields.length);
    expect(res.body.schema.versions[1].fields).toEqual([]);

    const again = await put({ fields: [] });
    expect(again.body).toMatchObject({ message: 'No changes to save', updated: false });
    expect(again.body.schema.versions).toHaveLength(2);

    // the dropped fields differ from the active version again, so they can be restored
    const restored = await put({ fields: itemFields });
    expect(restored.body).toMatchObject({ updated: true, schema: { version: 3 } });
    expect(restored.body.schema.fields).toHaveLength(itemFields.length);
  });

  test('PUT /admin/schemas/:type with a text edit and empty fields snapshots no fields', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const res = await call<{ schema: SchemaDetail }>('PUT', `/admin/schemas/${name}`, {
      token: admin.token,
      json: { display_name: text('Renamed'), fields: [] },
    });
    expect(res.status).toBe(200);
    expect(res.body.schema).toMatchObject({ fields: [], version: 2 });
    expect(res.body.schema.versions[1]).toMatchObject({
      display_name: text('Renamed'),
      fields: [],
    });
  });

  test('PUT /admin/schemas/:type rewrites known fields, adds new ones and drops the rest', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const res = await call<{ schema: SchemaDetail }>('PUT', `/admin/schemas/${name}`, {
      token: admin.token,
      json: {
        fields: [
          { key: 'score', label: text('Rating'), field_type: 'text', group: '' },
          { key: 'name', label: text('Name'), field_type: 'text' },
          {
            key: 'fresh',
            label: text('Fresh'),
            field_type: 'enum',
            options: [{ label: text('A b') }],
          },
        ],
      },
    });
    expect(res.body.schema.fields).toEqual([
      {
        key: 'score',
        label: text('Rating'),
        field_type: 'text',
        required: false,
        order: 0,
        options: [],
        validation: [],
        display: {},
      },
      {
        key: 'name',
        label: text('Name'),
        field_type: 'text',
        required: false,
        order: 1,
        options: [],
        validation: [],
        display: {},
      },
      {
        key: 'fresh',
        label: text('Fresh'),
        field_type: 'enum',
        required: false,
        order: 2,
        options: [{ value: 'a_b', label: text('A b') }],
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
        display_name: text('Gin'),
        plural_name: text('Gins'),
        icon: 'martini',
        color: 'ocean',
        unique_fields: ['name'],
      },
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      name,
      display_name: text('Gin'),
      plural_name: text('Gins'),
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
      display_name: text('Cheese'),
      plural_name: text('Cheeses'),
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
        label: text('Name'),
        field_type: 'text',
        required: true,
        validation: { minLength: 2 },
        display: { searchable: true },
      },
      {
        key: 'kind',
        label: text('Kind'),
        field_type: 'select',
        options: [{ label: text('Soft') }, { value: 'hard', label: text('Hard') }],
        group: 'info',
      },
    ]);
    const res = await call<{ schemas: SchemaSummary[] }>('GET', '/api/schemas');
    const fields = res.body.schemas.find((s) => s.name === name)?.fields;
    expect(fields).toEqual([
      {
        key: 'name',
        label: text('Name'),
        field_type: 'text',
        required: true,
        order: 0,
        options: [],
        validation: { minLength: 2 },
        display: { searchable: true },
      },
      {
        key: 'kind',
        label: text('Kind'),
        field_type: 'select',
        required: false,
        order: 1,
        group: 'info',
        options: [
          { value: 'soft', label: text('Soft') },
          { value: 'hard', label: text('Hard') },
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

  test('PUT /admin/schemas/:type updates icon, colour and unique fields without a new version', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const res = await call<{ message: string; updated: boolean; schema: SchemaDetail }>(
      'PUT',
      `/admin/schemas/${name}`,
      {
        token: admin.token,
        json: {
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
      display_name: text('Cheese'),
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
    const fields = [itemFields[0], { key: 'extra', label: text('Extra'), field_type: 'text' }];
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
    const asText = { key: 'score', label: text('Score'), field_type: 'text' };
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
    const nameField = { key: 'name', label: text('Name'), field_type: 'text', required: true };
    const code = (field_type: string) => ({ key: 'code', label: text('Code'), field_type });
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
        json: { fields: [{ key: 'x', label: text('X'), field_type: 'bogus' }] },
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
  test('PUT /admin/schemas/:type: a translation edit creates a version and busts the ETag', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const before = await detail(name);
    const groups = [{ key: 'info', label: { fr: 'Infos', en: 'Info' } }];
    const edits = [
      { display_name: text('Cheeze') },
      { plural_name: text('Cheezes') },
      { groups },
      // same texts: nothing to write
      { display_name: text('Cheeze'), groups },
    ];
    let previous = before.body.version_hash;
    for (const [i, edit] of edits.entries()) {
      const res = await call<{ message: string; schema: SchemaDetail }>(
        'PUT',
        `/admin/schemas/${name}`,
        { token: admin.token, json: edit },
      );
      expect(res.status).toBe(200);
      if (i === edits.length - 1) {
        expect(res.body.message).toBe('No changes to save');
        expect(res.body.schema.version_hash).toBe(previous);
      } else {
        expect(res.body.message).toBe('Settings updated');
        expect(res.body.schema.version).toBe(i + 2);
        expect(res.body.schema.version_hash).not.toBe(previous);
      }
      previous = res.body.schema.version_hash;
    }
    const after = (await detail(name)).body;
    expect(after).toMatchObject({
      display_name: text('Cheeze'),
      plural_name: text('Cheezes'),
      groups,
    });
    // each version snapshots the texts of its time, and the fields
    expect(
      after.versions.map((v) => [v.display_name.en, v.plural_name.en, v.groups.length]),
    ).toEqual([
      ['Cheese', 'Cheeses', 1],
      ['Cheeze', 'Cheeses', 1],
      ['Cheeze', 'Cheezes', 1],
      ['Cheeze', 'Cheezes', 1],
    ]);
    expect(after.versions.every((v) => v.fields.length === itemFields.length)).toBe(true);
  });

  test('POST and PUT /admin/schemas answer 400 for a text missing a locale or in the former plain shape', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const locales = 'must be an object with a non-blank text for each of: fr, en';
    const post = (json: object) =>
      call('POST', '/admin/schemas', {
        token: admin.token,
        json: { name: unknownSchema(), icon: 'wine', color: 'slate', ...json },
      });
    const put = (json: object) =>
      call('PUT', `/admin/schemas/${name}`, { token: admin.token, json });
    const ok = { display_name: text('X'), plural_name: text('Xs') };
    expectError(await post({ ...ok, display_name: 'X' }), 400, `display_name ${locales}`);
    expectError(await post({ ...ok, plural_name: { en: 'Xs' } }), 400, `plural_name ${locales}`);
    expectError(
      await post({ ...ok, display_name: { fr: ' ', en: 'X' } }),
      400,
      `display_name ${locales}`,
    );
    expectError(
      await post({ ...ok, display_name: { ...text('X'), de: 'X' } }),
      400,
      `display_name ${locales}`,
    );
    expectError(await put({ display_name: 'Fromage' }), 400, `display_name ${locales}`);
    expectError(await put({ plural_name: { fr: 'Fromages' } }), 400, `plural_name ${locales}`);
    const field = (extra: object) => ({
      key: 'x',
      label: text('X'),
      field_type: 'select',
      ...extra,
    });
    for (const send of [post, put]) {
      const body = (fields: unknown[]) => ({ ...ok, fields });
      expectError(await send(body([field({ label: 'X' })])), 400, `label of field 'x' ${locales}`);
      expectError(
        await send(body([field({ options: ['a'] })])),
        400,
        "Invalid option in field 'x'",
      );
      expectError(
        await send(body([field({ options: [{ label: { en: 'A' } }] })])),
        400,
        `option label of field 'x' ${locales}`,
      );
      expectError(
        await send(body([field({ group: 'nope' })])),
        400,
        "Unknown group 'nope' for field 'x'",
      );
    }
    // nothing was written
    expect((await detail(name)).body.version).toBe(1);
  });

  test('POST /admin/schemas derives option and group slugs from the English labels', async () => {
    const admin = await createAdmin();
    const kind = {
      key: 'kind',
      label: text('Kind'),
      field_type: 'select',
      group: 'details',
      options: [
        { label: { fr: 'Crème', en: 'Crème fraîche!' } },
        { label: text('creme fraiche') },
        { value: 'hard', label: text('Hard') },
        { label: text('Hard') },
      ],
    };
    const groups = [{ label: { fr: 'Détails', en: 'Détails!' } }, { label: text('Détails') }];
    const name = await createSchema(admin, { groups, unique_fields: [] }, [kind]);
    const { body } = await detail(name);
    expect(body.groups.map((g) => g.key)).toEqual(['details', 'details_2']);
    expect(body.fields[0].options.map((o) => o.value)).toEqual([
      'creme_fraiche',
      'creme_fraiche_2',
      'hard',
      'hard_2',
    ]);
    // sending the slugs back changes nothing
    const again = await call<{ message: string }>('PUT', `/admin/schemas/${name}`, {
      token: admin.token,
      json: { groups: body.groups, fields: [{ ...kind, options: body.fields[0].options }] },
    });
    expect(again.body.message).toBe('No changes to save');
    // a sent slug must be a slug, and unique in its field
    const post = (options: unknown[]) =>
      call('POST', '/admin/schemas', {
        token: admin.token,
        json: {
          name: unknownSchema(),
          display_name: text('X'),
          plural_name: text('Xs'),
          icon: 'wine',
          color: 'slate',
          fields: [{ key: 'k', label: text('K'), field_type: 'enum', options }],
        },
      });
    expectError(
      await post([{ value: 'A b', label: text('A') }]),
      400,
      "Invalid key 'A b' in options of field 'k'",
    );
    expectError(
      await post([
        { value: 'a', label: text('A') },
        { value: 'a', label: text('B') },
      ]),
      400,
      "Duplicate key 'a' in options of field 'k'",
    );
  });

  test('items store the option slug: validation compares slugs and lists them in details', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const item = await createItem(admin, name, { name: 'Brie', kind: 'soft' });
    expect(item.field_values).toMatchObject({ kind: 'soft' });
    // a label is not a value
    const bad = await call<{ errors: { code: string; details: unknown; message: string }[] }>(
      'POST',
      `/api/items/${name}`,
      { token: admin.token, json: { name: 'Comte', kind: 'Soft' } },
    );
    expect(bad.status).toBe(400);
    expect(bad.body.errors[0]).toMatchObject({
      code: 'invalid_option',
      message: 'Kind must be one of: Soft, Hard',
      details: { allowed: ['soft', 'hard'], actual: 'Soft' },
    });
    const filtered = await call<{ items: { id: number }[] }>(
      'GET',
      `/api/items/${name}?filter[kind]=soft`,
      { token: admin.token },
    );
    expect(filtered.body.items.map((i) => i.id)).toEqual([item.id]);
  });

  test('PUT /admin/schemas/:type: removing a used option needs a replacement and rewrites the items', async () => {
    const admin = await createAdmin();
    const nameField = itemFields[0];
    const kind = (required: boolean, values: string[]) => ({
      key: 'kind',
      label: text('Kind'),
      field_type: 'select',
      required,
      options: values.map((v) => ({ value: v, label: text(v) })),
    });
    const name = await createSchema(admin, {}, [nameField, kind(false, ['a', 'b', 'c'])]);
    const [one, two, three] = await Promise.all(
      ['a', 'b', 'c'].map((k) => createItem(admin, name, { name: `Item ${k}`, kind: k })),
    );
    const put = (json: object) =>
      call<{ schema: SchemaDetail }>('PUT', `/admin/schemas/${name}`, { token: admin.token, json });
    const read = async (id: number) =>
      (await call<Item>('GET', `/api/items/${name}/${id}`, { token: admin.token })).body
        .field_values;

    const fields = [nameField, kind(false, ['c'])];
    expectError(
      await put({ fields }),
      400,
      "Option 'a' of field 'kind' is used by items: send a replacement option or null",
    );
    expectError(
      await put({ fields, replacements: { kind: { a: 'zzz', b: null } } }),
      400,
      "Replacement 'zzz' is not an option of field 'kind'",
    );
    // all or nothing
    expect((await detail(name)).body.version).toBe(1);
    expect(await read(one.id)).toMatchObject({ kind: 'a' });

    const res = await put({ fields, replacements: { kind: { a: 'c', b: null } } });
    expect(res.status).toBe(200);
    expect(res.body.schema.version).toBe(2);
    expect(await read(one.id)).toMatchObject({ kind: 'c' });
    expect(await read(two.id)).toEqual({ name: 'Item b' });
    expect(await read(three.id)).toMatchObject({ kind: 'c' });

    // a required field cannot be cleared; an option no item uses needs nothing
    const requiredName = await createSchema(admin, {}, [nameField, kind(true, ['a', 'b'])]);
    await createItem(admin, requiredName, { name: 'Item a', kind: 'a' });
    const putRequired = (json: object) =>
      call('PUT', `/admin/schemas/${requiredName}`, { token: admin.token, json });
    const requiredFields = [nameField, kind(true, ['b'])];
    expectError(
      await putRequired({ fields: requiredFields, replacements: { kind: { a: null } } }),
      400,
      "Option 'a' of field 'kind' is used by items: send a replacement option",
    );
    expect(
      (await putRequired({ fields: requiredFields, replacements: { kind: { a: 'b' } } })).status,
    ).toBe(200);
    expect((await putRequired({ fields: [nameField, kind(true, ['b', 'c'])] })).status).toBe(200);
    expect((await putRequired({ fields: requiredFields })).status).toBe(200);
  });

  test('PUT /admin/schemas/:type: renaming an option slug rewrites the items in the same save', async () => {
    const admin = await createAdmin();
    const nameField = itemFields[0];
    const kind = (values: string[]) => ({
      key: 'kind',
      label: text('Kind'),
      field_type: 'select',
      required: true,
      options: values.map((v) => ({ value: v, label: text(v) })),
    });
    const name = await createSchema(admin, {}, [nameField, kind(['a', 'b'])]);
    const item = await createItem(admin, name, { name: 'Item a', kind: 'a' });
    const put = (json: object) =>
      call<{ schema: SchemaDetail }>('PUT', `/admin/schemas/${name}`, { token: admin.token, json });
    const fields = [nameField, kind(['z', 'b'])];

    // without the rename the old slug counts as removed
    expectError(
      await put({ fields }),
      400,
      "Option 'a' of field 'kind' is used by items: send a replacement option",
    );
    // the old slug must be a saved option, the new one must be new and sent
    for (const renames of [{ kind: { q: 'z' } }, { kind: { a: 'b' } }, { kind: { a: 'y' } }]) {
      expect((await put({ fields, renames })).status).toBe(400);
    }
    expect((await detail(name)).body.version).toBe(1);

    const res = await put({ fields, renames: { kind: { a: 'z' } } });
    expect(res.status).toBe(200);
    expect(
      res.body.schema.fields.find((f) => f.key === 'kind')?.options?.map((o) => o.value),
    ).toEqual(['z', 'b']);
    const got = await call<Item>('GET', `/api/items/${name}/${item.id}`, { token: admin.token });
    expect(got.body.field_values).toMatchObject({ kind: 'z' });
  });

  test('PUT /admin/schemas/:type: a field can use a group created in the same request', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    const brand = itemFields.find((f) => f.key === 'brand');
    const res = await call<{ schema: SchemaDetail }>('PUT', `/admin/schemas/${name}`, {
      token: admin.token,
      json: {
        groups: [...itemGroups, { temp_key: 'tmp', label: { fr: 'Détails', en: 'Details' } }],
        fields: itemFields.map((f) => (f === brand ? { ...f, group: 'tmp' } : f)),
      },
    });
    expect(res.status).toBe(200);
    expect(res.body.schema.groups.map((g) => g.key)).toEqual(['info', 'details']);
    expect(res.body.schema.fields.find((f) => f.key === 'brand')?.group).toBe('details');
    // a temp key outside the request's groups is still an unknown group
    expectError(
      await call('PUT', `/admin/schemas/${name}`, {
        token: admin.token,
        json: { fields: itemFields.map((f) => (f === brand ? { ...f, group: 'tmp' } : f)) },
      }),
      400,
      "Unknown group 'tmp' for field 'brand'",
    );
  });

  test('PUT /admin/schemas/:type: a field that becomes required needs a default for the items without a value', async () => {
    const admin = await createAdmin();
    const [nameField, , score] = itemFields;
    const name = await createSchema(admin, {}, [nameField, score]);
    const put = (json: object) =>
      call('PUT', `/admin/schemas/${name}`, { token: admin.token, json });
    const read = async (id: number) =>
      (await call<Item>('GET', `/api/items/${name}/${id}`, { token: admin.token })).body
        .field_values;
    // no item yet: nothing to fill
    const withNotes = { key: 'notes', label: text('Notes'), field_type: 'text', required: true };
    expect((await put({ fields: [nameField, score, withNotes] })).status).toBe(200);
    const [a, b] = await Promise.all([
      createItem(admin, name, { name: 'Aa', notes: 'x', score: 3 }),
      createItem(admin, name, { name: 'Bb', notes: 'y' }),
    ]);

    const requiredScore = { ...score, required: true };
    const fields = [nameField, requiredScore, withNotes];
    expectError(
      await put({ fields }),
      400,
      "Field 'score' becomes required: send a default value for the items without one",
    );
    expectError(
      await put({ fields, defaults: { score: 11 } }),
      400,
      "Invalid default for field 'score': Score must be at most 10",
    );
    expect(await read(b.id)).toEqual({ name: 'Bb', notes: 'y' });

    const ok = await put({ fields, defaults: { score: '4' } });
    expect(ok.status).toBe(200);
    expect(await read(a.id)).toEqual({ name: 'Aa', notes: 'x', score: 3 });
    expect(await read(b.id)).toEqual({ name: 'Bb', notes: 'y', score: 4 });

    // a brand new required field on a populated schema needs one too
    const extra = { key: 'extra', label: text('Extra'), field_type: 'text', required: true };
    expectError(
      await put({ fields: [...fields, extra] }),
      400,
      "Field 'extra' becomes required: send a default value for the items without one",
    );
    expect((await put({ fields: [...fields, extra], defaults: { extra: 'n/a' } })).status).toBe(
      200,
    );
    expect(await read(a.id)).toMatchObject({ extra: 'n/a' });

    // a blank string counts as no value
    const tag = { key: 'tag', label: text('Tag'), field_type: 'text', required: false };
    const optional = [...fields, extra, tag];
    expect((await put({ fields: optional })).status).toBe(200);
    const blank = await createItem(admin, name, {
      name: 'Cc',
      notes: 'z',
      extra: 'e',
      score: 5,
      tag: '  ',
    });
    const requiredTag = [...fields, extra, { ...tag, required: true }];
    expectError(
      await put({ fields: requiredTag }),
      400,
      "Field 'tag' becomes required: send a default value for the items without one",
    );
    expect((await put({ fields: requiredTag, defaults: { tag: 'none' } })).status).toBe(200);
    expect((await read(blank.id)).tag).toBe('none');
  });

  test('PUT /admin/schemas/:type: a group in use cannot be dropped', async () => {
    const admin = await createAdmin();
    const name = await createSchema(admin);
    expectError(
      await call('PUT', `/admin/schemas/${name}`, { token: admin.token, json: { groups: [] } }),
      400,
      "Group 'info' is still used by field 'brand'",
    );
    const relabel = [{ key: 'info', label: { fr: 'Détails', en: 'Details' } }];
    const res = await call<{ schema: SchemaDetail }>('PUT', `/admin/schemas/${name}`, {
      token: admin.token,
      json: { groups: relabel },
    });
    expect(res.body.schema.groups).toEqual(relabel);
    expect(res.body.schema.fields.find((f) => f.key === 'brand')?.group).toBe('info');
    expect(itemGroups[0].key).toBe('info');
  });
});
