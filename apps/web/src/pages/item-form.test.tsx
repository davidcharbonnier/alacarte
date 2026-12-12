import type { components } from '@alacarte/api-client';
import { createI18n } from '@alacarte/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { ItemForm } from './item-form';

type Schema = components['schemas']['SchemaSummary'];
const field = (key: string, order: number, field_type: string, extra: object = {}) => ({
  key,
  label: { fr: key.toUpperCase(), en: key.toUpperCase() },
  field_type,
  required: false,
  order,
  options: [],
  validation: [],
  display: {},
  ...extra,
});
const schema = {
  id: 1,
  name: 'wine',
  display_name: { fr: 'Wine', en: 'Wine' },
  groups: [],
  plural_name: { fr: 'Wines', en: 'Wines' },
  icon: 'wine',
  color: 'claret',
  is_active: true,
  unique_fields: [],
  fields: [
    field('vintage', 3, 'number'),
    field('name', 1, 'text', { required: true }),
    field('notes', 2, 'textarea'),
    field('kind', 4, 'select', { options: [{ value: 'red', label: { fr: 'Red', en: 'Red' } }] }),
    field('organic', 5, 'checkbox'),
  ],
} as Schema;

const render = (item?: components['schemas']['ItemOut']) =>
  renderToString(
    <I18nextProvider i18n={createI18n('en')}>
      <QueryClientProvider client={new QueryClient()}>
        <ItemForm schema={schema} item={item} onDone={() => {}} />
      </QueryClientProvider>
    </I18nextProvider>,
  );

describe('ItemForm', () => {
  it('create: title, fields in schema order, one input kind per field type, no error yet', () => {
    const html = render();
    expect(html).toContain('Create Wine');
    expect(html).toContain('Fill in the details to add to your collection');
    expect(html).toContain('>Create</button>');
    const order = ['NAME', 'NOTES', 'VINTAGE', 'KIND', 'ORGANIC'].map((l) => html.indexOf(`>${l}`));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order.every((i) => i > 0)).toBe(true);
    expect(html).toContain('<textarea');
    expect(html).toContain('inputMode="decimal"');
    expect(html).toContain('role="combobox"');
    expect(html).toContain('role="checkbox"');
    expect(html).not.toContain('role="alert"');
  });

  it('edit: loads the item values and shows the edit texts', () => {
    const html = render({
      id: 7,
      name: 'Chianti',
      schema_type: 'wine',
      user_id: 1,
      vintage: 2019,
      organic: true,
    } as never);
    expect(html).toContain('Chianti');
    expect(html).toContain('2019');
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('Edit Wine');
    expect(html).toContain('Update the information below');
    expect(html).toContain('Save Changes');
  });
});
