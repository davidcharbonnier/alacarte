import { expect } from 'vitest';
import { createAdmin, createUser, tokenFor, uid } from '../src/auth';
import type { User } from '../src/fixtures';
import { call, expectError } from '../src/http';
import { suite } from '../src/suite';

const unauthorized = 'Authentication required';

suite('auth', (test) => {
  test('POST /auth/google without id_token returns 400', async () => {
    expectError(await call('POST', '/auth/google', { json: {} }), 400, 'Google id_token required');
    expectError(await call('POST', '/auth/google'), 400, 'Google id_token required');
    expectError(
      await call('POST', '/auth/google', { json: { id_token: '' } }),
      400,
      'Google id_token required',
    );
  });

  test('POST /auth/google with an invalid id_token returns 400', async () => {
    expectError(
      await call('POST', '/auth/google', { json: { id_token: 'not.a.token' } }),
      400,
      'Invalid Google ID token or missing profile data',
    );
  });

  test('protected route without Authorization returns 401', async () => {
    expectError(await call('GET', '/api/user/me'), 401, unauthorized);
  });

  test('protected route rejects a malformed Authorization header', async () => {
    const u = await createUser();
    for (const Authorization of [
      'Basic abc',
      'Bearer',
      `bearer ${u.token}`,
      `Bearer ${u.token} x`,
    ]) {
      expectError(
        await call('GET', '/api/user/me', { headers: { Authorization } }),
        401,
        unauthorized,
      );
    }
  });

  test('protected route rejects garbage, wrongly signed, expired and orphaned tokens', async () => {
    const u = await createUser();
    const ghost = { id: 2_000_000_000, email: 'ghost@contract.test', displayName: 'Ghost' };
    for (const token of [
      'x.y.z',
      tokenFor(u, {}, 'another-secret'),
      tokenFor(u, { exp: 1 }),
      tokenFor(ghost),
    ]) {
      expectError(await call('GET', '/api/user/me', { token }), 401, unauthorized);
    }
  });

  test('protected route returns 403 for a user who has not completed the profile', async () => {
    const u = await createUser({ profileCompleted: false });
    expectError(
      await call('GET', '/api/user/me', { token: u.token }),
      403,
      'Profile setup required',
    );
  });

  const adminRoutes = (routes: string[][]) => async () => {
    const u = await createUser();
    for (const [method, path] of routes) {
      expectError(await call(method, path), 401, unauthorized);
      expectError(await call(method, path, { token: u.token }), 403, 'Admin access required');
    }
  };

  test(
    'admin user routes: 401 without token, 403 for non-admins',
    adminRoutes([
      ['GET', '/admin/users/all'],
      ['GET', '/admin/user/1'],
      ['GET', '/admin/user/1/delete-impact'],
      ['DELETE', '/admin/user/1'],
      ['PATCH', '/admin/user/1/promote'],
      ['PATCH', '/admin/user/1/demote'],
    ]),
  );

  test(
    'admin schema routes: 401 without token, 403 for non-admins',
    adminRoutes([
      ['POST', '/admin/schemas'],
      ['PUT', '/admin/schemas/x'],
      ['DELETE', '/admin/schemas/x'],
      ['GET', '/admin/schemas/x/versions/1'],
    ]),
  );

  test(
    'admin item routes: 401 without token, 403 for non-admins',
    adminRoutes([
      ['GET', '/admin/items/x/1/delete-impact'],
      ['POST', '/admin/items/x/seed'],
      ['POST', '/admin/items/x/validate'],
    ]),
  );

  test('GET /api/auth/check-admin reports the is_admin flag', async () => {
    const user = await createUser();
    const admin = await createAdmin();
    for (const [u, is_admin] of [
      [user, false],
      [admin, true],
    ] as const) {
      const res = await call('GET', '/api/auth/check-admin', { token: u.token });
      expect(res).toMatchObject({ status: 200, body: { is_admin } });
    }
  });

  test('GET /profile/check-display-name reports availability', async () => {
    const u = await createUser({ profileCompleted: false });
    const taken = await createUser();
    const check = (name: string) =>
      call('GET', `/profile/check-display-name?display_name=${encodeURIComponent(name)}`, {
        token: u.token,
      });
    expect(await check(`Free ${uid()}`)).toMatchObject({ status: 200, body: { available: true } });
    expect(await check(taken.displayName)).toMatchObject({
      status: 200,
      body: { available: false },
    });
  });

  test('GET /profile/check-display-name validates input and auth', async () => {
    const u = await createUser({ profileCompleted: false });
    expectError(
      await call('GET', '/profile/check-display-name', { token: u.token }),
      400,
      'Display name required',
    );
    expectError(await call('GET', '/profile/check-display-name?display_name=x'), 401, unauthorized);
  });

  test('POST /profile/complete rejects invalid bodies', async () => {
    const u = await createUser({ profileCompleted: false });
    for (const json of [undefined, {}, { display_name: 'a' }, { display_name: 'a'.repeat(51) }]) {
      expectError(
        await call('POST', '/profile/complete', { token: u.token, json }),
        400,
        'Invalid profile data',
      );
    }
    expectError(
      await call('POST', '/profile/complete', { json: { display_name: 'abc' } }),
      401,
      unauthorized,
    );
  });

  test('POST /profile/complete returns 409 for a taken display name', async () => {
    const u = await createUser({ profileCompleted: false });
    const other = await createUser();
    expectError(
      await call('POST', '/profile/complete', {
        token: u.token,
        json: { display_name: other.displayName },
      }),
      409,
      'Display name already taken',
    );
  });

  test('POST /profile/complete completes the profile and unlocks the API', async () => {
    const u = await createUser({ profileCompleted: false });
    const displayName = `Done ${uid()}`;
    const res = await call('POST', '/profile/complete', {
      token: u.token,
      json: { display_name: displayName, discoverable: false },
    });
    expect(res).toMatchObject({ status: 200, body: { message: 'Profile completed successfully' } });
    const me = await call<User>('GET', '/api/user/me', { token: u.token });
    expect(me).toMatchObject({
      status: 200,
      body: { display_name: displayName, discoverable: false, profile_completed: true },
    });
  });

  test('POST /profile/complete keeps the same display name for the same user', async () => {
    const u = await createUser();
    const res = await call('POST', '/profile/complete', {
      token: u.token,
      json: { display_name: u.displayName, discoverable: true },
    });
    expect(res).toMatchObject({ status: 200, body: { message: 'Profile completed successfully' } });
  });
});
