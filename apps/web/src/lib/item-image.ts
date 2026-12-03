import { client } from './api';

/** IMG-03: longest side and JPEG quality sent to the API (it rejects files over 5 MiB). */
export const MAX_SIDE = 1920;
export const QUALITY = 0.85;

/** Size that brings the longest side down to `MAX_SIDE`, unchanged when the image already fits. */
export function fitSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * IMG-03: downscale and re-encode a picked file as JPEG on a canvas. `createImageBitmap` applies the EXIF
 * orientation of the file (IMG-11), so a rotated photo comes out upright. Throws when the file is not a
 * decodable image.
 */
export async function prepareImage(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = fitSize(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('no 2d canvas');
    context.fillStyle = 'white'; // JPEG has no alpha: a transparent PNG would turn black
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, 'image/jpeg', QUALITY),
    );
    if (!blob) throw new Error('canvas encoding failed');
    return new File([blob], 'image.jpg', { type: 'image/jpeg' });
  } finally {
    bitmap.close();
  }
}

/** Image change of a form: `undefined` untouched, a prepared file to upload, `null` to remove. */
export type ImageChange = File | null | undefined;

/**
 * `POST /api/items/{type}/{id}/image`. The body goes through `client` (auth header, 30 s timeout) as a
 * plain `FormData`: openapi-fetch drops its Content-Type for it, so the browser adds the multipart boundary.
 */
async function upload(type: string, id: number, file: File) {
  const form = new FormData();
  form.append('image', file);
  const { data, response } = await client.POST('/api/items/{type}/{id}/image', {
    params: { path: { type, id } },
    body: { image: '' }, // typed placeholder, replaced by the form below
    bodySerializer: () => form,
  });
  if (!data) throw new Error(`image upload ${response.status}`);
}

async function remove(type: string, id: number) {
  const { data, response } = await client.DELETE('/api/items/{type}/{id}/image', {
    params: { path: { type, id } },
  });
  if (!data) throw new Error(`image removal ${response.status}`);
}

/**
 * D-22: runs after the item is saved. Never throws: a failed step is returned so the item stays
 * saved and the caller warns, the user retries from edit.
 */
export async function applyImage(
  type: string,
  id: number,
  change: ImageChange,
): Promise<'upload' | 'removal' | undefined> {
  if (change === undefined) return undefined;
  try {
    await (change === null ? remove(type, id) : upload(type, id, change));
  } catch {
    return change === null ? 'removal' : 'upload';
  }
  return undefined;
}
