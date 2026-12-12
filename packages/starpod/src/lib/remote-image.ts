/**
 * Astro's getImage for artwork from the feed or the guests database. In a
 * build, getImage only plans a remote image's transform: Astro fetches the
 * image later, and one it cannot load (a dead link, a page that isn't an
 * image) fails the whole build. So a remote image is read here first, once
 * per URL, and one Astro cannot load is refused like any other getImage
 * error, for the caller to fall back, and so is an SVG, which Astro's image
 * service cannot convert to a raster format.
 *
 * Server-only.
 */
import { getImage, inferRemoteSize } from 'astro:assets';
import type { UnresolvedImageTransform } from 'astro';

const READ_TIMEOUT_MS = 10_000;

const sizes = new Map<string, Promise<RemoteSize | undefined>>();

export type RemoteSize = { width: number; height: number; format: string };

const positive = (n: number) => Number.isFinite(n) && n > 0;

/**
 * A remote image's size and format (`svg`, `png`, ...), read once per URL;
 * undefined when Astro cannot load it or it has no area (an SVG can say
 * `width="0"`).
 */
export function remoteSize(src: string): Promise<RemoteSize | undefined> {
  if (!sizes.has(src)) {
    sizes.set(
      src,
      Promise.race([
        inferRemoteSize(src).then(
          ({ width, height, format }) =>
            positive(width) && positive(height)
              ? { width, height, format }
              : undefined,
          () => undefined
        ),
        new Promise<undefined>((resolve) =>
          setTimeout(() => resolve(undefined), READ_TIMEOUT_MS).unref()
        )
      ])
    );
  }
  return sizes.get(src)!;
}

export async function getLoadableImage(options: UnresolvedImageTransform) {
  if (typeof options.src === 'string') {
    const size = await remoteSize(options.src);
    if (!size) {
      throw new Error(`Astro cannot load the image ${options.src}`);
    }
    if (size.format === 'svg') {
      throw new Error(`Astro cannot convert the SVG ${options.src}`);
    }
  }
  return getImage(options);
}

/**
 * A size scaled to at most `maxWidth` wide, never enlarged, keeping its
 * shape; neither side rounds below 1px, however wide or tall the image.
 */
export function fitWidth(
  size: { width: number; height: number },
  maxWidth: number
): { width: number; height: number } {
  const width = Math.max(1, Math.round(Math.min(maxWidth, size.width)));
  return {
    width,
    height: Math.max(1, Math.round((size.height * width) / size.width))
  };
}
