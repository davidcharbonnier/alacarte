import { activeSchemas, type SchemaSummary } from './schemas';

const schema = (name: string, is_active: boolean) => ({ name, is_active }) as SchemaSummary;

describe('activeSchemas', () => {
  it('keeps active schemas in API order and tolerates null', () => {
    const list = [schema('b', true), schema('a', false), schema('c', true)];
    expect(activeSchemas(list).map((s) => s.name)).toEqual(['b', 'c']);
    expect(activeSchemas(null)).toEqual([]);
    expect(activeSchemas(undefined)).toEqual([]);
  });
});
