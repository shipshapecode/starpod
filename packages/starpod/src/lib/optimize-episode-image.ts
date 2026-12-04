export async function optimizeImage(
  image?: string,
  options?: { height?: number; width?: number }
) {
  if (image) {
    try {
      const { getLoadableImage } = await import('./remote-image');
      const optimizedImage = await getLoadableImage({
        src: image,
        format: 'avif',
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
