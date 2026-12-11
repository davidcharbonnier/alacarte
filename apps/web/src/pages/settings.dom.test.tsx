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
import { SettingsPage } from './settings';

// openapi-fetch captures `fetch` when ./api loads, so the mock goes first (same as privacy.dom.test.tsx).
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn();
  globalThis.fetch = mock;
  return mock;
});
const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('../lib/toast', () => ({ notify }));
// A transport failure would start the real health probe.
vi.mock('../lib/connection', () => ({ connection: { transportError: vi.fn() } }));

const t = createI18n('en').t.bind(createI18n('en'));
const json = (body: unknown, status = 200) => Response.json(body, { status });
const me = { ID: 1, display_name: 'Ann', email: 'ann@example.com', avatar: '' };
let write: () => Response | Promise<Response>; // PATCH and DELETE of /api/user/me

beforeEach(() => {
  vi.clearAllMocks();
  fetchMock.mockImplementation(async (req: Request) => {
    const { pathname } = new URL(req.url);
    if (req.method === 'PATCH' || req.method === 'DELETE') return write();
    if (pathname === '/profile/check-display-name') return json({ available: true });
    return json(me);
  });
});

async function mount() {
  const root = createRootRoute({ component: SettingsPage });
  const router = createRouter({
    routeTree: root.addChildren([
      createRoute({ getParentRoute: () => root, path: '/home' }),
      createRoute({ getParentRoute: () => root, path: '/privacy' }),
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
  return userEvent.setup();
}

const failures = [
  [
    'a timeout',
    () => Promise.reject(new DOMException('timed out', 'TimeoutError')),
    'requestTimeout',
  ],
  [
    'no connection',
    () => Promise.reject(new TypeError('Failed to fetch')),
    'connectionFailedCheckNetwork',
  ],
  ['a server error', () => json({ error: 'pq: boom' }, 500), 'serverError'],
  ['a client error', () => json({ error: 'pq: boom' }, 422), 'own'], // a 4xx keeps the action's own message
] as const;

describe('sign out', () => {
  it('asks before leaving', async () => {
    const u = await mount();
    await u.click(await screen.findByRole('button', { name: /Sign Out/ }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(t('signOutConfirmation'))).toBeInTheDocument();
    await u.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });
});

describe('settings failures (CACHE-06)', () => {
  it.each(failures)('display name: %s shows its message', async (_n, fail, key) => {
    write = fail;
    const u = await mount();
    await u.click(await screen.findByRole('button', { name: 'Edit Display Name' }));
    const input = screen.getByLabelText('Display Name');
    await u.clear(input);
    await u.type(input, 'Anna');
    await screen.findByText(t('displayNameAvailable'), {}, { timeout: 3000 });
    await u.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(notify.error).toHaveBeenCalledWith(
        t(key === 'own' ? 'errorUpdatingDisplayName' : key),
      ),
    );
    expect(JSON.stringify(notify.error.mock.calls)).not.toContain('boom');
  });

  it('display name: a 400 keeps its own message', async () => {
    write = () => json({ error: 'bad' }, 400);
    const u = await mount();
    await u.click(await screen.findByRole('button', { name: 'Edit Display Name' }));
    const input = screen.getByLabelText('Display Name');
    await u.clear(input);
    await u.type(input, 'Anna');
    await screen.findByText(t('displayNameAvailable'), {}, { timeout: 3000 });
    await u.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith(t('invalidDisplayName')));
  });

  it.each(failures)(
    'delete account: %s shows its message and keeps the dialog',
    async (_n, fail, key) => {
      write = fail;
      const u = await mount();
      await u.click(await screen.findByRole('button', { name: /Delete Account/ }));
      const dialog = await screen.findByRole('alertdialog');
      await u.type(within(dialog).getByRole('textbox'), 'Ann');
      await u.click(within(dialog).getByRole('button', { name: 'Delete Account' }));
      await waitFor(() =>
        expect(notify.error).toHaveBeenCalledWith(t(key === 'own' ? 'errorDeletingAccount' : key)),
      );
      expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    },
  );
});
