import { HttpError } from '@alacarte/domain';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { client } from './api';

/** IMG-03: longest side and JPEG quality sent to the API (it rejects files over 5 MiB). */
export const MAX_SIDE = 1920;
export const QUALITY = 0.85;

/** Resize that brings the longest side down to `MAX_SIDE`, `undefined` when the image already fits. */
export function resizeFor(
  width: number,
  height: number,
): { width: number } | { height: number } | undefined {
  if (Math.max(width, height) <= MAX_SIDE) return undefined;
  return width >= height ? { width: MAX_SIDE } : { height: MAX_SIDE };
}

/** IMG-03: downscale and re-encode a picked image as JPEG, returns the local file uri. */
export async function prepareImage(uri: string, width: number, height: number): Promise<string> {
  const context = ImageManipulator.manipulate(uri);
  const size = resizeFor(width, height);
  if (size) context.resize(size);
  const image = await (await context.renderAsync()).saveAsync({
    compress: QUALITY,
    format: SaveFormat.JPEG,
  });
  return image.uri;
}

/** Image change of a form: `undefined` untouched, a local file uri to upload, `null` to remove. */
export type ImageChange = string | null | undefined;

/**
 * Multipart `image` part from a local file. Expo's `fetch` (the global one) cannot read React Native's
 * `{uri, name, type}` part and throws before any request is sent; an `expo-file-system` `File` is a Blob it reads.
 */
function uploadForm(uri: string): FormData {
  const form = new FormData();
  form.append('image', new File(uri));
  return form;
}

/**
 * `POST /api/items/{type}/{id}/image`. The body goes through `client` (auth header, 30 s timeout,
 * connectivity check) as a `FormData`: openapi-fetch passes it as is and sets no Content-Type, so
 * the native networking layer adds the multipart boundary.
 */
async function upload(type: string, id: number, uri: string) {
  const { data, response } = await client.POST('/api/items/{type}/{id}/image', {
    params: { path: { type, id } },
    body: { image: uri }, // typed placeholder, replaced by the form below
    bodySerializer: () => uploadForm(uri),
  });
  if (!data) throw new HttpError(response.status);
}

async function remove(type: string, id: number) {
  const { data, response } = await client.DELETE('/api/items/{type}/{id}/image', {
    params: { path: { type, id } },
  });
  if (!data) throw new HttpError(response.status);
}

/**
 * D-22: runs after the item is saved. Never throws: a failed step and its error are returned so the
 * item stays saved and the caller warns (the error picks the message, CACHE-06), the user retries from edit.
 */
export async function applyImage(
  type: string,
  id: number,
  change: ImageChange,
): Promise<{ step: 'upload' | 'removal'; error: unknown } | undefined> {
  if (change === undefined) return undefined;
  try {
    await (change === null ? remove(type, id) : upload(type, id, change));
  } catch (error) {
    return { step: change === null ? 'removal' : 'upload', error };
  }
  return undefined;
}
