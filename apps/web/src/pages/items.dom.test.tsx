// @vitest-environment jsdom
import '../test/dom';
import { createI18n } from '@alacarte/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { expect, it, vi } from 'vitest';
import { ItemListPage } from './items';

// openapi-fetch captures `fetch` when ./api loads, so the mock goes first (same as privacy.dom.test.tsx).
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn();
  globalThis.fetch = mock;
  return mock;
});
// A transport failure would start the real health probe.
vi.mock('../lib/connection', () => ({ connection: { transportError: vi.fn() } }));

it('drops a filter on an option renamed while the list was open (#313)', async () => {
  let slug = 'Soft'; // what the server calls the option
  const text = (value: string) => ({ fr: value, en: value });
  const schema = () => ({
    name: 'cheese',
    display_name: text('Cheese'),
    icon: 'pizza',
    color: 'butter',
    is_active: true,
    fields: [
      {
        key: 'type',
        label: text('Type'),
        field_type: 'select',
        order: 1,
        required: false,
        options: [{ value: slug, label: text('Soft cheese') }],
        display: {},
      },
    ],
  });
  const requested: (string | null)[] = [];
  let schemaReads = 0;
  fetchMock.mockImplementation(async (req: Request) => {
    const { pathname, searchParams } = new URL(req.url);
    if (pathname === '/api/schemas') {
      schemaReads++;
      return Response.json({ schemas: [schema()] });
    }
    if (pathname === '/api/items/cheese') {
      const filter = searchParams.get('filter[type]');
      requested.push(filter);
      const items =
        filter && filter !== slug ? [] : [{ id: 1, name: 'Brie', field_values: { type: slug } }];
      return Response.json({ items, page: 1, per_page: 20, total: items.length, total_pages: 1 });
    }
    if (pathname === '/api/user/me') return Response.json({ ID: 1 });
    return Response.json([]);
  });
  const root = createRootRoute({ component: () => <ItemListPage itemType="cheese" /> });
  const router = createRouter({
    routeTree: root.addChildren([
      createRoute({ getParentRoute: () => root, path: '/browse' }),
      createRoute({ getParentRoute: () => root, path: '/items/$itemType' }),
    ]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await router.load();
  render(
    <I18nextProvider i18n={createI18n('en')}>
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <RouterProvider router={router} />
      </QueryClientProvider>
    </I18nextProvider>,
  );
  const u = userEvent.setup();
  await screen.findByText('Brie');

  slug = 'soft_cheese';
  await u.click(screen.getByRole('button', { name: /Show filters/i }));
  await u.click(screen.getByRole('button', { name: 'Type' }));
  await u.click(await screen.findByRole('button', { name: 'Soft cheese' }));

  await vi.waitFor(() => expect(schemaReads).toBe(2));
  expect(await screen.findByText('Brie')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Type' })).toHaveAttribute('aria-pressed', 'false');
  expect(requested).toEqual([null, 'Soft']);
});
