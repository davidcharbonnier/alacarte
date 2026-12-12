import { createApiClient } from '@alacarte/api-client';
import type { AnyRouter } from '@tanstack/react-router';
import { i18n } from '../i18n';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080';

export const JWT_STORAGE_KEY = 'jwt_token';

// ponytail: hold a router reference so the 401 handler can do SPA navigation
// without a full page reload. Set once at app boot.
let routerRef: AnyRouter | null | undefined;
export function setRouter(router: AnyRouter | null) {
  routerRef = router;
}
export function getRouter(): AnyRouter | null | undefined {
  return routerRef;
}

function readToken(): string | null {
  try {
    return sessionStorage.getItem(JWT_STORAGE_KEY);
  } catch {
    return null;
  }
}

export const { client, $api } = createApiClient(API_URL);

client.use({
  onRequest({ request }) {
    const token = readToken();
    if (token) request.headers.set('Authorization', `Bearer ${token}`);
    // ponytail: the backend sets Cache-Control: public, max-age=300 on
    // /api/schemas/:type (for the Flutter client). Without these headers
    // the browser serves a 5-minute-stale response on every refetch,
    // overwriting the fresh cache the editor's save just wrote.
    // no-cache + ETag revalidation: the server still returns 304 (no body)
    // when nothing changed, so this is cheap.
    request.headers.set('Cache-Control', 'no-cache');
    request.headers.set('Pragma', 'no-cache');
    return request;
  },
  onResponse({ response }) {
    if (response.status !== 401) return;
    try {
      sessionStorage.removeItem(JWT_STORAGE_KEY);
    } catch {
      // ignore
    }
    if (routerRef) {
      routerRef.navigate({ to: '/login' });
    } else if (typeof window !== 'undefined') {
      // ponytail: fallback before router mounts. Acceptable since
      // 401 during boot is a cold-start race; login page is the same target.
      window.location.href = '/login';
    }
  },
});

/** Message of a failed call: openapi-react-query throws the `{ error }` body (a string when it is not JSON), `fetch` a TypeError. */
export function errorMessage(err: unknown): string {
  return (
    (err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : (err as { error?: string } | null)?.error) || i18n.t('unknownError')
  );
}
