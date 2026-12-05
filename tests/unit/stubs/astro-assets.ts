import { inferRemoteSize as probe } from 'astro/assets/utils/inferRemoteSize.js';

// Astro's own probe, with the remote patterns the integration configures.
export const inferRemoteSize = (url: string) =>
  probe(url, {
    domains: [],
    remotePatterns: [{ protocol: 'https' }, { protocol: 'http' }]
  });

// Names the image Astro would transform, as getImage does in a build.
export async function getImage({ src }: { src: string }) {
  return { src: `/_image?href=${encodeURIComponent(src)}` };
}
