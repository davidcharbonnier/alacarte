import { expect } from 'vitest';
import { env } from './env';

export type Res<T = unknown> = { status: number; headers: Headers; body: T };

type Options = {
  token?: string;
  json?: unknown;
  form?: FormData;
  /** Body sent as is (for malformed or `null` JSON). */
  raw?: string;
  headers?: Record<string, string>;
};

/** Raw HTTP call: the routes under test are not all in the OpenAPI spec yet. */
export async function call<T = unknown>(
  method: string,
  path: string,
  { token, json, form, raw, headers = {} }: Options = {},
): Promise<Res<T>> {
  const h = new Headers(headers);
  if (token) h.set('Authorization', `Bearer ${token}`);
  if (json !== undefined) h.set('Content-Type', 'application/json');
  const res = await fetch(env.apiUrl + path, {
    method,
    headers: h,
    body: form ?? raw ?? (json === undefined ? undefined : JSON.stringify(json)),
  });
  const text = await res.text();
  const isJson = res.headers.get('content-type')?.includes('application/json');
  return {
    status: res.status,
    headers: res.headers,
    body: (isJson ? JSON.parse(text) : text) as T,
  };
}

/** Asserts a status and the exact `{ error }` JSON body every API error uses. */
export function expectError(res: Res, status: number, error: string | RegExp) {
  const message = typeof error === 'string' ? error : expect.stringMatching(error);
  expect({ status: res.status, body: res.body }).toEqual({ status, body: { error: message } });
}
