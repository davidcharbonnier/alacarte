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
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MyListPage } from './my-list';
import { SearchPage } from './search';

// openapi-fetch captures `fetch` when ./api loads, so the mock goes first (same as privacy.dom.test.tsx).
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn();
  globalThis.fetch = mock;
  return mock;
});
let urls: URL[];
let entries: unknown[];
let secondPage: unknown[];
let nearEnd: () => void;

const entry = (id: number, name: string, type: string, en: string) => ({
  type: {
    name: type,
    display_name: { fr: en, en },
    plural_name: { fr: en, en },
    icon: 'pizza',
    color: 'butter',
  },
  item: { id, name, schema_type: type, image_url: null, field_values: {} },
  rating: { id, grade: 4.5, note: '', created_at: '', updated_at: '' },
});

beforeEach(() => {
  urls = [];
  secondPage = [];
  entries = [entry(1, 'Brie', 'cheese', 'Cheese'), entry(2, 'Brisk', 'gin', 'Gin')];
  // jsdom has neither.
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(onEntries: (e: { isIntersecting: boolean }[]) => void) {
        nearEnd = () => onEntries([{ isIntersecting: true }]);
      }
      observe() {}
      disconnect() {}
    },
  );
  fetchMock.mockImplementation(async (req: Request) => {
    const url = new URL(req.url);
    urls.push(url);
    if (url.pathname === '/api/me/items' || url.pathname === '/api/search') {
      const page = Number(url.searchParams.get('page') ?? 1);
      return Response.json({
        items: page === 1 ? entries : secondPage,
        total: entries.length,
        page,
        per_page: 20,
        total_pages: secondPage.length ? 2 : 1,
      });
    }
    if (url.pathname === '/api/schemas') return Response.json({ schemas: [] });
    return Response.json({ total_ratings: 0, average_rating: 0 });
  });
});

async function show(ui: ReactElement) {
  const root = createRootRoute({ component: () => ui });
  const router = createRouter({
    routeTree: root.addChildren([createRoute({ getParentRoute: () => root, path: '/x' })]),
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
}

const hrefs = () => screen.getAllByRole('link').map((a) => a.getAttribute('href'));
const searches = () => urls.filter((u) => u.pathname === '/api/search');

describe('My list', () => {
  it('lists rated items of every type from /api/me/items, with type and own grade', async () => {
    await show(<MyListPage />);
    expect(await screen.findByText('Brie')).toBeTruthy();
    expect(screen.getByText('Cheese')).toBeTruthy();
    expect(screen.getByText('Gin')).toBeTruthy();
    expect(screen.getAllByText('4.5')).toHaveLength(2);
    expect(hrefs()).toEqual(expect.arrayContaining(['/items/cheese/1', '/items/gin/2']));
  });

  it('loads the next page near the end, showing a shifted item once', async () => {
    secondPage = [entry(2, 'Brisk', 'gin', 'Gin'), entry(3, 'Rioja', 'wine', 'Wine')];
    await show(<MyListPage />);
    await screen.findByText('Brie');
    await act(async () => nearEnd());
    expect(await screen.findByText('Rioja')).toBeTruthy();
    expect(screen.getAllByText('Brisk')).toHaveLength(1);
    expect(urls.map((u) => u.searchParams.get('page'))).toContain('2');
  });

  it('invites to rate when the list is empty', async () => {
    entries = [];
    await show(<MyListPage />);
    expect(await screen.findByText('Your list is empty')).toBeTruthy();
  });
});

describe('search', () => {
  it('sends nothing while the box is blank', async () => {
    await show(<SearchPage onQuery={() => {}} />);
    await userEvent.setup().type(screen.getByRole('searchbox'), '   ');
    await new Promise((r) => setTimeout(r, 400));
    expect(searches()).toEqual([]);
  });

  it('searches every type with the debounced text and reports it for the URL', async () => {
    const onQuery = vi.fn();
    await show(<SearchPage onQuery={onQuery} />);
    await userEvent.setup().type(screen.getByRole('searchbox'), 'bri ');
    expect(await screen.findByText('Brisk')).toBeTruthy();
    expect(searches().map((u) => u.searchParams.get('q'))).toEqual(['bri']);
    expect(onQuery).toHaveBeenLastCalledWith('bri');
    expect(hrefs()).toEqual(expect.arrayContaining(['/items/cheese/1', '/items/gin/2']));
  });

  it('starts from the URL query and clears back to the prompt', async () => {
    entries = [];
    await show(<SearchPage initialQuery="zz" onQuery={() => {}} />);
    expect(await screen.findByText('No results found')).toBeTruthy();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Clear search' }));
    await waitFor(() => expect(screen.queryByText('No results found')).toBeNull());
    expect(searches()).toHaveLength(1);
  });
});
