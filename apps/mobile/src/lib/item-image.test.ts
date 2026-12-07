import { createApiClient } from '@alacarte/api-client';
import { HttpError } from '@alacarte/domain';
import { applyImage, MAX_SIDE, prepareImage, QUALITY, resizeFor } from './item-image';
import { timeoutMiddleware } from './timeout';

// Required, not imported: tsc would type-check expo's own source file.
const { convertFormDataAsync } = require('expo/src/winter/fetch/convertFormData') as {
  convertFormDataAsync(form: FormData): Promise<{ body: Uint8Array }>;
};

const mockManipulate = jest.fn();
jest.mock('expo-image-manipulator', () => ({
  ImageManipulator: { manipulate: (...a: unknown[]) => mockManipulate(...a) },
  SaveFormat: { JPEG: 'jpeg' },
}));

// The native `File` needs the device. This stand-in has what expo's `fetch` reads from a Blob-like part.
jest.mock('expo-file-system', () => ({
  File: class {
    name = 'a.jpg';
    type = 'image/jpeg';
    bytes = async () => new Uint8Array([1, 2, 3]);
  },
}));

const mockFetch = jest.fn();
let mockClient: ReturnType<typeof createApiClient>['client'];
jest.mock('./api', () => ({
  get client() {
    return mockClient;
  },
}));

// React Native ships whatwg-fetch's Request/Response/Headers and its own FormData; Jest's Node globals
// are neither. Swap them in to build the request the way a device does. The send itself is faked
// (`mockFetch`), so only the form's serialization below runs expo's real code.
const nodeGlobals = { ...globalThis } as Record<string, unknown>;
beforeAll(() => {
  const resolve = (require as unknown as { resolve: (id: string, o: object) => string }).resolve;
  const wf = require(resolve('whatwg-fetch', { paths: [resolve('react-native', {})] }));
  Object.assign(globalThis, {
    Request: wf.Request,
    Response: wf.Response,
    Headers: wf.Headers,
    FormData: require('react-native/Libraries/Network/FormData').default,
  });
  // jest-expo stubs expo's FormData patch out; expo's `fetch` relies on it on a device.
  jest.requireActual('expo/src/winter/FormData').installFormDataPatch(FormData);
});
afterAll(() => {
  for (const k of ['Request', 'Response', 'Headers', 'FormData']) {
    (globalThis as Record<string, unknown>)[k] = nodeGlobals[k];
  }
});

const json = (status: number, body: object) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  jest.clearAllMocks();
  // Real openapi-fetch client and middleware, only the network is faked.
  globalThis.fetch = mockFetch; // openapi-fetch reads the global at creation
  mockClient = createApiClient('http://api.test').client;
  mockClient.use({
    onRequest({ request }) {
      request.headers.set('Authorization', 'Bearer t');
      return request;
    },
  });
  mockClient.use(timeoutMiddleware());
});

describe('resizeFor (IMG-03)', () => {
  it('leaves an image within the limit alone', () => {
    expect(resizeFor(1920, 1080)).toBeUndefined();
    expect(resizeFor(800, 1920)).toBeUndefined();
  });
  it('brings the longest side to the limit', () => {
    expect(resizeFor(4000, 3000)).toEqual({ width: MAX_SIDE });
    expect(resizeFor(3000, 4000)).toEqual({ height: MAX_SIDE });
    expect(resizeFor(5000, 5000)).toEqual({ width: MAX_SIDE });
  });
});

describe('prepareImage', () => {
  const run = (width: number, height: number) => {
    const save = jest.fn().mockResolvedValue({ uri: 'file:///out.jpg' });
    const context = { resize: jest.fn(), renderAsync: async () => ({ saveAsync: save }) };
    mockManipulate.mockReturnValue(context);
    return { context, save, result: prepareImage('file:///in.png', width, height) };
  };
  it('resizes a large image and saves JPEG at quality 85', async () => {
    const { context, save, result } = run(4000, 3000);
    await expect(result).resolves.toBe('file:///out.jpg');
    expect(mockManipulate).toHaveBeenCalledWith('file:///in.png');
    expect(context.resize).toHaveBeenCalledWith({ width: 1920 });
    expect(save).toHaveBeenCalledWith({ compress: QUALITY, format: 'jpeg' });
    expect(QUALITY).toBe(0.85);
  });
  it('still re-encodes a small image without resizing it', async () => {
    const { context, save, result } = run(800, 600);
    await result;
    expect(context.resize).not.toHaveBeenCalled();
    expect(save).toHaveBeenCalled();
  });
});

describe('upload request (multipart on React Native)', () => {
  it('sends a FormData `image` part expo fetch can read, with the auth header and no JSON content type', async () => {
    mockFetch.mockResolvedValue(json(200, { image_url: 'u', message: 'ok' }));
    await expect(applyImage('cheese', 7, 'file:///a.jpg')).resolves.toBeUndefined();
    const request = mockFetch.mock.calls[0][0] as Request & { _bodyInit?: unknown };
    expect(request.method).toBe('POST');
    expect(request.url).toBe('http://api.test/api/items/cheese/7/image');
    expect(request.headers.get('Authorization')).toBe('Bearer t');
    expect(request.headers.get('Content-Type') ?? '').not.toContain('json');
    expect(request._bodyInit).toBeInstanceOf(FormData);
    // What expo's `fetch` sends: a RN `{uri, name, type}` part is rejected before any request, a File is read.
    const { body } = await convertFormDataAsync(request._bodyInit as FormData);
    const text = String.fromCharCode(...body);
    expect(text).toContain('name="image"; filename="a.jpg"');
    expect(text).toContain('content-type: image/jpeg');
    const rn = new FormData();
    rn.append('image', {
      uri: 'file:///a.jpg',
      name: 'image.jpg',
      type: 'image/jpeg',
    } as unknown as Blob);
    await expect(convertFormDataAsync(rn)).rejects.toThrow('Unsupported FormDataPart');
  });
});

describe('applyImage (D-22: after the item is saved, never throws)', () => {
  it('does nothing when the image is untouched', async () => {
    await expect(applyImage('cheese', 7, undefined)).resolves.toBeUndefined();
    expect(mockFetch).not.toHaveBeenCalled();
  });
  it('removes with DELETE', async () => {
    mockFetch.mockResolvedValue(json(200, { message: 'ok' }));
    await expect(applyImage('cheese', 7, null)).resolves.toBeUndefined();
    const request = mockFetch.mock.calls[0][0] as Request;
    expect(request.method).toBe('DELETE');
    expect(request.url).toBe('http://api.test/api/items/cheese/7/image');
  });
  it('reports a failed upload (HTTP error or no response)', async () => {
    mockFetch.mockResolvedValueOnce(json(400, { error: 'too big' }));
    await expect(applyImage('cheese', 7, 'file:///a.jpg')).resolves.toEqual({
      step: 'upload',
      error: new HttpError(400),
    });
    const offline = new TypeError('Network request failed');
    mockFetch.mockRejectedValueOnce(offline);
    await expect(applyImage('cheese', 7, 'file:///a.jpg')).resolves.toEqual({
      step: 'upload',
      error: offline,
    });
  });
  it('reports a failed removal', async () => {
    mockFetch.mockResolvedValue(json(500, { error: 'boom' }));
    await expect(applyImage('cheese', 7, null)).resolves.toEqual({
      step: 'removal',
      error: new HttpError(500),
    });
  });
});
