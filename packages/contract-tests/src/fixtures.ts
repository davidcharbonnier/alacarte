import { type TestUser, uid } from './auth';
import { db } from './db';
import { call } from './http';

export type User = {
  ID: number;
  CreatedAt: string;
  UpdatedAt: string;
  DeletedAt: string | null;
  google_id: string;
  email: string;
  full_name: string;
  avatar: string;
  display_name: string;
  discoverable: boolean;
  profile_completed: boolean;
  is_admin: boolean;
  last_login_at: string;
};

/** `Rating.item`: the real item. */
export type ItemStub = {
  ID: number;
  CreatedAt: string;
  UpdatedAt: string;
  DeletedAt: string | null;
  id: number;
  name: string;
  schema_id: number;
  user_id: number;
};

export type Rating = {
  ID: number;
  grade: number;
  note: string;
  user_id: number;
  item_id: number;
  item: ItemStub;
  user: Partial<User>;
  viewers?: Partial<User>[];
};

export type Item = {
  id: number;
  name: string;
  schema_type: string;
  image_url: string | null;
  user_id: number;
  created_at: string;
  updated_at: string;
  field_values: Record<string, unknown>;
  [field: string]: unknown;
};

export type ItemList = {
  items: Item[];
  total: number;
  page: number;
  per_page: number;
  total_pages: number;
};

export type ValidationFailure = {
  error: 'validation_failed';
  errors: { field: string; code: string; label?: string; message: string }[];
};

/** A schema text in both locales; the French side is marked so tests can tell them apart. */
export const text = (en: string) => ({ fr: `${en} (fr)`, en });

/**
 * Inserts an item straight into the DB: enough for rating, schema and image tests (`field_values` is `{}`). It gets its own
 * schema row unless `schemaName` names an existing one.
 */
export async function insertItem(owner: TestUser, schemaName?: string) {
  const { rows: schema } = schemaName
    ? await db().query<{ id: string }>('SELECT id FROM item_type_schemas WHERE name = $1', [
        schemaName,
      ])
    : await db().query<{ id: string }>(
        `INSERT INTO item_type_schemas (created_at, updated_at, name, display_name, plural_name, icon, color)
         VALUES (now(), now(), $1, '{"fr": "Fixture", "en": "Fixture"}', '{"fr": "Fixtures", "en": "Fixtures"}', 'wine', 'slate') RETURNING id`,
        [`fixture-${uid()}`],
      );
  const { rows } = await db().query<{ id: string }>(
    `INSERT INTO items (created_at, updated_at, name, schema_id, user_id, field_values)
     VALUES (now(), now(), 'Fixture item', $1, $2, '{}') RETURNING id`,
    [schema[0].id, owner.id],
  );
  return Number(rows[0].id);
}

/** What `Rating.item` must hold on Rust for an item made by `insertItem`. */
export async function expectedItem(itemId: number) {
  const { rows } = await db().query<{ name: string; schema_id: string; user_id: string }>(
    'SELECT name, schema_id, user_id FROM items WHERE id = $1',
    [itemId],
  );
  const [r] = rows;
  return {
    ID: itemId,
    id: itemId,
    name: r.name,
    schema_id: Number(r.schema_id),
    user_id: Number(r.user_id),
    DeletedAt: null,
  };
}

export const itemFields = [
  {
    key: 'name',
    label: text('Name'),
    field_type: 'text',
    required: true,
    validation: { minLength: 2, maxLength: 20 },
  },
  { key: 'brand', label: text('Brand'), field_type: 'text', group: 'info' },
  { key: 'score', label: text('Score'), field_type: 'number', validation: { min: 0, max: 10 } },
  {
    key: 'kind',
    label: text('Kind'),
    field_type: 'select',
    options: [
      { value: 'soft', label: text('Soft') },
      { value: 'hard', label: text('Hard') },
    ],
  },
  { key: 'organic', label: text('Organic'), field_type: 'checkbox' },
  { key: 'notes', label: text('Notes'), field_type: 'textarea' },
];

export const itemGroups = [{ key: 'info', label: text('Info') }];

/** Creates a schema through the admin API; unique names keep tests independent. */
export async function createSchema(
  admin: TestUser,
  extra: Record<string, unknown> = {},
  fields: unknown[] = itemFields,
) {
  const name = `type-${uid()}`;
  const res = await call('POST', '/admin/schemas', {
    token: admin.token,
    json: {
      name,
      display_name: text('Cheese'),
      plural_name: text('Cheeses'),
      icon: 'wine',
      color: 'butter',
      unique_fields: ['name'],
      groups: itemGroups,
      fields,
      ...extra,
    },
  });
  if (res.status !== 200)
    throw new Error(`createSchema failed: ${res.status} ${JSON.stringify(res.body)}`);
  return name;
}

export async function createItem(user: TestUser, type: string, fields: Record<string, unknown>) {
  const res = await call<Item>('POST', `/api/items/${type}`, { token: user.token, json: fields });
  if (res.status !== 200)
    throw new Error(`createItem failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

export async function createRating(user: TestUser, itemId: number, grade = 4, note = 'note') {
  const res = await call<Rating>('POST', '/api/rating/new', {
    token: user.token,
    json: { grade, note, item_id: itemId },
  });
  if (res.status !== 200)
    throw new Error(`createRating failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

/** Inserts a rating (and optional viewers) straight into the DB. */
export async function insertRating(author: TestUser, itemId: number, viewers: TestUser[] = []) {
  const { rows } = await db().query<{ id: string }>(
    `INSERT INTO ratings (created_at, updated_at, grade, note, user_id, item_id)
     VALUES (now(), now(), 4, 'sql', $1, $2) RETURNING id`,
    [author.id, itemId],
  );
  for (const v of viewers) {
    await db().query('INSERT INTO rating_viewers (rating_id, user_id) VALUES ($1, $2)', [
      rows[0].id,
      v.id,
    ]);
  }
  return Number(rows[0].id);
}
