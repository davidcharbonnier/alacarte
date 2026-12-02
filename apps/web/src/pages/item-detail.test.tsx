import type { components } from '@alacarte/api-client';
import { createI18n } from '@alacarte/i18n';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { ItemDetail } from './item-detail';

async function html(ui: ReactElement, lng: 'en' | 'fr' = 'en') {
  const root = createRootRoute({ component: () => ui });
  const router = createRouter({
    routeTree: root.addChildren([createRoute({ getParentRoute: () => root, path: '/x' })]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await router.load();
  return renderToString(
    <I18nextProvider i18n={createI18n(lng)}>
      <RouterProvider router={router} />
    </I18nextProvider>,
  );
}

type Schema = components['schemas']['SchemaSummary'];
const field = (key: string, order: number, field_type: string, display: object = {}) => ({
  key,
  label: key.toUpperCase(),
  field_type,
  required: false,
  order,
  options: [],
  validation: [],
  display,
});
const schema = {
  id: 1,
  name: 'wine',
  display_name: 'Wine',
  plural_name: 'Wines',
  icon: 'WineBar',
  color: '#9C27B0',
  is_active: true,
  unique_fields: [],
  fields: [
    field('name', 0, 'text'),
    field('kind', 1, 'text', { badge: true }),
    field('vintage', 2, 'number'),
    field('organic', 3, 'checkbox'),
    field('bio', 4, 'checkbox'),
    field('empty', 5, 'text'),
    field('description', 6, 'textarea'),
  ],
} as Schema;
const item = {
  id: 7,
  name: 'Chianti',
  schema_type: 'wine',
  user_id: 1,
  created_at: '',
  updated_at: '',
  image_url: 'https://img.test/a.jpg',
  // The API sends every field with a value as a top-level key.
  kind: 'Red',
  vintage: 2019,
  organic: true,
  bio: false,
  empty: '',
  description: '  Dry and fruity ',
} as components['schemas']['ItemOut'];
const rating = (ID: number, user_id: number, display_name: string, note: string, grade = 3.5) =>
  ({
    ID,
    user_id,
    item_id: 7,
    grade,
    note,
    user: { display_name },
  }) as components['schemas']['Rating'];

const view = (props: Partial<Parameters<typeof ItemDetail>[0]> = {}) =>
  html(
    <ItemDetail
      item={item}
      schema={schema}
      userId={1}
      stats={{ item_id: 7, average_rating: 4.25, total_ratings: 2 }}
      ratings={{ mine: undefined, others: [] }}
      {...props}
    />,
  );

describe('ItemDetail fields (DET-04..06, D-25)', () => {
  it('shows rows in schema order, skipping empty values, the badge field and the description row', async () => {
    const out = await view();
    expect(out.indexOf('VINTAGE')).toBeLessThan(out.indexOf('ORGANIC'));
    expect(out).toContain('2019');
    expect(out).not.toContain('EMPTY');
    expect(out).not.toContain('>KIND<');
    expect(out).toContain('Red'); // the badge
  });
  it('renders checkbox values as localized Yes / No, never true / false', async () => {
    const out = await view();
    expect(out).toContain('Yes');
    expect(out).toContain('No');
    expect(out).not.toContain('>true<');
    expect(out).not.toContain('>false<');
    expect(
      await html(
        <ItemDetail item={item} schema={schema} userId={1} ratings={{ others: [] }} />,
        'fr',
      ),
    ).toContain('Oui');
  });
  it('puts the image before the description, both after the fields', async () => {
    const out = await view();
    expect(out.indexOf('ORGANIC')).toBeLessThan(out.indexOf('src="https://img.test/a.jpg"'));
    expect(out.indexOf('src="https://img.test/a.jpg"')).toBeLessThan(out.indexOf('Dry and fruity'));
  });
  it('shows no image and no description block when absent', async () => {
    const out = await view({
      item: {
        id: 7,
        name: 'Chianti',
        user_id: 1,
        kind: 'Red',
        image_url: null,
      } as unknown as typeof item,
    });
    expect(out).not.toContain('<img');
    expect(out).not.toContain('Description');
  });
});

describe('ItemDetail edit button (D-09)', () => {
  it('is shown to the owner only, linking to the edit route', async () => {
    expect(await view({ userId: 1 })).toContain('href="/items/wine/edit/7"');
    expect(await view({ userId: 2 })).not.toContain('/edit/');
  });
});

describe('ItemDetail cards (DET-07..09)', () => {
  it('shows the community average and count', async () => {
    const out = await view();
    expect(out).toContain('Average: 4.3 / 5.0');
    expect(out).toContain('2 ratings');
  });
  it('shows a spinner instead of the empty message while the stats load', async () => {
    const out = await view({ stats: undefined, statsLoading: true });
    expect(out).toContain('role="status"');
    expect(out).not.toContain('No Ratings Yet');
  });
  it('invites the first rating when nobody rated or the stats failed', async () => {
    const out = await view({ stats: undefined });
    expect(out).toContain('No Ratings Yet');
    expect(out).toContain('Be the first to rate Chianti');
  });
  it('shows my rating with note and the edit link', async () => {
    const out = await view({
      ratings: { mine: { ...rating(9, 1, 'Me', 'Loved it', 4) }, others: [] },
    });
    expect(out).toContain('Loved it');
    expect(out).toContain('4.0');
    expect(out).toContain('href="/rating/edit/9"');
  });
  it('shows no-notes text in italics when my note is empty', async () => {
    const out = await view({ ratings: { mine: rating(9, 1, 'Me', ''), others: [] } });
    expect(out).toContain('No notes added');
    expect(out).toContain('italic');
  });
  it('links to the rating create stub when not rated', async () => {
    const out = await view();
    expect(out).toContain('You haven&#x27;t rated Chianti yet');
    expect(out).toContain('href="/rating/create/wine/7"');
    expect(out).toContain('Rate this Wine');
  });
  it('lists recommendations with the author, falling back to anonymous', async () => {
    const out = await view({
      ratings: { others: [rating(2, 2, 'Ana Lopez', 'Great'), rating(3, 3, '  ', '')] },
    });
    expect(out).toContain('Ana Lopez');
    expect(out).toContain('>AL<');
    expect(out).toContain('Great');
    expect(out).toContain('Anonymous User');
  });
  it('shows the empty recommendations message', async () => {
    const out = await view();
    expect(out).toContain('No Recommendations');
    expect(out).toContain('with you yet');
  });
});
