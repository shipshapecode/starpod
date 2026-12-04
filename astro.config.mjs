import process from 'node:process';

import node from '@astrojs/node';
import vercel from '@astrojs/vercel';
import { defineConfig } from 'astro/config';
import starpod from 'starpod';

import starpodConfig from './starpod.config';

const imagesConfig = {
  formats: ['image/avif'],
  minimumCacheTTL: 3600,
  remotePatterns: [{ protocol: 'https' }, { protocol: 'http' }],
  sizes: [160, 320, 640, 1280]
};

// CI's e2e suite builds for Node, which `astro preview` serves.
const e2e = !!process.env.E2E_PRODUCTION;

// https://astro.build/config
export default defineConfig({
  output: 'static',
  adapter: e2e
    ? node({ mode: 'standalone' })
    : vercel({
        imageService: true,
        imagesConfig,
        webAnalytics: { enabled: true }
      }),
  /* Vercel's image service writes the same /_vercel/image URLs, so the e2e
     build resizes no images, which takes minutes with sharp. */
  image: e2e
    ? {
        service: {
          entrypoint: '@astrojs/vercel/build-image-service',
          config: imagesConfig
        },
        breakpoints: imagesConfig.sizes
      }
    : undefined,
  site: 'https://whiskey.fm',
  integrations: [starpod(starpodConfig, { database: true })],
  // These were specific redirects we needed for our podcast, if you do not have any routes to redirect, you can safely remove this.
  redirects: {
    '/hot-takes-tan-stack-and-open-source-with-tanner-linsley':
      '/hot-takes-tanstack-and-open-source-with-tanner-linsley',
    '/creating-code-pen-tackling-tailwind-and-keeping-it-simple-with-chris-coyier':
      'creating-codepen-tackling-tailwind-and-keeping-it-simple-with-chris-coyier',
    '/coding-languages-ai-and-the-evolution-of-game-development-with-phillip-winston':
      '/coding-languages-ai-and-the-evolution-of-game-development-with-philip-winston'
  }
});
