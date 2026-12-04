import node from '@astrojs/node';
import { defineConfig } from 'astro/config';
import starpod from 'starpod';

import starpodConfig from './starpod.config';

export default defineConfig({
  output: 'static',
  adapter: node({ mode: 'standalone' }),
  site: 'https://fixture.starpod.dev',
  integrations: [starpod(starpodConfig, { database: true })]
});
