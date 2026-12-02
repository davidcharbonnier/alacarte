import { activeSchemas, type SchemaSummary, schemaColor } from './schemas';

const schema = (name: string, is_active: boolean) => ({ name, is_active }) as SchemaSummary;

describe('schemaColor', () => {
  it('accepts #RRGGBB with or without #', () => {
    expect(schemaColor('#ff9800')).toBe('#ff9800');
    expect(schemaColor('ff9800')).toBe('#ff9800');
  });

  it('moves the alpha of #AARRGGBB to the end for React Native', () => {
    expect(schemaColor('#80ff9800')).toBe('#ff980080');
  });

  it('falls back to grey when unparsable', () => {
    expect(schemaColor('')).toBe('#9e9e9e');
    expect(schemaColor('#fff')).toBe('#9e9e9e');
    expect(schemaColor('orange')).toBe('#9e9e9e');
    expect(schemaColor('#gg0000')).toBe('#9e9e9e');
  });
});

describe('activeSchemas', () => {
  it('keeps active schemas in API order and tolerates null', () => {
    const list = [schema('b', true), schema('a', false), schema('c', true)];
    expect(activeSchemas(list).map((s) => s.name)).toEqual(['b', 'c']);
    expect(activeSchemas(null)).toEqual([]);
    expect(activeSchemas(undefined)).toEqual([]);
  });
});
