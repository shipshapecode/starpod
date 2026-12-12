import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const getImage = vi.hoisted(() => vi.fn());

vi.mock('astro:assets', async (importOriginal) => {
  const assets = await importOriginal<typeof import('astro:assets')>();
  getImage.mockImplementation(assets.getImage);
  return { ...assets, getImage };
});

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40"/></svg>';

const ROUTES: Record<string, () => Response> = {
  'https://art.example/flat.svg': () =>
    new Response(
      '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="40" viewBox="0 0 40 40"/>',
      { headers: { 'content-type': 'image/svg+xml' } }
    ),
  'https://art.example/face.svg': () =>
    new Response(SVG, { headers: { 'content-type': 'image/svg+xml' } }),
  'https://art.example/ep.png': () =>
    new Response(PNG, { headers: { 'content-type': 'image/png' } }),
  'https://art.example/moved.png': () =>
    new Response(null, {
      status: 307,
      headers: { location: 'https://s3.example/ep.png?signed=1' }
    }),
  'https://s3.example/ep.png?signed=1': () => new Response(PNG),
  'https://art.example/page.png': () =>
    new Response('<html>Moved</html>', {
      headers: { 'content-type': 'text/html' }
    })
};

const fetchMock = vi.fn(async (request: Request) => {
  if (request.url === 'https://art.example/stalled.png') {
    return new Promise<Response>(() => {});
  }
  const response =
    ROUTES[request.url]?.() ?? new Response(null, { status: 404 });
  // A fetched response carries its URL, which Astro checks against the allowed hosts.
  return Object.defineProperty(response, 'url', { value: request.url });
});

async function optimize(url: string) {
  const { optimizeImage } =
    await import('starpod/src/lib/optimize-episode-image');
  return optimizeImage(url);
}

describe('remote artwork', () => {
  beforeEach(() => {
    vi.resetModules();
    getImage.mockClear();
    fetchMock.mockClear();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('is optimized when Astro can load it, through redirects too', async () => {
    expect(await optimize('https://art.example/ep.png')).toBe(
      '/_image?href=https%3A%2F%2Fart.example%2Fep.png'
    );
    expect(await optimize('https://art.example/moved.png')).toBe(
      '/_image?href=https%3A%2F%2Fart.example%2Fmoved.png'
    );
  });

  it('falls back to its own URL, never reaching Astro, when it is missing', async () => {
    expect(await optimize('https://art.example/missing.png')).toBe(
      'https://art.example/missing.png'
    );
    expect(getImage).not.toHaveBeenCalled();
  });

  it('falls back when the URL answers with something that is not an image', async () => {
    expect(await optimize('https://art.example/page.png')).toBe(
      'https://art.example/page.png'
    );
    expect(getImage).not.toHaveBeenCalled();
  });

  it('falls back when its host stalls', async () => {
    vi.useFakeTimers();
    const optimized = optimize('https://art.example/stalled.png');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await optimized).toBe('https://art.example/stalled.png');
    expect(getImage).not.toHaveBeenCalled();
  });

  it('falls back to its own URL, never reaching Astro, when it is an SVG', async () => {
    expect(await optimize('https://art.example/face.svg')).toBe(
      'https://art.example/face.svg'
    );
    expect(getImage).not.toHaveBeenCalled();
  });

  it('is fetched once however many times a build asks for it', async () => {
    const { optimizeImage } =
      await import('starpod/src/lib/optimize-episode-image');
    await Promise.all([
      optimizeImage('https://art.example/ep.png'),
      optimizeImage('https://art.example/ep.png', { width: 960, height: 960 }),
      optimizeImage('https://art.example/missing.png'),
      optimizeImage('https://art.example/missing.png')
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(getImage).toHaveBeenCalledTimes(2);
  });
});

describe('a face from a URL', () => {
  beforeEach(() => {
    vi.resetModules();
    getImage.mockClear();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function face(url: string) {
    const { faceOf } = await import('starpod/src/lib/people');
    return faceOf(url, 40);
  }

  it('is WebP from a raster image', async () => {
    expect(await face('https://art.example/ep.png')).toBe(
      '/_image?href=https%3A%2F%2Fart.example%2Fep.png'
    );
    expect(getImage).toHaveBeenCalledWith(
      expect.objectContaining({ format: 'webp' })
    );
  });

  it('is an SVG as it is, never converted', async () => {
    expect(await face('https://art.example/face.svg')).toBe(
      'https://art.example/face.svg'
    );
    expect(getImage).not.toHaveBeenCalled();
  });

  it('has no size, like a missing image, when it is 0 wide', async () => {
    const { remoteSize } = await import('starpod/src/lib/remote-image');
    expect(await remoteSize('https://art.example/flat.svg')).toBeUndefined();
    expect(await remoteSize('https://art.example/face.svg')).toMatchObject({
      width: 40,
      height: 40
    });
  });
});

describe('fitWidth', () => {
  it('scales down to the widest allowed, keeping the shape', async () => {
    const { fitWidth } = await import('starpod/src/lib/remote-image');
    expect(fitWidth({ width: 1920, height: 1080 }, 960)).toEqual({
      width: 960,
      height: 540
    });
  });

  it('never enlarges', async () => {
    const { fitWidth } = await import('starpod/src/lib/remote-image');
    expect(fitWidth({ width: 400, height: 300 }, 960)).toEqual({
      width: 400,
      height: 300
    });
  });

  it('never rounds a very wide image to no height', async () => {
    const { fitWidth } = await import('starpod/src/lib/remote-image');
    expect(fitWidth({ width: 20_000, height: 5 }, 960)).toEqual({
      width: 960,
      height: 1
    });
  });
});
