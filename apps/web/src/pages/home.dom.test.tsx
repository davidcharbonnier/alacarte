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
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HomePage } from './home';

// openapi-fetch captures `fetch` when ./api loads, so the mock goes first (same as privacy.dom.test.tsx).
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn();
  globalThis.fetch = mock;
  return mock;
});
const json = (body: unknown) => Response.json(body);
let calls: string[];

beforeEach(() => {
  calls = [];
  fetchMock.mockImplementation(async (req: Request) => {
    const { pathname } = new URL(req.url);
    calls.push(pathname);
    if (pathname === '/api/user/me') return json({ ID: 1, display_name: 'Me', email: 'me@x' });
    if (pathname === '/api/schemas') {
      return json({
        schemas: [{ id: 10, name: 'cheese', display_name: 'Cheese', is_active: true, fields: [] }],
      });
    }
    if (pathname === '/api/stats/type/cheese') return json({ total_items: 4, user_rated_count: 1 });
    return json([]);
  });
});

describe('home hub refresh (HOME-07)', () => {
  it('refetches the schemas, the type stats and the viewer ratings', async () => {
    const root = createRootRoute({ component: HomePage });
    const router = createRouter({
      routeTree: root.addChildren([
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
    await screen.findByText('4 items available');
    const refresh = screen.getByRole('button', { name: 'Refresh' });
    await waitFor(() => expect(refresh).toBeEnabled());
    expect(calls).toContain('/api/rating/viewer/1');
    calls.length = 0;
    await userEvent.setup().click(refresh);
    await waitFor(() =>
      expect(calls.sort()).toEqual([
        '/api/rating/viewer/1',
        '/api/schemas',
        '/api/stats/type/cheese',
      ]),
    );
  });
});
