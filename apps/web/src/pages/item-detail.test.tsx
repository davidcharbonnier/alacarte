import type { components } from '@alacarte/api-client';
import { createI18n } from '@alacarte/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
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
import { describe, expect, it, vi } from 'vitest';
import { ItemDetail, ItemDetailPage } from './item-detail';

// Hook results for the ItemDetailPage state-switch tests; ItemDetail tests ignore them.
const hooks = vi.hoisted(() => ({
  schemas: {} as object,
  item: {} as object,
  stats: {} as object,
  viewer: {} as object,
  me: {} as object,
}));
vi.mock('../lib/schemas', async (orig) => ({
  ...(await orig<object>()),
  useSchemas: () => hooks.schemas,
}));
vi.mock('../lib/items', async (orig) => ({
  ...(await orig<object>()),
  useItem: () => hooks.item,
}));
vi.mock('../lib/ratings', async (orig) => ({
  ...(await orig<object>()),
  useCommunityStats: () => hooks.stats,
  useViewerRatings: () => hooks.viewer,
  useRatingMutations: () => ({ remove: { mutateAsync: vi.fn() } }),
}));
vi.mock('../lib/api', async (orig) => {
  const api = await orig<{ $api: object }>();
  return { ...api, $api: { ...api.$api, useQuery: () => hooks.me } };
});

async function html(ui: ReactElement, lng: 'en' | 'fr' = 'en') {
  const root = createRootRoute({ component: () => ui });
  const router = createRouter({
    routeTree: root.addChildren([createRoute({ getParentRoute: () => root, path: '/x' })]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await router.load();
  return renderToString(
    <I18nextProvider i18n={createI18n(lng)}>
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>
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
  field_values: {},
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
      onDeleteRating={async () => {}}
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
        <ItemDetail
          item={item}
          schema={schema}
          userId={1}
          ratings={{ others: [] }}
          onDeleteRating={async () => {}}
        />,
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
  it('offers edit, share and delete on my rating', async () => {
    const out = await view({ ratings: { mine: rating(9, 1, 'Me', 'x'), others: [] } });
    expect(out).toContain('aria-label="Edit Rating"');
    const button = (label: string) =>
      out.match(new RegExp(`<button[^>]*aria-label="${label}"`))?.[0];
    expect(button('Share Rating')).toBeDefined();
    expect(button('Share Rating')).not.toContain('disabled=""');
    expect(button('Delete Rating')).toBeDefined();
    expect(button('Delete Rating')).not.toContain('disabled=""');
  });
  it('has no rating actions beyond the create button when not rated', async () => {
    const out = await view();
    expect(out).not.toContain('Delete Rating');
    expect(out).not.toContain('Share Rating');
  });
  it('links to the rating create route when not rated', async () => {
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

describe('ItemDetailPage states (DET-01, DET-11)', () => {
  const ok = { isError: false, isFetching: false, isPending: false, refetch: vi.fn() };
  const load = (over: Partial<typeof hooks> = {}) => {
    Object.assign(hooks, {
      schemas: { ...ok, data: { schemas: [schema] } },
      item: { ...ok, data: item, error: null },
      stats: { ...ok, data: undefined },
      viewer: { ...ok, data: [] },
      me: { ...ok, data: { ID: 1, display_name: 'Me', full_name: '', avatar: '' } },
      ...over,
    });
    return html(
      <QueryClientProvider client={new QueryClient()}>
        <ItemDetailPage itemType="wine" itemId="7" />
      </QueryClientProvider>,
    );
  };
  it('shows a spinner while the item loads', async () => {
    const out = await load({ item: { ...ok, data: undefined, error: null, isPending: true } });
    expect(out).toContain('role="status"');
    expect(out).not.toContain('Chianti');
    expect(out).not.toContain('aria-label="Me"'); // BAR-04: no avatar menu while loading
  });
  it('shows not found for a 404 or an inactive type, never a spinner', async () => {
    const missing = await load({ item: { ...ok, data: undefined, error: { status: 404 } } });
    expect(missing).toContain('Item Not Found');
    expect(missing).not.toContain('role="status"');
    const inactive = await load({
      schemas: { ...ok, data: { schemas: [{ ...schema, is_active: false }] } },
    });
    expect(inactive).toContain('Item Not Found');
  });
  it('shows the retry panel for a failure with no data, and keeps the page when data exists', async () => {
    const failed = await load({
      item: { ...ok, data: undefined, isError: true, error: { status: 500 } },
    });
    expect(failed).toContain('Failed to load item');
    expect(failed).toContain('Retry');
    const refetchFailed = await load({ item: { ...ok, data: item, isError: true, error: {} } });
    expect(refetchFailed).not.toContain('Failed to load item');
    expect(refetchFailed).toContain('Chianti');
  });
  it('shows the content once everything is loaded', async () => {
    const out = await load();
    expect(out).toContain('Chianti');
    expect(out).toContain('My Rating');
    expect(out).toContain('aria-label="Me"'); // the avatar menu is back
  });
});
