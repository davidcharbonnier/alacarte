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
import { ItemCard, MyListBadges, StatsBadge } from './item-card';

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

const field = (key: string, order: number, display: object, field_type = 'text') => ({
  key,
  label: { fr: key, en: key },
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
  display_name: { fr: 'Wine', en: 'Wine' },
  groups: [],
  plural_name: { fr: 'Wines', en: 'Wines' },
  icon: 'wine',
  color: 'claret',
  is_active: true,
  unique_fields: [],
  fields: [
    field('name', 0, {}),
    field('kind', 1, { badge: true }),
    field('region', 2, { secondary: true }),
  ],
} as components['schemas']['SchemaSummary'];
const item = {
  id: 7,
  name: 'Chianti',
  schema_type: 'wine',
  user_id: 1,
  created_at: '',
  updated_at: '',
  image_url: null,
  field_values: { kind: 'Red', region: 'Tuscany' },
} as components['schemas']['ItemOut'];

describe('StatsBadge (LIST-09)', () => {
  it('shows average and count in the community colour', async () => {
    const out = await html(
      <StatsBadge itemId={7} stats={{ average_rating: 4.5, total_ratings: 2 }} />,
    );
    expect(out).toContain('4.5 (2)');
    expect(out).toContain('text-community');
  });
  it('uses the French decimal comma (I18N-09)', async () => {
    const out = await html(
      <StatsBadge itemId={7} stats={{ average_rating: 4.5, total_ratings: 2 }} />,
      'fr',
    );
    expect(out).toContain('4,5 (2)');
  });
  it.each([
    ['loading or failed', undefined],
    ['nobody rated', { average_rating: 0, total_ratings: 0 }],
  ])('shows a grey 0 when %s', async (_name, stats) => {
    const out = await html(<StatsBadge itemId={7} stats={stats} />);
    expect(out).toContain('>0<');
    expect(out).toContain('text-muted-foreground');
    expect(out).not.toContain('text-community');
  });
});

describe('ItemCard (LIST-08)', () => {
  it('shows title, badge field, subtitle, placeholder icon and the detail link', async () => {
    const out = await html(<ItemCard item={item} schema={schema} aside={<i>aside</i>} />);
    expect(out).toContain('Chianti');
    expect(out).toContain('Red');
    expect(out).toContain('Tuscany');
    expect(out).toContain('--type-light:#8C2443');
    expect(out).toContain('aside');
    expect(out).toContain('href="/items/wine/7"');
    expect(out).not.toContain('<img');
  });
  it('shows the image when the item has one', async () => {
    const out = await html(
      <ItemCard item={{ ...item, image_url: 'https://img.test/a.jpg' }} schema={schema} />,
    );
    expect(out).toContain('src="https://img.test/a.jpg"');
  });
});

describe('MyListBadges (LIST-10)', () => {
  it('shows the own grade in the personal colour and the recommendation count in green', async () => {
    const out = await html(
      <MyListBadges badges={{ personal: { grade: 4 }, recommendation: { count: 2 } }} />,
    );
    expect(out).toContain('4.0');
    expect(out).toContain('text-personal');
    expect(out).toContain('>2<');
    expect(out).toContain('text-recommendation');
  });
  it('uses the French decimal comma and a singular tooltip for one recommendation (I18N-09)', async () => {
    const out = await html(
      <MyListBadges badges={{ personal: { grade: 4.5 }, recommendation: { count: 1 } }} />,
      'fr',
    );
    expect(out).toContain('4,5');
    expect(out).toContain(`title="1 recommandation d&#x27;ami"`);
  });
  it('shows only the badge that applies', async () => {
    const out = await html(<MyListBadges badges={{ recommendation: { count: 1 } }} />);
    expect(out).not.toContain('text-personal');
    expect(out).toContain('text-recommendation');
  });
});
