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

const ROUTES: Record<string, () => Response> = {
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
