import type { components } from '@alacarte/api-client';
import { SCHEMA_FALLBACK_COLOR as FALLBACK } from '../theme';

export type SchemaSummary = components['schemas']['SchemaSummary'];

/** Schema `color` (`#RRGGBB` or `#AARRGGBB`, `#` optional) to an RN color; anything else gives grey. */
export function schemaColor(hex: string): string {
  const h = hex.replace('#', '');
  if (!/^[0-9a-f]+$/i.test(h)) return FALLBACK;
  if (h.length === 6) return `#${h}`;
  if (h.length === 8) return `#${h.slice(2)}${h.slice(0, 2)}`; // RN reads #RRGGBBAA
  return FALLBACK;
}

/** Active schemas in API order (HOME-01); the API sends `null` for none. */
export function activeSchemas(schemas: SchemaSummary[] | null | undefined): SchemaSummary[] {
  return (schemas ?? []).filter((s) => s.is_active);
}
