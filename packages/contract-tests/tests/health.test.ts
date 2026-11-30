import { createApiClient } from '@alacarte/api-client';
import { expect } from 'vitest';
import { env } from '../src/env';
import { call } from '../src/http';
import { suite } from '../src/suite';

const origin = 'http://localhost:3000';

suite('health', (test) => {
  test('GET /health returns 200 with an empty body (typed api-client)', async () => {
    const { response } = await createApiClient(env.apiUrl).client.GET('/health');
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('');
  });

  test('unknown route returns 404', async () => {
    const res = await call('GET', '/nope');
    expect(res.status).toBe(404);
  });

  test('CORS: allowed origin gets credentials and origin echo', async () => {
    const res = await call('GET', '/health', { headers: { Origin: origin } });
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe(origin);
    expect(res.headers.get('access-control-allow-credentials')).toBe('true');
  });

  test('CORS: disallowed origin is rejected with 403', async () => {
    const res = await call('GET', '/health', { headers: { Origin: 'http://evil.test' } });
    expect(res.status).toBe(403);
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });

  test('CORS: preflight answers 204 with the allowed methods and headers', async () => {
    const res = await call('OPTIONS', '/api/user/me', {
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': 'PATCH',
        'Access-Control-Request-Headers': 'authorization,content-type',
      },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe(origin);
    expect(res.headers.get('access-control-allow-credentials')).toBe('true');
    expect(res.headers.get('access-control-allow-methods')).toBe(
      'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    );
    expect(res.headers.get('access-control-allow-headers')).toBe(
      'Origin,Content-Type,Authorization,Cache-Control,Pragma',
    );
  });
});
