import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AppShell, type ShellItem } from './app-shell';
import { ItemCard } from './item-card';
import { StarRating } from './star-rating';

const item = (id: string, active = false): ShellItem => ({
  id,
  label: id,
  href: `/${id}`,
  icon: null,
  active,
});

const shell = renderToStaticMarkup(
  <AppShell
    brand="À la carte"
    items={[item('home', true)]}
    types={[item('wine')]}
    typesLabel="Item types"
    footerItems={[item('profile')]}
    tabs={[item('home', true), item('browse'), item('profile')]}
    navLabel="Main"
    tabsLabel="Tabs"
    skipLabel="Skip to content"
  >
    body
  </AppShell>,
);

describe('AppShell', () => {
  it('puts the skip link first and targets the main landmark', () => {
    expect(shell.indexOf('Skip to content')).toBeLessThan(shell.indexOf('<nav'));
    expect(shell).toContain('href="#main"');
    expect(shell).toContain('id="main"');
  });
  it('labels both navigation landmarks and marks the current page', () => {
    expect(shell).toContain('aria-label="Main"');
    expect(shell).toContain('aria-label="Tabs"');
    expect(shell).toContain('aria-current="page"');
  });
  it('renders the three tabs', () => {
    const tabs = shell.slice(shell.indexOf('aria-label="Tabs"'));
    expect(tabs.match(/<a /g)).toHaveLength(3);
  });
});

describe('ItemCard', () => {
  it('is one link when it has an href, plain otherwise', () => {
    const props = { name: 'Barolo', icon: 'wine', color: 'claret' };
    expect(renderToStaticMarkup(<ItemCard {...props} href="/items/wine/1" />)).toContain(
      'href="/items/wine/1"',
    );
    expect(renderToStaticMarkup(<ItemCard {...props} />)).not.toContain('<a ');
  });
});

describe('StarRating', () => {
  it('exposes the grade as an image label', () => {
    expect(renderToStaticMarkup(<StarRating grade={3} label="3 of 5" />)).toContain(
      'aria-label="3 of 5"',
    );
  });
});
