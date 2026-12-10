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
import { expect, it, vi } from 'vitest';
import { BrowsePage } from './browse';

const schemas = vi.hoisted(() => ({ data: {} as object }));
vi.mock('../lib/schemas', async (orig) => ({
  ...(await orig<object>()),
  useSchemas: () => schemas.data,
}));

async function html() {
  const root = createRootRoute({ component: BrowsePage });
  const router = createRouter({
    routeTree: root.addChildren([createRoute({ getParentRoute: () => root, path: '/x' })]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await router.load();
  return renderToString(
    <I18nextProvider i18n={createI18n('en')}>
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

const schema = (name: string, is_active: boolean) => ({
  name,
  display_name: name,
  icon: 'wine',
  color: 'claret',
  is_active,
});

it('Browse lists the active types as links to their list', async () => {
  schemas.data = { data: { schemas: [schema('wine', true), schema('beer', false)] } };
  const out = await html();
  expect(out).toContain('href="/items/wine"');
  expect(out).not.toContain('/items/beer');
});

it('Browse says more types are coming when none is active', async () => {
  schemas.data = { data: { schemas: [schema('beer', false)] } };
  expect(await html()).toContain('More Categories');
});
