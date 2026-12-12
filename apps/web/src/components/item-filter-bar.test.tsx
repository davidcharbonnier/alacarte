import type { components } from '@alacarte/api-client';
import { createI18n } from '@alacarte/i18n';
import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { type ItemFilters, NO_FILTERS } from '../lib/item-filters';
import { ItemFilterBar } from './item-filter-bar';

const field = (key: string, order: number, field_type: string, options: string[] = []) => ({
  key,
  label: { fr: `${key}-fr`, en: key[0].toUpperCase() + key.slice(1) },
  field_type,
  required: false,
  order,
  options: options.map((o) => ({ value: o, label: { fr: `${o}-fr`, en: o } })),
  validation: [],
  display: {},
});
const schema = {
  id: 1,
  name: 'cheese',
  display_name: { fr: 'Fromage', en: 'Cheese' },
  plural_name: { fr: 'Fromages', en: 'Cheeses' },
  groups: [],
  icon: 'wine',
  color: 'claret',
  is_active: true,
  unique_fields: [],
  fields: [
    field('name', 0, 'text'),
    field('origin', 1, 'select', ['Spain', 'état', 'Brie']),
    field('type', 2, 'enum', ['Soft']),
    field('notes', 3, 'select'),
  ],
} as unknown as components['schemas']['SchemaSummary'];

function html(filters: ItemFilters, text = '', lng: 'en' | 'fr' = 'en') {
  const ui: ReactElement = (
    <I18nextProvider i18n={createI18n(lng)}>
      <ItemFilterBar
        schema={schema}
        filters={filters}
        text={text}
        onText={vi.fn()}
        onCategory={vi.fn()}
        onPicture={vi.fn()}
        onClear={vi.fn()}
      />
    </I18nextProvider>
  );
  return renderToString(ui);
}

describe('ItemFilterBar (LIST-04, section 9)', () => {
  it('shows the search box with a localized hint and nothing else when idle (FIL-01/02)', () => {
    const out = html(NO_FILTERS);
    expect(out).toContain('Search cheeses by name...');
    expect(out).toContain('Show Filters');
    expect(out).not.toContain('With Picture');
    expect(out).not.toContain('Clear All Filters');
    expect(out).not.toContain('Clear search');
  });
  it('starts expanded with one chip per select/enum field that has options (FIL-02/04)', () => {
    const out = html({ ...NO_FILTERS, hasPicture: true });
    expect(out).toContain('Hide Filters (1)');
    expect(out).toContain('>Origin<');
    expect(out).toContain('>Type<');
    expect(out).not.toContain('Notes');
    expect(out).toContain('With Picture');
  });
  it('shows the schema texts in the active language', () => {
    const out = html({ ...NO_FILTERS, categories: { origin: 'Brie' } }, '', 'fr');
    expect(out).toContain('origin-fr: Brie-fr');
    expect(out).toContain('fromages');
  });
  it('labels a chosen category with its option and marks it selected (FIL-05)', () => {
    const out = html({ ...NO_FILTERS, categories: { origin: 'Brie' } });
    expect(out).toContain('Origin: Brie');
    expect(out).toContain('Hide Filters (1)');
  });
  it('offers clear search and clear all while the text or a filter is on (FIL-03)', () => {
    const out = html(NO_FILTERS, 'bri');
    expect(out).toContain('Clear search');
    expect(out).toContain('Clear All Filters');
    expect(html({ ...NO_FILTERS, search: 'bri' })).toContain('Clear All Filters');
  });
});
