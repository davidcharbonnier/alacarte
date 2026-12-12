// @vitest-environment jsdom
import '../test/dom';
import { createI18n } from '@alacarte/i18n';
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
import { rememberedTab, rememberTab } from '../lib/items';
import { BrowsePage } from './browse';

vi.mock('../lib/schemas', async (orig) => ({
  ...(await orig<object>()),
  useSchemas: () => ({
    data: {
      schemas: [
        {
          name: 'wine',
          display_name: { fr: 'Vin', en: 'Wine' },
          icon: 'wine',
          color: 'claret',
          is_active: true,
        },
      ],
    },
  }),
}));

it('a Browse tile opens the type on All, whatever was remembered', async () => {
  const root = createRootRoute({ component: BrowsePage });
  const router = createRouter({
    routeTree: root.addChildren([
      createRoute({ getParentRoute: () => root, path: '/items/$itemType' }),
    ]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await router.load();
  rememberTab('wine', 'mine');
  render(
    <I18nextProvider i18n={createI18n('en')}>
      <RouterProvider router={router} />
    </I18nextProvider>,
  );
  await userEvent.setup().click(await screen.findByRole('link', { name: /Wine/ }));
  expect(rememberedTab('wine')).toBe('all');
});
