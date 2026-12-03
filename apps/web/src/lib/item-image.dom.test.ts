// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { prepareImage, QUALITY } from './item-image';

// jsdom has neither `createImageBitmap` nor a canvas: stub the three calls `prepareImage` makes.
const draw = { fillRect: vi.fn(), drawImage: vi.fn(), fillStyle: '' };
const close = vi.fn();
const toBlob = vi.fn((done: (b: Blob | null) => void) =>
  done(new Blob(['x'], { type: 'image/jpeg' })),
);
let canvas: HTMLCanvasElement;

const stub = (width: number, height: number) => {
  vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width, height, close }));
  const real = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
    if (tag !== 'canvas') return real(tag);
    canvas = real('canvas');
    Object.assign(canvas, { getContext: () => draw, toBlob });
    return canvas;
  });
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('prepareImage', () => {
  it('downscales a large image and encodes JPEG at quality 85 under a fixed name', async () => {
    stub(4000, 3000);
    const out = await prepareImage(new File(['png'], 'photo.png', { type: 'image/png' }));
    expect([canvas.width, canvas.height]).toEqual([1920, 1440]);
    expect(draw.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1920, 1440);
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', QUALITY);
    expect(QUALITY).toBe(0.85);
    expect([out.name, out.type]).toEqual(['image.jpg', 'image/jpeg']);
    expect(close).toHaveBeenCalled();
  });
  it('still re-encodes a small image at its own size, on a white background', async () => {
    stub(800, 600);
    await prepareImage(new File(['png'], 'a.png'));
    expect([canvas.width, canvas.height]).toEqual([800, 600]);
    expect(draw.fillStyle).toBe('white');
    expect(draw.fillRect).toHaveBeenCalledWith(0, 0, 800, 600);
  });
  it('rejects, and releases the bitmap, when encoding fails', async () => {
    stub(800, 600);
    toBlob.mockImplementationOnce((done) => done(null));
    await expect(prepareImage(new File(['x'], 'a.png'))).rejects.toThrow();
    expect(close).toHaveBeenCalled();
  });
});
