import { expect } from 'vitest';
import { createUser } from '../src/auth';
import { db } from '../src/db';
import { createRating, expectedItem, insertItem, type Rating } from '../src/fixtures';
import { call, expectError } from '../src/http';
import { suite } from '../src/suite';

const ratingKeys = [
  'ID',
  'CreatedAt',
  'UpdatedAt',
  'DeletedAt',
  'grade',
  'note',
  'user_id',
  'user',
  'item_id',
  'item',
];
const itemKeys = [
  'ID',
  'CreatedAt',
  'UpdatedAt',
  'DeletedAt',
  'id',
  'name',
  'schema_id',
  'user_id',
];
const notFound = 'Rating not found';
const unknownId = 2_000_000_000;

suite('rating', (test) => {
  test('POST /api/rating/new creates a private rating', async () => {
    const u = await createUser();
    const itemId = await insertItem(u);
    const res = await call<Rating>('POST', '/api/rating/new', {
      token: u.token,
      json: { grade: 4.5, note: 'creamy', item_id: itemId },
    });
    expect(res.status).toBe(200);
    expect(Object.keys(res.body)).toEqual(ratingKeys);
    // Go sends a zero stub, Rust the real item (rustOnly tests below): the shape is shared
    expect(Object.keys(res.body.item)).toEqual(itemKeys);
    expect(res.body).toMatchObject({ grade: 4.5, note: 'creamy', user_id: u.id, item_id: itemId });
    expect(res.body.ID).toBeGreaterThan(0);
  });

  test('POST /api/rating/new returns 400 for a missing grade or item', async () => {
    const u = await createUser();
    const itemId = await insertItem(u);
    expect(
      (
        await call('POST', '/api/rating/new', {
          token: u.token,
          json: { note: 'x', item_id: itemId },
        })
      ).status,
    ).toBe(400);
    expect(
      (await call('POST', '/api/rating/new', { token: u.token, json: { grade: 3 } })).status,
    ).toBe(400);
  });

  test('POST /api/rating/new returns 400 for a second rating of the same item', async () => {
    const u = await createUser();
    const itemId = await insertItem(u);
    await createRating(u, itemId);
    const res = await call<{ error: string }>('POST', '/api/rating/new', {
      token: u.token,
      json: { grade: 2, item_id: itemId },
    });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: expect.any(String) });
  });

  // Go keeps the bug (#179): the soft-deleted row still holds the (user_id, item_id) unique index
  test.rustOnly(
    'POST /api/rating/new rates an item again after its rating was deleted',
    async () => {
      const u = await createUser();
      const viewer = await createUser();
      const itemId = await insertItem(u);
      const first = await createRating(u, itemId);
      await call('PUT', `/api/rating/${first.ID}/share`, {
        token: u.token,
        json: { user_ids: [viewer.id] },
      });
      await call('DELETE', `/api/rating/${first.ID}`, { token: u.token });

      const second = await createRating(u, itemId, 2, 'again');
      expect(second.ID).not.toBe(first.ID);

      const mine = await call<Rating[]>('GET', `/api/rating/author/${u.id}`, { token: u.token });
      const live = mine.body.filter((r) => r.item_id === itemId);
      expect(live.map((r) => r.ID)).toEqual([second.ID]);
      expect(live[0].viewers ?? []).toEqual([]);
      const theirs = await call<Rating[]>('GET', `/api/rating/viewer/${viewer.id}`, {
        token: viewer.token,
      });
      expect(theirs.body.filter((r) => r.item_id === itemId)).toEqual([]);

      // a live rating still blocks a duplicate, with a clean message (no SQL text)
      const dup = await call<{ error: string }>('POST', '/api/rating/new', {
        token: u.token,
        json: { grade: 3, item_id: itemId },
      });
      expect(dup.status).toBe(400);
      expect(dup.body).toEqual({ error: 'You have already rated this item' });
    },
  );

  test('POST /api/rating/new returns 400 for an unknown item', async () => {
    const u = await createUser();
    const res = await call('POST', '/api/rating/new', {
      token: u.token,
      json: { grade: 3, item_id: unknownId },
    });
    expect(res.status).toBe(400);
  });

  test('GET /api/rating/author/:id lists own ratings with limited user data', async () => {
    const u = await createUser();
    const other = await createUser();
    const rating = await createRating(u, await insertItem(u), 3, 'mine');
    await createRating(other, await insertItem(other));
    const res = await call<Rating[]>('GET', `/api/rating/author/${u.id}`, { token: u.token });
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({ ID: rating.ID, grade: 3, note: 'mine', user_id: u.id });
    expect(res.body[0].user).toMatchObject({
      ID: u.id,
      display_name: u.displayName,
      discoverable: true,
      email: '',
    });
  });

  test('GET /api/rating/author/:id returns an empty list for a user without ratings', async () => {
    const u = await createUser();
    expect(await call('GET', `/api/rating/author/${u.id}`, { token: u.token })).toMatchObject({
      status: 200,
      body: [],
    });
  });

  test('GET /api/rating/author/:id and /viewer/:id are limited to the caller', async () => {
    const u = await createUser();
    const other = await createUser();
    for (const kind of ['author', 'viewer']) {
      expectError(
        await call('GET', `/api/rating/${kind}/${other.id}`, { token: u.token }),
        403,
        'Access denied',
      );
      expect((await call('GET', `/api/rating/${kind}/abc`, { token: u.token })).status).toBe(400);
    }
  });

  test('GET /api/rating/viewer/:id lists own and shared ratings', async () => {
    const author = await createUser();
    const viewer = await createUser();
    const own = await createRating(viewer, await insertItem(viewer));
    const shared = await createRating(author, await insertItem(author));
    await createRating(author, await insertItem(author));
    await call('PUT', `/api/rating/${shared.ID}/share`, {
      token: author.token,
      json: { user_ids: [viewer.id] },
    });

    const res = await call<Rating[]>('GET', `/api/rating/viewer/${viewer.id}`, {
      token: viewer.token,
    });
    expect(res.status).toBe(200);
    expect(res.body.map((r) => r.ID).sort()).toEqual([own.ID, shared.ID].sort());
    const sharedRow = res.body.find((r) => r.ID === shared.ID);
    expect(sharedRow?.user).toMatchObject({
      ID: author.id,
      display_name: author.displayName,
      email: '',
    });
    expect(sharedRow?.viewers?.map((v) => v.ID)).toEqual([viewer.id]);
  });

  test('GET /api/rating/:itemId lists only ratings shared with the caller', async () => {
    const author = await createUser();
    const viewer = await createUser();
    const stranger = await createUser();
    const itemId = await insertItem(author);
    const rating = await createRating(author, itemId);
    const strangerRating = await createRating(stranger, itemId);
    await call('PUT', `/api/rating/${strangerRating.ID}/share`, {
      token: stranger.token,
      json: { user_ids: [author.id] },
    });

    expect(await call('GET', `/api/rating/${itemId}`, { token: viewer.token })).toMatchObject({
      status: 200,
      body: [],
    });
    await call('PUT', `/api/rating/${rating.ID}/share`, {
      token: author.token,
      json: { user_ids: [viewer.id] },
    });

    const res = await call<Rating[]>('GET', `/api/rating/${itemId}`, { token: viewer.token });
    expect(res.status).toBe(200);
    expect(res.body.map((r) => r.ID)).toEqual([rating.ID]);
    expect(res.body[0].user).toMatchObject({ ID: author.id, display_name: author.displayName });
    // ratings are private by default: the author only sees what others share with them
    const mine = await call<Rating[]>('GET', `/api/rating/${itemId}`, { token: author.token });
    expect(mine.body.map((r) => r.ID)).toEqual([strangerRating.ID]);
    expect((await call('GET', '/api/rating/abc', { token: author.token })).status).toBe(400);
  });

  test('PUT /api/rating/:id/share adds viewers once and returns the rating', async () => {
    const author = await createUser();
    const a = await createUser();
    const b = await createUser();
    const rating = await createRating(author, await insertItem(author));
    const share = (ids: number[]) =>
      call<Rating>('PUT', `/api/rating/${rating.ID}/share`, {
        token: author.token,
        json: { user_ids: ids },
      });

    const first = await share([a.id]);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ ID: rating.ID, user_id: author.id });
    expect(first.body.user).toMatchObject({ ID: author.id });
    expect(first.body.viewers?.map((v) => v.ID)).toEqual([a.id]);

    const second = await share([a.id, b.id]);
    expect(second.body.viewers?.map((v) => v.ID).sort()).toEqual([a.id, b.id].sort());
  });

  test('PUT /api/rating/:id/share validates the request', async () => {
    const author = await createUser();
    const other = await createUser();
    const rating = await createRating(author, await insertItem(author));
    expectError(
      await call('PUT', `/api/rating/${rating.ID}/share`, { token: author.token, json: {} }),
      400,
      'Invalid request body',
    );
    expect(
      (await call('PUT', '/api/rating/abc/share', { token: author.token, json: { user_ids: [1] } }))
        .status,
    ).toBe(400);
    expectError(
      await call('PUT', `/api/rating/${unknownId}/share`, {
        token: author.token,
        json: { user_ids: [1] },
      }),
      404,
      notFound,
    );
    expectError(
      await call('PUT', `/api/rating/${rating.ID}/share`, {
        token: other.token,
        json: { user_ids: [other.id] },
      }),
      403,
      'You can only share your own ratings',
    );
  });

  test('PUT /api/rating/:id/hide removes one or several viewers', async () => {
    const author = await createUser();
    const a = await createUser();
    const b = await createUser();
    const c = await createUser();
    const rating = await createRating(author, await insertItem(author));
    await call('PUT', `/api/rating/${rating.ID}/share`, {
      token: author.token,
      json: { user_ids: [a.id, b.id, c.id] },
    });
    const hide = (json: unknown) =>
      call<Rating>('PUT', `/api/rating/${rating.ID}/hide`, { token: author.token, json });

    const single = await hide({ user_id: a.id });
    expect(single.status).toBe(200);
    expect(single.body.viewers?.map((v) => v.ID).sort()).toEqual([b.id, c.id].sort());
    const batch = await hide({ user_ids: [b.id, c.id] });
    expect(batch.status).toBe(200);
    expect(batch.body.viewers ?? []).toEqual([]);
  });

  test('PUT /api/rating/:id/hide validates the request', async () => {
    const author = await createUser();
    const other = await createUser();
    const rating = await createRating(author, await insertItem(author));
    const hide = (token: string, json: unknown, id: number | string = rating.ID) =>
      call('PUT', `/api/rating/${id}/hide`, { token, json });

    expectError(await hide(author.token, {}), 400, 'Must specify user_id or user_ids');
    expectError(
      await call('PUT', `/api/rating/${rating.ID}/hide`, { token: author.token }),
      400,
      'Invalid request body',
    );
    expect((await hide(author.token, { user_id: 1 }, 'abc')).status).toBe(400);
    expectError(await hide(author.token, { user_id: 1 }, unknownId), 404, notFound);
    expectError(
      await hide(other.token, { user_id: 1 }),
      403,
      'You can only unshare your own ratings',
    );
  });

  test('PUT /api/rating/:id edits an own rating', async () => {
    const u = await createUser();
    const itemId = await insertItem(u);
    const rating = await createRating(u, itemId, 4, 'before');
    const res = await call<Rating>('PUT', `/api/rating/${rating.ID}`, {
      token: u.token,
      json: { grade: 2.5, note: 'after', item_id: itemId },
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      ID: rating.ID,
      grade: 2.5,
      note: 'after',
      user_id: u.id,
      item_id: itemId,
    });
    const list = await call<Rating[]>('GET', `/api/rating/author/${u.id}`, { token: u.token });
    expect(list.body[0]).toMatchObject({ grade: 2.5, note: 'after' });
  });

  test('PUT /api/rating/:id returns 404 or 403 when not editable', async () => {
    const u = await createUser();
    const other = await createUser();
    const itemId = await insertItem(u);
    const rating = await createRating(u, itemId);
    const json = { grade: 1, note: 'x', item_id: itemId };
    expectError(
      await call('PUT', `/api/rating/${unknownId}`, { token: u.token, json }),
      404,
      notFound,
    );
    expectError(
      await call('PUT', `/api/rating/${rating.ID}`, { token: other.token, json }),
      403,
      'You can only edit your own ratings',
    );
  });

  test('DELETE /api/rating/:id deletes an own rating', async () => {
    const u = await createUser();
    const rating = await createRating(u, await insertItem(u));
    const res = await call('DELETE', `/api/rating/${rating.ID}`, { token: u.token });
    expect(res).toMatchObject({ status: 200, body: '' });
    const list = await call<Rating[]>('GET', `/api/rating/author/${u.id}`, { token: u.token });
    expect(list.body).toEqual([]);
  });

  test('DELETE /api/rating/:id returns 404 or 403 when not deletable', async () => {
    const u = await createUser();
    const other = await createUser();
    const rating = await createRating(u, await insertItem(u));
    expectError(
      await call('DELETE', `/api/rating/${unknownId}`, { token: u.token }),
      404,
      notFound,
    );
    expectError(
      await call('DELETE', `/api/rating/${rating.ID}`, { token: other.token }),
      403,
      'You can only delete your own ratings',
    );
  });

  test('PUT /api/rating/bulk/private clears the viewers of every own rating', async () => {
    const u = await createUser();
    const viewer = await createUser();
    const ids: number[] = [];
    for (let i = 0; i < 2; i++) {
      const r = await createRating(u, await insertItem(u));
      ids.push(r.ID);
      await call('PUT', `/api/rating/${r.ID}/share`, {
        token: u.token,
        json: { user_ids: [viewer.id] },
      });
    }
    const res = await call('PUT', '/api/rating/bulk/private', { token: u.token });
    expect(res).toMatchObject({
      status: 200,
      body: { message: 'All ratings made private successfully', ratings_affected: 2 },
    });
    const list = await call<Rating[]>('GET', `/api/rating/author/${u.id}`, { token: u.token });
    expect(list.body.map((r) => r.viewers ?? [])).toEqual([[], []]);
  });

  test('PUT /api/rating/bulk/unshare/:userId removes one user from every own share', async () => {
    const u = await createUser();
    const a = await createUser();
    const b = await createUser();
    const r1 = await createRating(u, await insertItem(u));
    const r2 = await createRating(u, await insertItem(u));
    await call('PUT', `/api/rating/${r1.ID}/share`, {
      token: u.token,
      json: { user_ids: [a.id, b.id] },
    });
    await call('PUT', `/api/rating/${r2.ID}/share`, { token: u.token, json: { user_ids: [a.id] } });

    const res = await call('PUT', `/api/rating/bulk/unshare/${a.id}`, { token: u.token });
    expect(res).toMatchObject({
      status: 200,
      body: {
        message: 'User removed from all shares successfully',
        ratings_affected: 2,
        removed_user: a.displayName,
      },
    });
    const list = await call<Rating[]>('GET', `/api/rating/author/${u.id}`, { token: u.token });
    const viewersByRating = Object.fromEntries(
      list.body.map((r) => [r.ID, (r.viewers ?? []).map((v) => v.ID)]),
    );
    expect(viewersByRating).toEqual({ [r1.ID]: [b.id], [r2.ID]: [] });
  });

  test('PUT /api/rating/bulk/unshare/:userId validates the user', async () => {
    const u = await createUser();
    expectError(
      await call('PUT', '/api/rating/bulk/unshare/abc', { token: u.token }),
      400,
      'Invalid user ID',
    );
    expectError(
      await call('PUT', `/api/rating/bulk/unshare/${unknownId}`, { token: u.token }),
      404,
      'Target user not found',
    );
  });

  test('PUT /api/rating/:id/hide and DELETE /api/rating/:id take the rating away from viewers', async () => {
    const author = await createUser();
    const viewer = await createUser();
    const itemId = await insertItem(author);
    const hidden = await createRating(author, itemId);
    const other = await createRating(author, await insertItem(author));
    for (const r of [hidden, other]) {
      await call('PUT', `/api/rating/${r.ID}/share`, {
        token: author.token,
        json: { user_ids: [viewer.id] },
      });
    }
    const seen = async () =>
      (
        await call<Rating[]>('GET', `/api/rating/viewer/${viewer.id}`, { token: viewer.token })
      ).body.map((r) => r.ID);
    expect((await seen()).sort()).toEqual([hidden.ID, other.ID].sort());

    await call('PUT', `/api/rating/${hidden.ID}/hide`, {
      token: author.token,
      json: { user_id: viewer.id },
    });
    expect(await seen()).toEqual([other.ID]);
    expect(
      (await call<Rating[]>('GET', `/api/rating/${itemId}`, { token: viewer.token })).body,
    ).toEqual([]);

    await call('DELETE', `/api/rating/${other.ID}`, { token: author.token });
    expect(await seen()).toEqual([]);
  });

  test('a viewer cannot change a rating shared with them', async () => {
    const author = await createUser();
    const viewer = await createUser();
    const itemId = await insertItem(author);
    const rating = await createRating(author, itemId, 4, 'mine');
    await call('PUT', `/api/rating/${rating.ID}/share`, {
      token: author.token,
      json: { user_ids: [viewer.id] },
    });
    const as = (method: string, path: string, json?: unknown) =>
      call(method, `/api/rating/${rating.ID}${path}`, { token: viewer.token, json });
    expect((await as('PUT', '', { grade: 1, note: 'x', item_id: itemId })).status).toBe(403);
    expect((await as('PUT', '/share', { user_ids: [viewer.id] })).status).toBe(403);
    expect((await as('PUT', '/hide', { user_id: viewer.id })).status).toBe(403);
    expect((await as('DELETE', '')).status).toBe(403);
    const list = await call<Rating[]>('GET', `/api/rating/author/${author.id}`, {
      token: author.token,
    });
    expect(list.body[0]).toMatchObject({ grade: 4, note: 'mine' });
    expect(list.body[0].viewers?.map((v) => v.ID)).toEqual([viewer.id]);
  });

  test('bulk routes only touch the ratings of the caller', async () => {
    const u = await createUser();
    const other = await createUser();
    const viewer = await createUser();
    const mine = await createRating(u, await insertItem(u));
    const theirs = await createRating(other, await insertItem(other));
    for (const [owner, r] of [
      [u, mine],
      [other, theirs],
    ] as const) {
      await call('PUT', `/api/rating/${r.ID}/share`, {
        token: owner.token,
        json: { user_ids: [viewer.id] },
      });
    }
    const viewers = async (owner: typeof u) =>
      (await call<Rating[]>('GET', `/api/rating/author/${owner.id}`, { token: owner.token }))
        .body[0].viewers;

    await call('PUT', `/api/rating/bulk/unshare/${viewer.id}`, { token: u.token });
    expect(await viewers(u)).toBeUndefined();
    expect((await viewers(other))?.map((v) => v.ID)).toEqual([viewer.id]);

    await call('PUT', `/api/rating/${mine.ID}/share`, {
      token: u.token,
      json: { user_ids: [viewer.id] },
    });
    await call('PUT', '/api/rating/bulk/private', { token: u.token });
    expect(await viewers(u)).toBeUndefined();
    expect((await viewers(other))?.map((v) => v.ID)).toEqual([viewer.id]);
  });

  test('PUT /api/rating/:id keeps the note when it is empty and can move the rating', async () => {
    const u = await createUser();
    const first = await insertItem(u);
    const second = await insertItem(u);
    const rating = await createRating(u, first, 4, 'kept');
    const res = await call<Rating>('PUT', `/api/rating/${rating.ID}`, {
      token: u.token,
      json: { grade: 3, note: '', item_id: second },
    });
    expect(res.body).toMatchObject({ grade: 3, note: 'kept', item_id: second });
  });

  test('a deleted rating can no longer be edited, shared or unshared', async () => {
    const u = await createUser();
    const itemId = await insertItem(u);
    const rating = await createRating(u, itemId);
    await call('DELETE', `/api/rating/${rating.ID}`, { token: u.token });
    for (const [method, path, json] of [
      ['PUT', '', { grade: 2, note: 'x', item_id: itemId }],
      ['PUT', '/share', { user_ids: [u.id] }],
      ['PUT', '/hide', { user_id: u.id }],
      ['DELETE', '', undefined],
    ] as const) {
      expectError(
        await call(method, `/api/rating/${rating.ID}${path}`, { token: u.token, json }),
        404,
        notFound,
      );
    }
  });

  test('PUT /api/rating/bulk/unshare/:userId is a no-op for a user who is not a recipient', async () => {
    const u = await createUser();
    const other = await createUser();
    expect(
      await call('PUT', `/api/rating/bulk/unshare/${other.id}`, { token: u.token }),
    ).toMatchObject({
      status: 200,
      body: { ratings_affected: 0, removed_user: other.displayName },
    });
  });

  test.rustOnly('DELETE /api/rating/:id removes the shares of the rating', async () => {
    const u = await createUser();
    const viewer = await createUser();
    const rating = await createRating(u, await insertItem(u));
    await call('PUT', `/api/rating/${rating.ID}/share`, {
      token: u.token,
      json: { user_ids: [viewer.id] },
    });
    await call('DELETE', `/api/rating/${rating.ID}`, { token: u.token });
    const { rows } = await db().query('SELECT 1 FROM rating_viewers WHERE rating_id = $1', [
      rating.ID,
    ]);
    expect(rows).toEqual([]);
  });

  test.rustOnly(
    'PUT /api/rating/:id/share skips users the sharing list does not offer',
    async () => {
      const author = await createUser();
      const visible = await createUser();
      const hidden = await createUser({ discoverable: false });
      const unfinished = await createUser({ profileCompleted: false });
      const rating = await createRating(author, await insertItem(author));
      const res = await call<Rating>('PUT', `/api/rating/${rating.ID}/share`, {
        token: author.token,
        json: { user_ids: [author.id, hidden.id, unfinished.id, visible.id, unknownId] },
      });
      expect(res.status).toBe(200);
      expect(res.body.viewers?.map((v) => v.ID)).toEqual([visible.id]);
      // a hidden user who already shared with the author is a previous connection
      const theirs = await createRating(hidden, await insertItem(hidden));
      await call('PUT', `/api/rating/${theirs.ID}/share`, {
        token: hidden.token,
        json: { user_ids: [author.id] },
      });
      const again = await call<Rating>('PUT', `/api/rating/${rating.ID}/share`, {
        token: author.token,
        json: { user_ids: [hidden.id] },
      });
      expect(again.body.viewers?.map((v) => v.ID).sort()).toEqual([visible.id, hidden.id].sort());
    },
  );

  test.rustOnly('PUT /api/rating/:id/share answers with limited user data only', async () => {
    const author = await createUser();
    const viewer = await createUser();
    const rating = await createRating(author, await insertItem(author));
    const res = await call<Rating>('PUT', `/api/rating/${rating.ID}/share`, {
      token: author.token,
      json: { user_ids: [viewer.id] },
    });
    expect(res.body.viewers?.[0]).toMatchObject({
      ID: viewer.id,
      display_name: viewer.displayName,
      email: '',
      google_id: '',
      is_admin: false,
    });
  });

  test.rustOnly('PUT /api/rating/bulk/unshare/:userId names only a current recipient', async () => {
    const u = await createUser();
    const stranger = await createUser({ discoverable: false });
    expectError(
      await call('PUT', `/api/rating/bulk/unshare/${stranger.id}`, { token: u.token }),
      404,
      'Target user not found',
    );
  });

  test.rustOnly('every route that returns a rating fills in the item', async () => {
    const author = await createUser();
    const viewer = await createUser();
    const itemId = await insertItem(author);
    const item = await expectedItem(itemId);
    const created = await call<Rating>('POST', '/api/rating/new', {
      token: author.token,
      json: { grade: 4, item_id: itemId },
    });
    expect(created.body.item).toMatchObject(item);
    const id = created.body.ID;

    const edited = await call<Rating>('PUT', `/api/rating/${id}`, {
      token: author.token,
      json: { grade: 3, item_id: itemId },
    });
    expect(edited.body.item).toMatchObject(item);

    const shared = await call<Rating>('PUT', `/api/rating/${id}/share`, {
      token: author.token,
      json: { user_ids: [viewer.id] },
    });
    expect(shared.body.item).toMatchObject(item);

    const byViewer = await call<Rating[]>('GET', `/api/rating/viewer/${viewer.id}`, {
      token: viewer.token,
    });
    expect(byViewer.body.map((r) => r.item)).toMatchObject([item]);
    const byItem = await call<Rating[]>('GET', `/api/rating/${itemId}`, { token: viewer.token });
    expect(byItem.body.map((r) => r.item)).toMatchObject([item]);
    const byAuthor = await call<Rating[]>('GET', `/api/rating/author/${author.id}`, {
      token: author.token,
    });
    expect(byAuthor.body.map((r) => r.item)).toMatchObject([item]);

    const hidden = await call<Rating>('PUT', `/api/rating/${id}/hide`, {
      token: author.token,
      json: { user_id: viewer.id },
    });
    expect(hidden.body.item).toMatchObject(item);
  });

  test.rustOnly('PUT /api/rating/:id answers with the item it moved to', async () => {
    const u = await createUser();
    const first = await insertItem(u);
    const second = await insertItem(u);
    const rating = await createRating(u, first);
    const res = await call<Rating>('PUT', `/api/rating/${rating.ID}`, {
      token: u.token,
      json: { grade: 2, item_id: second },
    });
    expect(res.body.item).toMatchObject(await expectedItem(second));
  });

  test.rustOnly(
    'a soft-deleted item keeps its ids, schema_id and DeletedAt on its ratings',
    async () => {
      const u = await createUser();
      const itemId = await insertItem(u);
      await createRating(u, itemId);
      await db().query('UPDATE items SET deleted_at = now() WHERE id = $1', [itemId]);
      const res = await call<Rating[]>('GET', `/api/rating/author/${u.id}`, { token: u.token });
      expect(res.body[0].item).toMatchObject({ id: itemId, name: '', user_id: 0 });
      expect(res.body[0].item.schema_id).toBeGreaterThan(0);
      expect(res.body[0].item.DeletedAt).not.toBeNull();
    },
  );

  test('GET /api/stats/community/:itemId aggregates every rating of an item', async () => {
    const a = await createUser();
    const b = await createUser();
    const itemId = await insertItem(a);
    expect(await call('GET', `/api/stats/community/${itemId}`, { token: a.token })).toMatchObject({
      status: 200,
      body: { total_ratings: 0, average_rating: 0, item_id: itemId },
    });
    await createRating(a, itemId, 4);
    await createRating(b, itemId, 2);
    expect(await call('GET', `/api/stats/community/${itemId}`, { token: a.token })).toMatchObject({
      status: 200,
      body: { total_ratings: 2, average_rating: 3, item_id: itemId },
    });
    expectError(
      await call('GET', '/api/stats/community/abc', { token: a.token }),
      400,
      'Invalid item ID',
    );
  });

  test('rating routes require authentication', async () => {
    for (const [method, path] of [
      ['POST', '/api/rating/new'],
      ['GET', '/api/rating/author/1'],
      ['GET', '/api/rating/viewer/1'],
      ['GET', '/api/rating/1'],
      ['PUT', '/api/rating/1'],
      ['PUT', '/api/rating/1/share'],
      ['PUT', '/api/rating/1/hide'],
      ['DELETE', '/api/rating/1'],
      ['PUT', '/api/rating/bulk/private'],
      ['PUT', '/api/rating/bulk/unshare/1'],
      ['GET', '/api/stats/community/1'],
    ]) {
      expectError(await call(method, path), 401, 'Authentication required');
    }
  });
});
