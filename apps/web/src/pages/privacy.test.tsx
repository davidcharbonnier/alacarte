import { createI18n } from '@alacarte/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { $api } from '../lib/api';
import { PrivacyPage } from './privacy';

const user = (ID: number, display_name: string) => ({
  ID,
  display_name,
  full_name: '',
  avatar: '',
});
const rating = (ID: number, name: string, schema_id: number, viewers: object[]) => ({
  ID,
  user_id: 1,
  item_id: ID + 100,
  grade: 4.5,
  item: { id: ID + 100, name, schema_id },
  viewers,
});

/** Server-renders the page with the given cached viewer ratings (nothing seeded: the loading state). */
async function html(ratings?: object[]) {
  const queryClient = new QueryClient();
  if (ratings) {
    const set = (key: readonly unknown[], data: unknown) => queryClient.setQueryData(key, data);
    set($api.queryOptions('get', '/api/user/me').queryKey, { ID: 1, discoverable: true });
    set(
      $api.queryOptions('get', '/api/rating/viewer/{id}', { params: { path: { id: 1 } } }).queryKey,
      ratings,
    );
    set($api.queryOptions('get', '/api/schemas', {}).queryKey, {
      schemas: [{ id: 10, name: 'cheese', display_name: { fr: 'Fromage', en: 'Cheese' } }],
    });
  }
  const root = createRootRoute({ component: PrivacyPage });
  const router = createRouter({
    routeTree: root.addChildren([createRoute({ getParentRoute: () => root, path: '/settings' })]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await router.load();
  return renderToString(
    <I18nextProvider i18n={createI18n('en')}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

describe('PrivacyPage render (PRIV-01)', () => {
  it('shows the title, a back button and a spinner while loading', async () => {
    const out = await html();
    expect(out).toContain('Privacy');
    expect(out).toContain('aria-label="Back"');
    expect(out).toContain('role="status"');
  });

  it('renders the summary, the checked switch, bulk actions and the rating cards', async () => {
    const out = await html([rating(1, 'Comté', 10, [user(1, 'Me'), user(2, 'Bob')])]);
    expect(out).toContain('Privacy Overview');
    expect(out).toContain('1 shared rating');
    expect(out).toContain('1 recipient');
    expect(out).toContain('aria-checked="true"');
    expect(out).toContain('Make All Ratings Private');
    expect(out).toContain('Comté');
    expect(out).toContain('Cheese');
    expect(out).toContain('4.5');
    expect(out).toContain('Shared with 1 person');
    expect(out).not.toContain('aria-pressed'); // one type: no chips
  });

  it('renders the empty state without bulk actions when nothing is shared', async () => {
    const out = await html([rating(1, 'Private', 10, [user(1, 'Me')])]);
    expect(out).toContain('No Shared Ratings Yet');
    expect(out).not.toContain('Make All Ratings Private');
  });
});
