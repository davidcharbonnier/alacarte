// @vitest-environment jsdom
import '../test/dom';
import type { components } from '@alacarte/api-client';
import { createI18n } from '@alacarte/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ShareRating } from './share-dialog';

// Same as lib/item-form.test.ts: openapi-fetch captures `fetch` when ./api loads, so the mock goes first.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn();
  globalThis.fetch = mock;
  return mock;
});
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('../lib/toast', () => ({ notify: toast }));

type Rating = components['schemas']['Rating'];
const user = (ID: number, display_name: string, avatar = '') => ({
  ID,
  display_name,
  full_name: `${display_name} Full`,
  avatar,
});
const shareable = {
  previous_connections: [user(2, 'zed'), user(0, 'ghost')],
  discoverable: [user(10, 'Ana'), user(3, 'bob', 'https://img/b.png')],
};
const me = 1;
const rating = (viewers: object[]) =>
  ({ ID: 9, item_id: 7, user_id: me, grade: 4, viewers }) as Rating;

type Replies = { shareable?: () => Response; share?: number; hide?: number };
const calls: string[] = [];
const bodies: unknown[] = [];
const serve = ({ shareable: users, share = 200, hide = 200 }: Replies = {}) =>
  fetchMock.mockImplementation(async (req: Request) => {
    const { pathname } = new URL(req.url);
    calls.push(`${req.method} ${pathname}`);
    if (pathname === '/api/users/shareable') return users ? users() : Response.json(shareable);
    bodies.push(await req.json());
    return Response.json(
      { error: 'SQL boom' },
      { status: pathname.endsWith('/share') ? share : hide },
    );
  });

const open = async (viewers: object[] = [{ ID: 10 }, { ID: me }]) => {
  const u = userEvent.setup();
  render(
    <I18nextProvider i18n={createI18n('en')}>
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <ShareRating rating={rating(viewers)} myId={me} />
      </QueryClientProvider>
    </I18nextProvider>,
  );
  const trigger = screen.getByRole('button', { name: 'Share Rating' });
  await u.click(trigger);
  return { u, trigger };
};
const box = (name: string) => screen.findByRole('checkbox', { name });
const save = (name: 'Save Changes' | 'No Changes') => screen.getByRole('button', { name });

beforeEach(() => {
  fetchMock.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
  calls.length = 0;
  bodies.length = 0;
  serve();
});

describe('ShareRating list (SHARE-02..06)', () => {
  it('lists the merged users sorted, skips one without an id, pre-selects the viewers but not the author', async () => {
    await open();
    expect(screen.getByRole('dialog', { name: 'Share Rating With' })).toBeInTheDocument();
    const ids = (await screen.findAllByRole('checkbox')).map((c) => c.id);
    expect(ids).toEqual(['share-10', 'share-3', 'share-2']); // Ana, bob, zed
    expect(await box('Ana')).toBeChecked();
    expect(await box('bob')).not.toBeChecked();
    expect(save('No Changes')).toBeDisabled();
  });
  it('shows a loading state while the users load', async () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));
    await open();
    expect(screen.getByText('Loading users...')).toBeInTheDocument();
    expect(save('No Changes')).toBeDisabled();
  });
  it('enables Save Changes only once the selection differs', async () => {
    const { u } = await open();
    await u.click(await box('bob'));
    expect(save('Save Changes')).toBeEnabled();
    await u.click(await box('bob'));
    expect(save('No Changes')).toBeDisabled();
  });
  it('Make Private deselects everyone and is disabled once nobody is selected', async () => {
    const { u } = await open();
    await box('Ana');
    await u.click(screen.getByRole('button', { name: 'Make Private' }));
    expect(await box('Ana')).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Make Private' })).toBeDisabled();
    expect(save('Save Changes')).toBeEnabled();
  });
  it('lists a current viewer absent from the shareable users, checked and removable (#148)', async () => {
    const { u } = await open([{ ID: me }, user(77, 'Hidden')]);
    expect(await box('Hidden')).toBeChecked();
    await u.click(await box('Hidden'));
    await u.click(save('Save Changes'));
    await waitFor(() => expect(bodies).toEqual([{ user_ids: [77] }]));
    expect(calls.filter((c) => c.startsWith('PUT'))).toEqual(['PUT /api/rating/9/hide']);
  });
  it('has no Make Private for a private rating', async () => {
    await open([]);
    await box('Ana');
    expect(screen.queryByRole('button', { name: 'Make Private' })).not.toBeInTheDocument();
  });
});

describe('ShareRating states (SHARE-07)', () => {
  it('shows the empty state when nobody is available', async () => {
    serve({ shareable: () => Response.json({ previous_connections: [], discoverable: [] }) });
    await open([]);
    expect(await screen.findByText('No users available to share with')).toBeInTheDocument();
    expect(save('No Changes')).toBeDisabled();
  });
  it('shows a load error with a retry that reloads', async () => {
    serve({ shareable: () => Response.json({ error: 'boom' }, { status: 500 }) });
    const { u } = await open();
    expect(await screen.findByText('Failed to load users')).toBeInTheDocument();
    expect(screen.queryByText('boom')).not.toBeInTheDocument();
    serve();
    await u.click(screen.getByRole('button', { name: 'Try Again' }));
    expect(await box('Ana')).toBeInTheDocument();
  });
});

describe('ShareRating save (SHARE-08/09, D-23, D-28)', () => {
  it('shares first, then hides, toasts, closes and returns the focus to the button', async () => {
    const { u, trigger } = await open();
    await u.click(await box('bob'));
    await u.click(await box('Ana'));
    await u.click(save('Save Changes'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const writes = calls.filter((c) => c.startsWith('PUT'));
    expect(writes).toEqual(['PUT /api/rating/9/share', 'PUT /api/rating/9/hide']);
    expect(bodies).toEqual([{ user_ids: [3] }, { user_ids: [10] }]);
    expect(toast.success).toHaveBeenCalledWith('Sharing preferences updated successfully');
    expect(trigger).toHaveFocus();
  });
  it('toasts the count when only unsharing', async () => {
    const { u } = await open();
    await u.click(await box('Ana'));
    await u.click(save('Save Changes'));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Rating unshared from 1 user'));
  });
  it('aborts on a failed share: no hide, the server-error toast, the dialog stays with its selection', async () => {
    serve({ share: 500 });
    const { u } = await open();
    await u.click(await box('bob'));
    await u.click(await box('Ana'));
    await u.click(save('Save Changes'));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Server error occurred. Please try again later.'),
    );
    expect(calls.filter((c) => c.startsWith('PUT'))).toEqual(['PUT /api/rating/9/share']);
    expect(toast.success).not.toHaveBeenCalled();
    expect(JSON.stringify(toast.error.mock.calls)).not.toContain('SQL boom');
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('checkbox', { name: 'bob' })).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: 'Ana' })).not.toBeChecked();
    expect(save('Save Changes')).toBeEnabled();
  });
  it('locks the dialog while the save runs', async () => {
    let release = () => {};
    fetchMock.mockImplementation(async (req: Request) => {
      if (new URL(req.url).pathname === '/api/users/shareable') return Response.json(shareable);
      await new Promise<void>((r) => {
        release = r;
      });
      return Response.json({});
    });
    const { u } = await open();
    await u.click(await box('bob'));
    await u.click(save('Save Changes'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled());
    expect(save('Save Changes')).toBeDisabled();
    await u.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    release();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
  it('Cancel closes without a request', async () => {
    const { u } = await open();
    await u.click(await box('bob'));
    await u.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(calls.filter((c) => c.startsWith('PUT'))).toEqual([]);
  });
  it('reopening after Cancel starts from the rating viewers again', async () => {
    const { u, trigger } = await open();
    await u.click(await box('bob'));
    await u.click(screen.getByRole('button', { name: 'Cancel' }));
    await u.click(trigger);
    expect(await box('bob')).not.toBeChecked();
    expect(save('No Changes')).toBeDisabled();
  });
});
