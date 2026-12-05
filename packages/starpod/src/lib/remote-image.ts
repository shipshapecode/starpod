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

const loadable = new Map<string, Promise<boolean>>();

function canLoad(src: string): Promise<boolean> {
  if (!loadable.has(src)) {
    loadable.set(
      src,
      Promise.race([
        inferRemoteSize(src).then(
          () => true,
          () => false
        ),
        new Promise<boolean>((resolve) =>
          setTimeout(() => resolve(false), READ_TIMEOUT_MS).unref()
        )
      ])
    );
  }
  return loadable.get(src)!;
}

export async function getLoadableImage(options: UnresolvedImageTransform) {
  if (typeof options.src === 'string' && !(await canLoad(options.src))) {
    throw new Error(`Astro cannot load the image ${options.src}`);
  }
  return getImage(options);
}
