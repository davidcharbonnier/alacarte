import { describe, expect, it } from 'vitest';
import { createApiClient } from './index';
import { statusMiddleware } from './status';

const call = (res: () => Response) => {
  const { client } = createApiClient('http://api.test');
  client.use(statusMiddleware);
  return client.GET('/api/user/me', { fetch: async () => res() });
};

describe('statusMiddleware (CACHE-06, D-19)', () => {
  it('adds the status to a JSON error body', async () => {
    const { error } = await call(() => Response.json({ error: 'nope' }, { status: 404 }));
    expect(error).toEqual({ error: 'nope', status: 404 });
  });

  it('wraps a non-JSON body and an empty one, so the status always arrives', async () => {
    const html = await call(() => new Response('<html>Bad gateway</html>', { status: 502 }));
    expect(html.error).toEqual({ status: 502 }); // the proxy text is dropped: callers show `error.error`
    const empty = await call(() => new Response(null, { status: 500 }));
    expect(empty.error).toEqual({ status: 500 });
    expect(empty.response.status).toBe(500);
  });

  it('leaves a success untouched', async () => {
    const { data, error } = await call(() => Response.json({ user: { id: 1 } }));
    expect(error).toBeUndefined();
    expect(data).toEqual({ user: { id: 1 } });
  });
});
