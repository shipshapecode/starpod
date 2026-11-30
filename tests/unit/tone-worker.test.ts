import { afterEach, describe, expect, it, vi } from 'vitest';

/** A 16×16 frame: 192 pixels of one colour, 64 of another. */
function frame(common: Array<number>, rare: Array<number>) {
  const data = new Uint8ClampedArray(16 * 16 * 4);
  for (let i = 0; i < 256; i++) {
    data.set([...(i < 192 ? common : rare), 255], i * 4);
  }
  return data;
}

describe('the tone worker', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('draws the frame at 16×16 and posts its common and vivid colours', async () => {
    const drawImage = vi.fn();
    const pixels = frame([40, 40, 48], [200, 30, 30]);
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        getContext() {
          return { drawImage, getImageData: () => ({ data: pixels }) };
        }
      }
    );
    const posted = vi.fn();
    vi.spyOn(self, 'postMessage').mockImplementation(posted);
    await import('starpod/src/components/media/tone-worker');
    const bitmap = { close: vi.fn() };
    (self.onmessage as (event: { data: unknown }) => void)({ data: bitmap });
    expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 16, 16);
    expect(bitmap.close).toHaveBeenCalled();
    expect(posted).toHaveBeenCalledWith({ video: [40, 40, 48], accent: [200, 30, 30] });
  });
});
