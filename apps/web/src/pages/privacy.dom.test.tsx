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
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrivacyPage } from './privacy';

// Same as components/share-dialog.dom.test.tsx: openapi-fetch captures `fetch` when ./api loads, so the mock goes first.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn();
  globalThis.fetch = mock;
  return mock;
});
const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  loading: vi.fn(() => 'toast-1'),
}));
vi.mock('../lib/toast', () => ({ notify: toast }));

const user = (ID: number, display_name: string) => ({
  ID,
  display_name,
  full_name: '',
  avatar: '',
});
const rating = (ID: number, name: string, schema_id: number, viewers: object[], user_id = 1) => ({
  ID,
  user_id,
  item_id: ID + 100,
  grade: 4.5,
  note: '',
  item: { id: ID + 100, name, schema_id },
  viewers,
});
const ratings = () => [
  rating(1, 'Comté', 10, [user(1, 'Me'), user(2, 'Bob')]),
  rating(2, 'Aubrac', 10, [user(2, 'Bob'), user(3, 'amy')]),
  rating(3, 'Gin', 20, [user(3, 'amy')]),
  rating(4, 'Private', 10, [user(1, 'Me')]),
  rating(5, 'Theirs', 10, [user(1, 'Me')], 9),
];

let me: { ID: number; discoverable: boolean };
let viewerRatings: unknown[] | 'error';
let calls: string[];
let patch: Response | undefined;
let put: Response | Promise<Response> | undefined;
const json = (body: unknown, status = 200) => Response.json(body, { status });

beforeEach(() => {
  vi.clearAllMocks();
  calls = [];
  patch = undefined;
  put = undefined;
  me = { ID: 1, discoverable: false };
  viewerRatings = ratings();
  fetchMock.mockImplementation(async (req: Request) => {
    const { pathname } = new URL(req.url);
    calls.push(`${req.method} ${pathname}`);
    if (req.method === 'PATCH') {
      return patch ?? json({ user: { ...me, discoverable: (await req.json()).discoverable } });
    }
    if (req.method === 'PUT') return put ?? json({ message: 'ok', ratings_affected: 2 });
    if (pathname === '/api/user/me') return json(me);
    if (pathname === '/api/rating/viewer/1') {
      return viewerRatings === 'error' ? json({ error: 'pq: boom' }, 500) : json(viewerRatings);
    }
    if (pathname === '/api/schemas') {
      const s = (id: number, name: string, display_name: string) => ({
        id,
        name,
        display_name: { fr: display_name, en: display_name },
        is_active: true,
        fields: [],
      });
      return json({ schemas: [s(10, 'cheese', 'Cheese'), s(20, 'gin', 'Gin')] });
    }
    // Nobody is discoverable: the recipients must still be listed from the ratings.
    return json({ previous_connections: [], discoverable: [] });
  });
});

async function mount() {
  const root = createRootRoute({ component: PrivacyPage });
  const router = createRouter({
    routeTree: root.addChildren([createRoute({ getParentRoute: () => root, path: '/settings' })]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await router.load();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <I18nextProvider i18n={createI18n('en')}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </I18nextProvider>,
  );
  return { u: userEvent.setup(), queryClient };
}
const ready = () => screen.findByText('Privacy Overview');
const manage = (name: string) =>
  screen.getByRole('button', { name: `Manage sharing for this rating: ${name}` });
const bulk = (name: RegExp) => screen.getByRole('button', { name });
const writes = () => calls.filter((c) => c.startsWith('PUT') || c.startsWith('PATCH'));

describe('privacy page (PRIV-01..10)', () => {
  it('summarises own shared ratings and recipients by id (PRIV-02)', async () => {
    await mount();
    await ready();
    expect(screen.getByText('3 shared ratings')).toBeInTheDocument();
    expect(screen.getByText('2 recipients')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument();
  });

  it('shows a spinner, then a retryable error without server text', async () => {
    viewerRatings = 'error';
    const { u } = await mount();
    expect(await screen.findByText('Failed to load your ratings')).toBeInTheDocument();
    expect(screen.queryByText(/boom/)).not.toBeInTheDocument();
    viewerRatings = ratings();
    await u.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await ready()).toBeInTheDocument();
  });

  it('keeps the page when a refresh fails after the data was loaded', async () => {
    const { u } = await mount();
    await ready();
    viewerRatings = 'error';
    await u.click(bulk(/Make All Ratings Private/));
    await u.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Make All Ratings Private',
      }),
    );
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    await waitFor(() =>
      expect(calls.filter((c) => c === 'GET /api/rating/viewer/1').length).toBeGreaterThan(1),
    );
    expect(screen.queryByText('Failed to load your ratings')).not.toBeInTheDocument();
    expect(screen.getByText('Privacy Overview')).toBeInTheDocument();
  });

  it('moves the switch only after the PATCH succeeds, with a toast (PRIV-03)', async () => {
    const { u } = await mount();
    await ready();
    const sw = screen.getByRole('switch', { name: 'Discoverable for Sharing' });
    expect(sw).not.toBeChecked();
    await u.click(sw);
    await waitFor(() => expect(sw).toBeChecked());
    expect(calls).toContain('PATCH /api/user/me');
    expect(toast.success).toHaveBeenCalledWith('You are now discoverable for sharing');
  });

  it('keeps the switch and shows the server-error message when the PATCH fails (PRIV-03)', async () => {
    patch = json({ error: 'pq: boom' }, 500);
    const { u } = await mount();
    await ready();
    const sw = screen.getByRole('switch', { name: 'Discoverable for Sharing' });
    await u.click(sw);
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Server error occurred. Please try again later.'),
    );
    expect(sw).not.toBeChecked();
    expect(JSON.stringify(toast.error.mock.calls)).not.toContain('boom');
  });

  it('makes all ratings private only after the confirmation (PRIV-05)', async () => {
    const { u, queryClient } = await mount();
    await ready();
    const spy = vi.spyOn(queryClient, 'invalidateQueries');
    await u.click(bulk(/Make All Ratings Private/));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/all 3 of your shared ratings/)).toBeInTheDocument();
    expect(writes()).toEqual([]);
    await u.click(within(dialog).getByRole('button', { name: 'Make All Ratings Private' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('All ratings are now private', 'toast-1'),
    );
    expect(toast.loading).toHaveBeenCalledWith('Making ratings private...');
    expect(writes()).toEqual(['PUT /api/rating/bulk/private']);
    expect(spy.mock.calls.map(([f]) => f?.queryKey?.[1])).toEqual(
      expect.arrayContaining(['/api/rating/viewer/{id}', '/api/users/shareable']),
    );
  });

  it('keeps the bulk rows as buttons, disabled and busy, while a bulk call runs', async () => {
    put = new Promise(() => {});
    const { u } = await mount();
    await ready();
    await u.click(bulk(/Make All Ratings Private/));
    await u.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Make All Ratings Private',
      }),
    );
    await waitFor(() => expect(bulk(/Make All Ratings Private/)).toBeDisabled());
    expect(bulk(/Make All Ratings Private/)).toHaveAttribute('aria-busy', 'true');
    expect(bulk(/Remove Person from All Shares/)).toBeDisabled();
    expect(manage('Comté')).toBeDisabled();
  });

  it('keeps the failure toast free of server text (PRIV-05)', async () => {
    put = json({ error: 'pq: boom' }, 500);
    const { u } = await mount();
    await ready();
    await u.click(bulk(/Make All Ratings Private/));
    await u.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Make All Ratings Private',
      }),
    );
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Server error occurred. Please try again later.',
        'toast-1',
      ),
    );
    expect(JSON.stringify(toast.error.mock.calls)).not.toContain('boom');
  });

  it('removes a recipient from every share, listed from the ratings (PRIV-06)', async () => {
    const { u } = await mount();
    await ready();
    await u.click(bulk(/Remove Person from All Shares/));
    const list = await screen.findByRole('dialog');
    expect(
      within(list)
        .getAllByRole('button', { name: /^(amy|Bob)$/ })
        .map((b) => b.ariaLabel),
    ).toEqual(['amy', 'Bob']);
    expect(within(list).getAllByText('2 shared ratings')).toHaveLength(2);
    await u.click(within(list).getByRole('button', { name: 'Bob' }));
    const confirm = await screen.findByRole('alertdialog');
    expect(within(confirm).getByText(/Bob/)).toBeInTheDocument();
    expect(writes()).toEqual([]);
    await u.click(within(confirm).getByRole('button', { name: 'Remove User' }));
    await waitFor(() => expect(writes()).toEqual(['PUT /api/rating/bulk/unshare/2']));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(toast.loading).toHaveBeenCalled();
  });

  it('shows the server-error message when removing a person fails (PRIV-06)', async () => {
    put = json({ error: 'pq: boom' }, 500);
    const { u } = await mount();
    await ready();
    await u.click(bulk(/Remove Person from All Shares/));
    await u.click(await screen.findByRole('button', { name: 'Bob' }));
    await u.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove User' }),
    );
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Server error occurred. Please try again later.',
        'toast-1',
      ),
    );
  });

  it('lists shared ratings by item name from the rating item, no item fetch (PRIV-07/08)', async () => {
    await mount();
    await ready();
    expect(manage('Aubrac')).toBeInTheDocument();
    expect(screen.getByText('Shared with 2 people')).toBeInTheDocument();
    expect(screen.queryByText('Private')).not.toBeInTheDocument();
    expect(screen.queryByText('Theirs')).not.toBeInTheDocument();
    expect(calls.some((c) => c.includes('/api/items'))).toBe(false);
  });

  it('filters by item type with counts, only with two shared types (PRIV-07)', async () => {
    const { u } = await mount();
    await ready();
    expect(screen.getByRole('button', { name: 'All (3)' })).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Gin (1)' }));
    expect(
      screen.queryByRole('button', { name: /Manage sharing for this rating: Comté/ }),
    ).not.toBeInTheDocument();
    expect(manage('Gin')).toBeInTheDocument();
  });

  it('has no type chips when only one type is shared (PRIV-07)', async () => {
    viewerRatings = [rating(1, 'Comté', 10, [user(1, 'Me'), user(2, 'Bob')])];
    await mount();
    await ready();
    expect(screen.queryByRole('button', { name: /^All/ })).not.toBeInTheDocument();
  });

  it('opens the share dialog with a viewer absent from the shareable users (#148)', async () => {
    const { u } = await mount();
    await ready();
    await u.click(manage('Comté'));
    expect(await screen.findByRole('dialog', { name: 'Share Rating With' })).toBeInTheDocument();
    expect(await screen.findByRole('checkbox', { name: 'Bob' })).toBeChecked();
  });

  it('shows the empty state and no bulk or per-rating section without shares (PRIV-04/09)', async () => {
    viewerRatings = [rating(4, 'Private', 10, [user(1, 'Me')])];
    await mount();
    expect(await screen.findByText('No Shared Ratings Yet')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Make All Ratings Private/ }),
    ).not.toBeInTheDocument();
  });
});
