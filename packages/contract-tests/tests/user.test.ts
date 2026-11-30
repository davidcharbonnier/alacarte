import { expect } from 'vitest';
import { createUser, uid } from '../src/auth';
import { insertItem, insertRating, type User } from '../src/fixtures';
import { call, expectError } from '../src/http';
import { suite } from '../src/suite';

const userKeys = [
  'ID',
  'CreatedAt',
  'UpdatedAt',
  'DeletedAt',
  'google_id',
  'email',
  'full_name',
  'avatar',
  'display_name',
  'discoverable',
  'profile_completed',
  'is_admin',
  'last_login_at',
].sort();

suite('user', (test) => {
  test('GET /api/user/me returns the full user record', async () => {
    const u = await createUser({ discoverable: false });
    const res = await call<User>('GET', '/api/user/me', { token: u.token });
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(userKeys);
    expect(res.body).toMatchObject({
      ID: u.id,
      email: u.email,
      display_name: u.displayName,
      discoverable: false,
      profile_completed: true,
      is_admin: false,
      DeletedAt: null,
    });
  });

  test('PATCH /api/user/me rejects bad bodies', async () => {
    const u = await createUser();
    expectError(
      await call('PATCH', '/api/user/me', { token: u.token }),
      400,
      'Invalid request body',
    );
    expectError(
      await call('PATCH', '/api/user/me', { token: u.token, json: {} }),
      400,
      'No valid fields to update',
    );
    expectError(
      await call('PATCH', '/api/user/me', { token: u.token, json: { is_admin: true } }),
      400,
      'No valid fields to update',
    );
  });

  test('PATCH /api/user/me updates display_name and discoverable only', async () => {
    const u = await createUser();
    const displayName = `Patched ${uid()}`;
    const res = await call<{ message: string; user: User }>('PATCH', '/api/user/me', {
      token: u.token,
      json: { display_name: displayName, discoverable: false, is_admin: true, email: 'x@y.z' },
    });
    expect(res.status).toBe(200);
    expect(res.body.message).toBe('User updated successfully');
    expect(res.body.user).toMatchObject({
      ID: u.id,
      display_name: displayName,
      discoverable: false,
      is_admin: false,
      email: u.email,
    });
  });

  test('PATCH /api/user/me rejects a taken display name', async () => {
    const u = await createUser();
    const other = await createUser();
    const res = await call('PATCH', '/api/user/me', {
      token: u.token,
      json: { display_name: other.displayName },
    });
    // Go answers 500 (unhandled unique violation): the status is not frozen, see AGENTS.md
    expect(res.status).toBeGreaterThanOrEqual(400);
    const me = await call<User>('GET', '/api/user/me', { token: u.token });
    expect(me.body.display_name).toBe(u.displayName);
  });

  test('DELETE /api/user/me deletes the account and revokes the token', async () => {
    const u = await createUser();
    const res = await call('DELETE', '/api/user/me', { token: u.token });
    expect(res).toMatchObject({
      status: 200,
      body: { message: 'Account deleted successfully', deleted_user: u.displayName },
    });
    expectError(
      await call('GET', '/api/user/me', { token: u.token }),
      401,
      'Authentication required',
    );
  });

  test('GET /api/users/shareable splits previous connections and discoverable users', async () => {
    const me = await createUser();
    const s = uid();
    const first = await createUser({ displayName: `aaa-${s}` });
    const last = await createUser({ displayName: `zzz-${s}` });
    const hidden = await createUser({ discoverable: false });
    const incomplete = await createUser({ profileCompleted: false });
    const connection = await createUser({ discoverable: false });
    const item = await insertItem(connection);
    await insertRating(connection, item, [me]);

    const res = await call<{ previous_connections: User[]; discoverable: User[] }>(
      'GET',
      '/api/users/shareable',
      { token: me.token },
    );
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(['discoverable', 'previous_connections']);

    const previous = res.body.previous_connections.map((x) => x.ID);
    const discoverable = res.body.discoverable.map((x) => x.ID);
    expect(previous).toContain(connection.id);
    expect(res.body.previous_connections.find((x) => x.ID === connection.id)).toMatchObject({
      display_name: connection.displayName,
      profile_completed: true,
    });
    expect(discoverable).toContain(first.id);
    expect(discoverable).toContain(last.id);
    expect(discoverable.indexOf(first.id)).toBeLessThan(discoverable.indexOf(last.id));
    for (const excluded of [me, hidden, incomplete, connection]) {
      expect(discoverable).not.toContain(excluded.id);
    }
    for (const excluded of [me, first, last, hidden, incomplete]) {
      expect(previous).not.toContain(excluded.id);
    }
  });

  test('GET /api/users/shareable returns lists for a user with no connections', async () => {
    const me = await createUser();
    const res = await call<{ previous_connections: User[]; discoverable: User[] }>(
      'GET',
      '/api/users/shareable',
      { token: me.token },
    );
    expect(res.status).toBe(200);
    // Go sends null for an empty list here; [] is the client-safe equivalent
    expect(res.body.previous_connections ?? []).toEqual([]);
    expect(Array.isArray(res.body.discoverable)).toBe(true);
  });
});
