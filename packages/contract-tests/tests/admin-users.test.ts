import { expect } from 'vitest';
import { createAdmin, createUser, initialAdmin, uid } from '../src/auth';
import { insertItem, insertRating, type User } from '../src/fixtures';
import { call, expectError } from '../src/http';
import { suite } from '../src/suite';

const notFound = 'User not found';

suite('admin-users', (test) => {
  test('GET /admin/users/all lists every user, newest first', async () => {
    const admin = await createAdmin();
    const user = await createUser();
    const res = await call<User[]>('GET', '/admin/users/all', { token: admin.token });
    expect(res.status).toBe(200);
    expect(res.body.map((u) => u.ID)).toEqual(expect.arrayContaining([admin.id, user.id]));
    expect(res.body.find((u) => u.ID === user.id)).toMatchObject({ email: user.email });
    const times = res.body.map((u) => Date.parse(u.CreatedAt));
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });

  test('GET /admin/user/:id returns the user or 404', async () => {
    const admin = await createAdmin();
    const user = await createUser();
    const res = await call<User>('GET', `/admin/user/${user.id}`, { token: admin.token });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      ID: user.id,
      email: user.email,
      display_name: user.displayName,
    });
    expectError(await call('GET', '/admin/user/2000000000', { token: admin.token }), 404, notFound);
  });

  test('GET /admin/user/:id/delete-impact counts ratings, sharings and affected users', async () => {
    const admin = await createAdmin();
    const author = await createUser();
    const a = await createUser();
    const b = await createUser();
    const r1 = await insertRating(author, await insertItem(author), [a]);
    const r2 = await insertRating(author, await insertItem(author), [a, b]);
    expect(r1).not.toBe(r2);

    const res = await call<{
      can_delete: boolean;
      warnings: string[];
      impact: {
        ratings_count: number;
        users_affected: number;
        sharings_count: number;
        affected_users: { id: number; display_name: string; ratings_count: number }[];
      };
    }>('GET', `/admin/user/${author.id}/delete-impact`, { token: admin.token });
    expect(res.status).toBe(200);
    expect(res.body.can_delete).toBe(true);
    expect(res.body.warnings).toEqual([
      "This will delete all of the user's ratings",
      'Other users will lose shared ratings from this user',
    ]);
    expect(res.body.impact).toMatchObject({
      ratings_count: 2,
      users_affected: 2,
      sharings_count: 3,
    });
    expect([...res.body.impact.affected_users].sort((x, y) => x.id - y.id)).toEqual(
      [
        { id: a.id, display_name: a.displayName, ratings_count: 2 },
        { id: b.id, display_name: b.displayName, ratings_count: 1 },
      ].sort((x, y) => x.id - y.id),
    );
    expectError(
      await call('GET', '/admin/user/2000000000/delete-impact', { token: admin.token }),
      404,
      notFound,
    );
  });

  test('PATCH /admin/user/:id/promote and /demote toggle the admin flag', async () => {
    const admin = await createAdmin();
    const user = await createUser({ displayName: `Promo ${uid()}` });
    const path = `/admin/user/${user.id}`;
    const summary = (is_admin: boolean) => ({
      id: user.id,
      display_name: user.displayName,
      email: user.email,
      is_admin,
    });

    expectError(
      await call('PATCH', `${path}/demote`, { token: admin.token }),
      400,
      'User is not an admin',
    );
    expect(await call('PATCH', `${path}/promote`, { token: admin.token })).toMatchObject({
      status: 200,
      body: { message: 'User promoted to admin successfully', user: summary(true) },
    });
    expect(await call('GET', '/api/auth/check-admin', { token: user.token })).toMatchObject({
      body: { is_admin: true },
    });
    expectError(
      await call('PATCH', `${path}/promote`, { token: admin.token }),
      400,
      'User is already an admin',
    );
    expect(await call('PATCH', `${path}/demote`, { token: admin.token })).toMatchObject({
      status: 200,
      body: { message: 'User demoted from admin successfully', user: summary(false) },
    });
  });

  test('PATCH /admin/user/:id/promote and /demote return 404 for unknown users', async () => {
    const admin = await createAdmin();
    for (const action of ['promote', 'demote']) {
      expectError(
        await call('PATCH', `/admin/user/2000000000/${action}`, { token: admin.token }),
        404,
        notFound,
      );
    }
  });

  test('INITIAL_ADMIN_EMAIL grants admin without the database flag', async () => {
    const u = await initialAdmin(false);
    expect(await call('GET', '/api/auth/check-admin', { token: u.token })).toMatchObject({
      status: 200,
      body: { is_admin: true },
    });
    expect((await call('GET', '/admin/users/all', { token: u.token })).status).toBe(200);
  });

  test('PATCH /admin/user/:id/demote refuses the INITIAL_ADMIN_EMAIL user', async () => {
    const admin = await createAdmin();
    const initial = await initialAdmin();
    expectError(
      await call('PATCH', `/admin/user/${initial.id}/demote`, { token: admin.token }),
      403,
      'Cannot demote initial admin configured in INITIAL_ADMIN_EMAIL',
    );
  });

  test('DELETE /admin/user/:id returns 404 for an unknown user', async () => {
    const admin = await createAdmin();
    expectError(
      await call('DELETE', '/admin/user/2000000000', { token: admin.token }),
      404,
      notFound,
    );
  });
});
