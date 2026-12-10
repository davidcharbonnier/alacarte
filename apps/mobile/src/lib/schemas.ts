import type { components } from '@alacarte/api-client';

export type SchemaSummary = components['schemas']['SchemaSummary'];

/** Active schemas in API order (HOME-01); the API sends `null` for none. */
export function activeSchemas(schemas: SchemaSummary[] | null | undefined): SchemaSummary[] {
  return (schemas ?? []).filter((s) => s.is_active);
}
