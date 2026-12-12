import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/unit/test-setup.ts'],
    globals: true,
    exclude: ['**/node_modules/**', '**/dist/**'],
    include: ['tests/unit/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}']
  },
  resolve: {
    alias: {
      '@': '/src',
      // Resolve package-internal imports as filesystem paths so
      // directory-index imports (e.g. .../player/Slider) work in tests.
      'starpod/src': fileURLToPath(
        new URL('./packages/starpod/src', import.meta.url)
      ),
      // Outside Astro there is no integration to provide the virtual config
      // module, so tests resolve it straight to the site's config file.
      'virtual:starpod/config': fileURLToPath(
        new URL('./starpod.config.ts', import.meta.url)
      ),
      // The cast source's loader, likewise: none, unless a test mocks it.
      'virtual:starpod/cast': fileURLToPath(
        new URL('./tests/unit/stubs/starpod-cast.ts', import.meta.url)
      ),
      // Content collections exist only inside an Astro build; tests mock them.
      'astro:content': fileURLToPath(
        new URL('./tests/unit/stubs/astro-content.ts', import.meta.url)
      ),
      // Image services exist only inside an Astro build; tests stub getImage.
      'astro:assets': fileURLToPath(
        new URL('./tests/unit/stubs/astro-assets.ts', import.meta.url)
      ),
      // The dock navigates with Astro's client router; tests stub it.
      'astro:transitions/client': fileURLToPath(
        new URL('./tests/unit/stubs/astro-transitions-client.ts', import.meta.url)
      )
    }
  }
});
