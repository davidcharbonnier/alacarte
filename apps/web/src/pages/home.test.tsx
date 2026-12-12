import { createI18n } from '@alacarte/i18n';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { ComingSoonCard, type HubType, TypeCard } from './home';

async function html(ui: ReactElement) {
  const root = createRootRoute({ component: () => ui });
  const router = createRouter({
    routeTree: root.addChildren([createRoute({ getParentRoute: () => root, path: '/x' })]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await router.load();
  return renderToString(
    <I18nextProvider i18n={createI18n('en')}>
      <RouterProvider router={router} />
    </I18nextProvider>,
  );
}

const wine: HubType = {
  name: 'wine',
  displayName: 'Wine',
  icon: 'wine',
  color: 'claret',
  total: 12,
  rated: 3,
};

describe('home hub cards', () => {
  it('renders name, both counts, schema colour and the list link', async () => {
    const out = await html(<TypeCard type={wine} />);
    expect(out).toContain('Wine');
    expect(out).toContain('3 rated of 12');
    expect(out).toContain('width:25%');
    expect(out).toContain('--type-light:#8C2443');
    expect(out).toContain('href="/items/wine"');
  });

  it('falls back to the muted token for an unparsable colour', async () => {
    const out = await html(<TypeCard type={{ ...wine, color: 'nope' }} />);
    expect(out).toContain('text-muted-foreground');
  });

  it('keeps the bar empty for a type without items', async () => {
    const out = await html(<TypeCard type={{ ...wine, total: 0, rated: 0 }} />);
    expect(out).toContain('width:0%');
  });

  it('renders the disabled coming-soon card', async () => {
    const out = await html(<ComingSoonCard />);
    expect(out).toContain('More Categories');
    expect(out).toContain('aria-disabled');
  });
});
