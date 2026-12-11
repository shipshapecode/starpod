/**
 * A sponsor's logo, which sits in a circle: a square SVG, or a square PNG for
 * a sponsor with no SVG. `img` names a file in the site's src/img/sponsors/
 * or is the logo's URL. Any other logo fails the build, so it can't render
 * squashed or blank.
 */
import type { ImageMetadata } from 'astro';

/** How a logo draws: its SVG inline, or an image from a URL. */
export type Logo = { svg: string } | { src: string };

const svgs = import.meta.glob<string>('/src/img/sponsors/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true
});
const pngs = import.meta.glob<ImageMetadata>('/src/img/sponsors/*.png', {
  import: 'default',
  eager: true
});

/** An SVG's width over its height, from its viewBox, else its width and height. */
export function svgAspect(svg: string): number | null {
  const root = /<svg\b[^>]*>/i.exec(svg)?.[0] ?? '';
  const attribute = (name: string) =>
    new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(root)?.[1];
  const box = attribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
  if (box?.length === 4 && box[2]! > 0 && box[3]! > 0) {
    return box[2]! / box[3]!;
  }
  const width = parseFloat(attribute('width') ?? '');
  const height = parseFloat(attribute('height') ?? '');
  return width > 0 && height > 0 ? width / height : null;
}

/** Square to within 1%, which allows for rounding in an exported viewBox. */
const isSquare = (aspect: number | null) => aspect !== null && Math.abs(aspect - 1) <= 0.01;

export function sponsorLogo(sponsor: { name: string; img: string | null }): Logo | null {
  const { img, name } = sponsor;
  if (!img) {
    return null;
  }
  const fail = (problem: string): never => {
    throw new Error(
      `[starpod] ${name}'s logo, ${img}, ${problem}. A sponsor logo is a square SVG, or a square PNG if the sponsor has no SVG.`
    );
  };
  if (/^https?:\/\//i.test(img)) {
    return /\.(svg|png)$/i.test(new URL(img).pathname)
      ? { src: img }
      : fail('is not an SVG or PNG');
  }
  const path = `/src/img/sponsors/${img}`;
  if (/\.svg$/i.test(img)) {
    const svg = svgs[path] ?? fail('is not in src/img/sponsors/');
    return isSquare(svgAspect(svg)) ? { svg } : fail('is not square');
  }
  if (/\.png$/i.test(img)) {
    const png = pngs[path] ?? fail('is not in src/img/sponsors/');
    return isSquare(png.width / png.height) ? { src: png.src } : fail('is not square');
  }
  return fail('is not an SVG or PNG');
}
