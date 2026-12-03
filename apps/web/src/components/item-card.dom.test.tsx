// @vitest-environment jsdom
import '../test/dom';
import type { components } from '@alacarte/api-client';
import { createI18n } from '@alacarte/i18n';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { fireEvent, render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { ItemCard } from './item-card';

const schema = {
  id: 1,
  name: 'wine',
  display_name: 'Wine',
  plural_name: 'Wines',
  icon: 'WineBar',
  color: '#9C27B0',
  is_active: true,
  unique_fields: [],
  fields: [],
} as unknown as components['schemas']['SchemaSummary'];
const item = (image_url: string | null) =>
  ({
    id: 7,
    name: 'Chianti',
    schema_type: 'wine',
    user_id: 1,
    created_at: '',
    updated_at: '',
    image_url,
    field_values: {},
  }) as components['schemas']['ItemOut'];

async function show(it: components['schemas']['ItemOut']) {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <ItemCard item={it} schema={schema} /> }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await router.load();
  return render(
    <I18nextProvider i18n={createI18n('en')}>
      <RouterProvider router={router} />
    </I18nextProvider>,
  );
}
const img = (c: HTMLElement) => c.querySelector('img');
const icon = (c: HTMLElement) => c.querySelector('svg[aria-hidden="true"]');

describe('ItemCard thumbnail (IMG-08)', () => {
  it('keeps the typed icon under the image while it loads', async () => {
    const { container } = await show(item('https://img.test/a.jpg'));
    await screen.findByText('Chianti');
    expect(img(container)).toHaveAttribute('src', 'https://img.test/a.jpg');
    expect(icon(container)).toBeInTheDocument();
  });
  it('falls back to the typed icon when the image fails to load', async () => {
    const { container } = await show(item('https://img.test/broken.jpg'));
    await screen.findByText('Chianti');
    fireEvent.error(img(container) as HTMLImageElement);
    expect(img(container)).toBeNull();
    expect(icon(container)).toBeInTheDocument();
  });
});
