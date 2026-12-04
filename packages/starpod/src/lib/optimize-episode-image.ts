export async function optimizeImage(
  image?: string,
  options?: { height?: number; width?: number }
) {
  if (image) {
    try {
      const { getLoadableImage } = await import('./remote-image');
      const optimizedImage = await getLoadableImage({
        src: image,
        // Vercel's image CDN picks its own format; sharp encodes WebP far
        // faster than AVIF, at build time and in dev.
        format: 'webp',
        height: options?.height ?? 160,
        width: options?.width ?? 160,
        quality: 75
      });

      return optimizedImage.src;
    } catch {
      return image;
    }
  }
}
