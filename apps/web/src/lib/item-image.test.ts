import { beforeEach, describe, expect, it, vi } from 'vitest';
import { saveItemWithImage } from './item-form';
import { applyImage, fitSize, MAX_SIDE } from './item-image';

// openapi-fetch captures `fetch` when the client is created: install the mock before ./api loads.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn();
  globalThis.fetch = mock;
  return mock;
});

const reply = (status: number, body: object) => Response.json(body, { status });
const requests = () => fetchMock.mock.calls.map(([r]) => r as Request);
const file = new File(['jpeg'], 'image.jpg', { type: 'image/jpeg' });

beforeEach(() => fetchMock.mockReset());

describe('fitSize (IMG-03)', () => {
  it('leaves an image within the limit alone', () => {
    expect(fitSize(1920, 1080)).toEqual({ width: 1920, height: 1080 });
    expect(fitSize(800, 1920)).toEqual({ width: 800, height: 1920 });
  });
  it('brings the longest side to the limit, keeping the ratio', () => {
    expect(fitSize(4000, 3000)).toEqual({ width: MAX_SIDE, height: 1440 });
    expect(fitSize(3000, 4000)).toEqual({ width: 1440, height: MAX_SIDE });
    expect(fitSize(5000, 5000)).toEqual({ width: MAX_SIDE, height: MAX_SIDE });
  });
  it('never gives a side below 1 px', () => {
    expect(fitSize(100_000, 10)).toEqual({ width: MAX_SIDE, height: 1 });
  });
});

describe('applyImage (D-22: after the item is saved, never throws)', () => {
  it('does nothing when the image is untouched', async () => {
    await expect(applyImage('cheese', 7, undefined)).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('uploads a multipart `image` part with a boundary the browser sets', async () => {
    fetchMock.mockResolvedValue(reply(200, { image_url: 'u', message: 'ok' }));
    await expect(applyImage('cheese', 7, file)).resolves.toBeUndefined();
    const [request] = requests();
    expect(request.method).toBe('POST');
    expect(new URL(request.url).pathname).toBe('/api/items/cheese/7/image');
    expect(request.headers.get('Content-Type')).toMatch(/^multipart\/form-data; boundary=/);
    const part = (await request.formData()).get('image') as File;
    expect(part.name).toBe('image.jpg');
    expect(part.type).toBe('image/jpeg');
    expect(await part.text()).toBe('jpeg');
  });
  it('removes with DELETE', async () => {
    fetchMock.mockResolvedValue(reply(200, { message: 'ok' }));
    await expect(applyImage('cheese', 7, null)).resolves.toBeUndefined();
    const [request] = requests();
    expect(request.method).toBe('DELETE');
    expect(new URL(request.url).pathname).toBe('/api/items/cheese/7/image');
  });
  it('reports a failed upload (HTTP error or no response)', async () => {
    fetchMock.mockResolvedValueOnce(reply(400, { error: 'too big' }));
    await expect(applyImage('cheese', 7, file)).resolves.toBe('upload');
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(applyImage('cheese', 7, file)).resolves.toBe('upload');
  });
  it('reports a failed removal', async () => {
    fetchMock.mockResolvedValue(reply(500, { error: 'boom' }));
    await expect(applyImage('cheese', 7, null)).resolves.toBe('removal');
  });
});

describe('saveItemWithImage (D-22)', () => {
  const schema = { name: 'cheese', is_active: true, fields: [] };
  it('saves the item first, then the image under the new id; a failed image keeps the item', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(200, { id: 9 }))
      .mockResolvedValueOnce(reply(500, { error: 'boom' }));
    const result = await saveItemWithImage(schema, {}, undefined, file);
    expect(result).toEqual({ item: { id: 9 }, imageFailed: 'upload' });
    expect(requests().map((r) => `${r.method} ${new URL(r.url).pathname}`)).toEqual([
      'POST /api/items/cheese',
      'POST /api/items/cheese/9/image',
    ]);
  });
  it('does not touch the image when the item save fails', async () => {
    fetchMock.mockResolvedValue(reply(400, { error: 'bad' }));
    await expect(saveItemWithImage(schema, {}, 3, null)).rejects.toThrow('bad');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
