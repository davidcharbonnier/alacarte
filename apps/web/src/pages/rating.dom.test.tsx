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
import type { ReactElement } from 'react';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Screen } from '../components/screen';
import { $api } from '../lib/api';
import { RatingCreatePage } from './rating-create';
import { RatingEditPage } from './rating-edit';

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
const me = { ID: 1, display_name: 'Me', email: 'me@example.com', avatar: '' };
const schema = { id: 10, name: 'cheese', display_name: 'Cheese', is_active: true, fields: [] };
const rating = {
  ID: 7,
  user_id: 1,
  item_id: 5,
  grade: 3,
  note: '',
  item: { id: 5, name: 'Comté', schema_id: 10 },
  viewers: [],
};

let save: () => Response | Promise<Response>;

beforeEach(() => {
  vi.clearAllMocks();
  save = () => json({ message: 'ok' });
  fetchMock.mockImplementation(async (req: Request) => {
    const { pathname } = new URL(req.url);
    if (req.method !== 'GET') return save();
    if (pathname === '/api/user/me') return json(me);
    if (pathname === '/api/schemas') return json({ schemas: [schema] });
    if (pathname === '/api/items/cheese/5') return json({ id: 5, name: 'Comté', user_id: 2 });
    if (pathname === '/api/rating/viewer/1') return json([rating]);
    return json({});
  });
});

async function mount(ui: ReactElement) {
  const root = createRootRoute({ component: () => ui });
  const router = createRouter({
    routeTree: root.addChildren([createRoute({ getParentRoute: () => root, path: '/x' })]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await router.load();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // The viewer is cached, as behind the signed-in layout: an avatar would show at once.
  queryClient.setQueryData($api.queryOptions('get', '/api/user/me').queryKey, me);
  render(
    <I18nextProvider i18n={createI18n('en')}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </I18nextProvider>,
  );
  return userEvent.setup();
}

const create = () => <RatingCreatePage itemType="cheese" itemId="5" />;
const edit = () => <RatingEditPage ratingId="7" />;

describe('rating screens (BAR-04)', () => {
  it('control: a screen with `avatar` shows the menu in this setup', async () => {
    await mount(<Screen title="x" avatar />);
    expect(await screen.findByRole('button', { name: 'Me' })).toBeInTheDocument();
  });

  it('create shows no avatar menu', async () => {
    await mount(create());
    await screen.findByRole('slider');
    expect(screen.queryByRole('button', { name: 'Me' })).not.toBeInTheDocument();
  });

  it('edit shows no avatar menu', async () => {
    await mount(edit());
    await screen.findByRole('slider');
    expect(screen.queryByRole('button', { name: 'Me' })).not.toBeInTheDocument();
  });
});

describe('rating save errors (CACHE-06)', () => {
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

  async function submitCreate() {
    const u = await mount(create());
    (await screen.findByRole('slider')).focus();
    await u.keyboard('{ArrowRight}');
    await u.click(screen.getByRole('button', { name: 'Save Rating' }));
  }

  it.each(failures)('create maps %s to its message, never server text', async (_n, fail, key) => {
    save = fail;
    await submitCreate();
    await waitFor(() =>
      expect(notify.error).toHaveBeenCalledWith(t(key === 'own' ? 'couldNotSaveRating' : key)),
    );
    expect(JSON.stringify(notify.error.mock.calls)).not.toContain('boom');
    expect(notify.success).not.toHaveBeenCalled();
  });

  it('create keeps the duplicate message for the duplicate 400', async () => {
    save = () => json({ error: 'duplicate key (SQLSTATE 23505)' }, 400);
    await submitCreate();
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith(t('ratingAlreadyExists')));
  });

  it.each(failures)('edit maps %s to its message', async (_n, fail, key) => {
    save = fail;
    const u = await mount(edit());
    await u.type(await screen.findByRole('textbox'), 'x');
    await u.click(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() =>
      expect(notify.error).toHaveBeenCalledWith(t(key === 'own' ? 'couldNotUpdateRating' : key)),
    );
  });
});
