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
import { rememberedTab, rememberTab } from '../lib/items';
import { HomePage } from './home';

// openapi-fetch captures `fetch` when ./api loads, so the mock goes first (same as privacy.dom.test.tsx).
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn();
  globalThis.fetch = mock;
  return mock;
});
const json = (body: unknown) => Response.json(body);
let calls: string[];
let viewerRatings: unknown[] = [];

beforeEach(() => {
  calls = [];
  viewerRatings = [];
  fetchMock.mockImplementation(async (req: Request) => {
    const { pathname } = new URL(req.url);
    calls.push(pathname);
    if (pathname === '/api/user/me') return json({ ID: 1, display_name: 'Me', email: 'me@x' });
    if (pathname === '/api/schemas') {
      return json({
        schemas: [
          {
            id: 10,
            name: 'cheese',
            display_name: { fr: 'Fromage', en: 'Cheese' },
            is_active: true,
            fields: [],
          },
        ],
      });
    }
    if (pathname === '/api/stats/type/cheese') return json({ total_items: 4, user_rated_count: 1 });
    if (pathname === '/api/rating/viewer/1') return json(viewerRatings);
    return json([]);
  });
});

const renderHome = async () => {
  const root = createRootRoute({ component: HomePage });
  const router = createRouter({
    routeTree: root.addChildren([
      createRoute({ getParentRoute: () => root, path: '/items/$itemType' }),
      createRoute({ getParentRoute: () => root, path: '/my-list' }),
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
};

describe('home hub refresh (HOME-07)', () => {
  it('refetches the schemas, the type stats and the viewer ratings', async () => {
    await renderHome();
    await screen.findByText('1 rated of 4');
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

describe('type tile', () => {
  it('opens My list when something is rated, All otherwise', async () => {
    await renderHome();
    await userEvent.setup().click(await screen.findByRole('link', { name: /Cheese/ }));
    expect(rememberedTab('cheese')).toBe('mine'); // 1 rated of 4
  });

  it('opens All when nothing is rated', async () => {
    const base = fetchMock.getMockImplementation();
    fetchMock.mockImplementation(async (req: Request) =>
      new URL(req.url).pathname === '/api/stats/type/cheese'
        ? json({ total_items: 4, user_rated_count: 0 })
        : base?.(req),
    );
    rememberTab('cheese', 'mine');
    await renderHome();
    await userEvent.setup().click(await screen.findByRole('link', { name: /Cheese/ }));
    expect(rememberedTab('cheese')).toBe('all');
  });
});

describe('recent activity', () => {
  it('marks my rating as mine and a shared one with its sender', async () => {
    const rating = (
      ID: number,
      user_id: number,
      name: string,
      grade: number,
      display_name: string,
    ) => ({
      ID,
      user_id,
      item_id: ID,
      grade,
      UpdatedAt: `2026-01-0${ID}T10:00:00Z`,
      item: { name, schema_id: 10 },
      user: { display_name, email: '' },
    });
    viewerRatings = [rating(1, 1, 'Brie', 4, 'Me'), rating(2, 2, 'Comté', 5, 'Ana')];
    await renderHome();
    expect(await screen.findByText('Comté')).toBeTruthy();
    expect(screen.getAllByText('Shared by Ana')).toHaveLength(1);
    expect(screen.getAllByText(/Your rating/)).toHaveLength(1);
    expect(screen.getByText('Brie')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'See all of my list' }).getAttribute('href')).toBe(
      '/my-list',
    );
  });

  it('has no See all without an own rating', async () => {
    viewerRatings = [
      {
        ID: 2,
        user_id: 2,
        item_id: 2,
        grade: 5,
        UpdatedAt: '2026-01-02T10:00:00Z',
        item: { name: 'Comté', schema_id: 10 },
        user: { display_name: 'Ana', email: '' },
      },
    ];
    await renderHome();
    expect(await screen.findByText('Comté')).toBeTruthy();
    expect(screen.queryByText('See all of my list')).toBeNull();
  });
});
