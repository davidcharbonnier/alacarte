import type { Middleware } from 'openapi-fetch';

/**
 * CACHE-06, D-19: openapi-react-query rejects a failed query with the bare error body, so a 4xx and a 5xx
 * look alike. Adds the HTTP `status` to every error body (a non-JSON one, e.g. a proxy page, becomes `{ status }`: its text is never kept, callers show `error.error`) so
 * `failureKey` of `@alacarte/domain` can tell them apart. Register it on the clients that show causes.
 * Its own entry point (`@alacarte/api-client/status`): it needs `Response`, which `@alacarte/domain` (no DOM lib) must not see.
 */
export const statusMiddleware: Middleware = {
  async onResponse({ response }) {
    if (response.status < 400) return;
    let body: object = {};
    try {
      const parsed = JSON.parse(await response.clone().text());
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) body = parsed;
    } catch {} // not JSON (a proxy page): the status only
    const headers = new Headers(response.headers);
    headers.delete('content-length'); // openapi-fetch reads no body at "0", and the length changed anyway
    return new Response(JSON.stringify({ ...body, status: response.status }), {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
};
