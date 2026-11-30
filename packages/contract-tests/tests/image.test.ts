import { expect } from 'vitest';
import { createAdmin, createUser, uid } from '../src/auth';
import { createItem, createSchema, type Item, type ItemList } from '../src/fixtures';
import { call, expectError } from '../src/http';
import { png } from '../src/png';
import { suite } from '../src/suite';

const unknownType = () => `nope-${uid()}`;
const unknownId = 2_000_000_000;

function form(image?: Buffer, filename = 'photo.png') {
  const f = new FormData();
  if (image) f.append('image', new Blob([new Uint8Array(image)]), filename);
  return f;
}

async function fixture() {
  const admin = await createAdmin();
  const type = await createSchema(admin);
  const item = await createItem(admin, type, { name: 'Brie' });
  return { admin, type, item, path: `/api/items/${type}/${item.id}/image` };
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
    const detail = await call<Item>('GET', `/api/items/${type}/${item.id}`, { token: admin.token });
    expect(detail.body.image_url).toBe(res.body.image_url);
    const withImage = await call<ItemList>('GET', `/api/items/${type}?filter[has_image]=true`, {
      token: admin.token,
    });
    expect(withImage.body.items.map((i) => i.id)).toEqual([item.id]);
  });

  test('POST /api/items/:type/:id/image replaces a previous image', async () => {
    const { admin, path } = await fixture();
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
  });

  test('POST /api/items/:type/:id/image validates the upload', async () => {
    const { admin, path } = await fixture();
    const upload = (f: FormData) => call('POST', path, { token: admin.token, form: f });
    expectError(await upload(form()), 400, 'No image provided');
    expectError(
      await upload(form(png(120), 'photo.gif')),
      400,
      'unsupported file extension: .gif. Allowed: jpg, jpeg, png, webp',
    );
    expectError(
      await upload(form(Buffer.from('hello world'))),
      400,
      'invalid content type: text/plain; charset=utf-8. Expected image/jpeg, image/png, or image/webp',
    );
    expectError(
      await upload(form(png(90))),
      400,
      'image too small (90x90). Minimum dimensions: 100x100',
    );
    const corrupt = await upload(form(Buffer.concat([png(120).subarray(0, 60), Buffer.alloc(10)])));
    expect(corrupt.status).toBe(400);
    expect(corrupt.body).toEqual({ error: expect.stringContaining('failed to decode image') });
    const big = await upload(form(Buffer.concat([png(120), Buffer.alloc(5 * 1024 * 1024)])));
    expect(big.status).toBe(400);
    expect(big.body).toEqual({ error: expect.stringContaining('file too large') });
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
    const { admin, type, item, path } = await fixture();
    expectError(await call('DELETE', path, { token: admin.token }), 400, 'Item has no image');
    await call('POST', path, { token: admin.token, form: form(png(120)) });
    expect(await call('DELETE', path, { token: admin.token })).toMatchObject({
      status: 200,
      body: { message: 'Image deleted successfully' },
    });
    const detail = await call<Item>('GET', `/api/items/${type}/${item.id}`, { token: admin.token });
    expect(detail.body.image_url).toBeNull();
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
