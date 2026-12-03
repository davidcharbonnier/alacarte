import { failureKey } from '@alacarte/domain';
import type { TFunction } from 'i18next';

/** The localized message of a failed action: the mapped cause, else the action's own `fallback` key. */
export const failureMessage = (
  t: TFunction,
  e: unknown,
  fallback: string,
  options: Record<string, unknown> = {},
) => t(failureKey(e, fallback), options);

/** The cause line of a load-error panel: the first known cause among `errors`, else nothing. */
export function cause(t: TFunction, ...errors: unknown[]): string | undefined {
  const key = errors.map((e) => failureKey(e, '')).find(Boolean);
  return key ? t(key) : undefined;
}
