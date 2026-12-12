/**
 * Astro's getImage for artwork from the feed or the guests database. In a
 * build, getImage only plans a remote image's transform: Astro fetches the
 * image later, and one it cannot load (a dead link, a page that isn't an
 * image) fails the whole build. So a remote image is read here first, once
 * per URL, and one Astro cannot load is refused like any other getImage
 * error, for the caller to fall back.
 *
 * Server-only.
 */
import { getImage, inferRemoteSize } from 'astro:assets';
import type { UnresolvedImageTransform } from 'astro';

const READ_TIMEOUT_MS = 10_000;

const sizes = new Map<string, Promise<RemoteSize | undefined>>();

export type RemoteSize = { width: number; height: number };

/**
 * A remote image's size, read once per URL; undefined when Astro cannot
 * load it.
 */
export function remoteSize(src: string): Promise<RemoteSize | undefined> {
  if (!sizes.has(src)) {
    sizes.set(
      src,
      Promise.race([
        inferRemoteSize(src).then(
          ({ width, height }) => ({ width, height }),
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
  if (typeof options.src === 'string' && !(await remoteSize(options.src))) {
    throw new Error(`Astro cannot load the image ${options.src}`);
  }
  return getImage(options);
}
