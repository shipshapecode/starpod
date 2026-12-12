import node from '@astrojs/node';
import { defineConfig } from 'astro/config';
import starpod from 'starpod';

import starpodConfig from './starpod.config';

export default defineConfig({
  output: 'static',
  adapter: node({ mode: 'standalone' }),
  site: 'https://fixture.starpod.dev',
  integrations: [
    starpod(starpodConfig, {
      database: true,
      head: [
        { tag: 'meta', attrs: { name: 'fixture-head', content: 'from the head option' } },
        { tag: 'script', content: "document.documentElement.dataset.fixtureHead = 'ran';" }
      ]
    })
  ]
});
