import { expect } from 'vitest';
import { createAdmin, createUser, uid } from '../src/auth';
import { db } from '../src/db';
import { createItem, createSchema, type Item, type ItemList, insertItem } from '../src/fixtures';
import { call, expectError } from '../src/http';
import { jpegRotated, jpegSize } from '../src/jpeg';
import { png } from '../src/png';
import { suite } from '../src/suite';

const unknownType = () => `nope-${uid()}`;
const unknownId = 2_000_000_000;

function form(image?: Buffer, filename = 'photo.png') {
  const f = new FormData();
  if (image) f.append('image', new Blob([new Uint8Array(image)]), filename);
  return f;
}

// Items come straight from the DB so the suite does not depend on the item routes.
async function fixture() {
  const admin = await createAdmin();
  const type = await createSchema(admin);
  const item = { id: await insertItem(admin, type) };
  return { admin, type, item, path: `/api/items/${type}/${item.id}/image` };
}

async function storedUrl(id: number) {
  const { rows } = await db().query<{ image_url: string | null }>(
    'SELECT image_url FROM items WHERE id = $1',
    [id],
  );
  return rows[0].image_url;
}

/** Fetches a stored image from its public URL (the bucket is public-read). */
async function download(url: string) {
  const res = await fetch(url);
  return {
    status: res.status,
    type: res.headers.get('content-type'),
    data: Buffer.from(await res.arrayBuffer()),
  };
}

async function upload(path: string, token: string, image: Buffer, filename?: string) {
  const res = await call<{ image_url: string }>('POST', path, {
    token,
    form: form(image, filename),
  });
  expect(res.status).toBe(200);
  return download(res.body.image_url);
}

suite('image', (test) => {
  test('POST /api/items/:type/:id/image stores a JPEG and sets image_url', async () => {
    const { admin, type, item, path } = await fixture();
    const res = await call<{ message: string; image_url: string }>('POST', path, {
      token: admin.token,
      form: form(png(120)),
    });
    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Image uploaded successfully');
    expect(res.body.image_url).toMatch(new RegExp(`^https?://.+/${type}_[0-9a-f-]{36}\\.jpg$`));
    expect(await storedUrl(item.id)).toBe(res.body.image_url);
    const stored = await download(res.body.image_url);
    expect(stored.status).toBe(200);
    expect(stored.type).toBe('image/jpeg');
    expect(jpegSize(stored.data)).toEqual({ width: 120, height: 120 });
  });

  test('POST /api/items/:type/:id/image is visible in the item routes', async () => {
    const admin = await createAdmin();
    const type = await createSchema(admin);
    const item = await createItem(admin, type, { name: 'Brie' });
    const path = `/api/items/${type}/${item.id}/image`;
    const res = await call<{ image_url: string }>('POST', path, {
      token: admin.token,
      form: form(png(120)),
    });
    const detail = await call<Item>('GET', `/api/items/${type}/${item.id}`, { token: admin.token });
    expect(detail.body.image_url).toBe(res.body.image_url);
    const withImage = await call<ItemList>('GET', `/api/items/${type}?filter[has_image]=true`, {
      token: admin.token,
    });
    expect(withImage.body.items.map((i) => i.id)).toEqual([item.id]);
  });

  test('POST /api/items/:type/:id/image shrinks large images to fit 1200 px', async () => {
    const { admin, path } = await fixture();
    const wide = await upload(path, admin.token, png(2400, 1200));
    expect(jpegSize(wide.data)).toEqual({ width: 1200, height: 600 });
    const tall = await upload(path, admin.token, png(1000, 1500));
    expect(jpegSize(tall.data)).toEqual({ width: 800, height: 1200 });
    const small = await upload(path, admin.token, png(1200, 300));
    expect(jpegSize(small.data)).toEqual({ width: 1200, height: 300 });
  });

  test('POST /api/items/:type/:id/image applies the EXIF orientation', async () => {
    const { admin, path } = await fixture();
    const stored = await upload(path, admin.token, jpegRotated, 'camera.jpg');
    expect(jpegSize(stored.data)).toEqual({ width: 100, height: 120 });
  });

  test('POST /api/items/:type/:id/image replaces a previous image', async () => {
    const { admin, item, path } = await fixture();
    const first = await call<{ image_url: string }>('POST', path, {
      token: admin.token,
      form: form(png(120)),
    });
    const second = await call<{ image_url: string }>('POST', path, {
      token: admin.token,
      form: form(png(150), 'new.PNG'),
    });
    expect(second.status).toBe(200);
    expect(second.body.image_url).not.toBe(first.body.image_url);
    expect(await storedUrl(item.id)).toBe(second.body.image_url);
    expect((await download(first.body.image_url)).status).toBe(404);
    expect((await download(second.body.image_url)).status).toBe(200);
  });

  test('POST /api/items/:type/:id/image validates the upload', async () => {
    const { admin, item, path } = await fixture();
    const send = (f: FormData) => call('POST', path, { token: admin.token, form: f });
    expectError(await send(form()), 400, 'No image provided');
    expectError(
      await send(form(png(120), 'photo.gif')),
      400,
      'unsupported file extension: .gif. Allowed: jpg, jpeg, png, webp',
    );
    expectError(
      await send(form(Buffer.from('hello world'))),
      400,
      'invalid content type: text/plain; charset=utf-8. Expected image/jpeg, image/png, or image/webp',
    );
    expectError(
      await send(form(png(90))),
      400,
      'image too small (90x90). Minimum dimensions: 100x100',
    );
    const corrupt = await send(form(Buffer.concat([png(120).subarray(0, 60), Buffer.alloc(10)])));
    expect(corrupt.status).toBe(400);
    expect(corrupt.body).toEqual({ error: expect.stringContaining('failed to decode image') });
    const big = await send(form(Buffer.concat([png(120), Buffer.alloc(5 * 1024 * 1024)])));
    expect(big.status).toBe(400);
    expect(big.body).toEqual({ error: expect.stringContaining('file too large') });
    expect(await storedUrl(item.id)).toBeNull();
  });

  test('POST /api/items/:type/:id/image handles bad references and non-owners', async () => {
    const { admin, type, item, path } = await fixture();
    const other = await createUser();
    const post = (p: string, token: string) => call('POST', p, { token, form: form(png(120)) });
    expectError(await post(`/api/items/${type}/abc/image`, admin.token), 400, 'Invalid item ID');
    expectError(
      await post(`/api/items/${type}/${unknownId}/image`, admin.token),
      404,
      'Item not found',
    );
    expectError(
      await post(`/api/items/${unknownType()}/${item.id}/image`, admin.token),
      404,
      'Item not found',
    );
    expectError(
      await post(path, other.token),
      403,
      'You can only manage images for your own items',
    );
  });

  test('DELETE /api/items/:type/:id/image removes the image', async () => {
    const { admin, item, path } = await fixture();
    expectError(await call('DELETE', path, { token: admin.token }), 400, 'Item has no image');
    const up = await call<{ image_url: string }>('POST', path, {
      token: admin.token,
      form: form(png(120)),
    });
    expect(await call('DELETE', path, { token: admin.token })).toMatchObject({
      status: 200,
      body: { message: 'Image deleted successfully' },
    });
    expect(await storedUrl(item.id)).toBeNull();
    expect((await download(up.body.image_url)).status).toBe(404);
  });

  test('DELETE /api/items/:type/:id/image handles bad references and non-owners', async () => {
    const { admin, type, item, path } = await fixture();
    const other = await createUser();
    const del = (p: string, token: string) => call('DELETE', p, { token });
    expectError(await del(`/api/items/${type}/abc/image`, admin.token), 400, 'Invalid item ID');
    expectError(
      await del(`/api/items/${type}/${unknownId}/image`, admin.token),
      404,
      'Item not found',
    );
    expectError(
      await del(`/api/items/${unknownType()}/${item.id}/image`, admin.token),
      404,
      'Item not found',
    );
    expectError(await del(path, other.token), 403, 'You can only manage images for your own items');
  });
});
