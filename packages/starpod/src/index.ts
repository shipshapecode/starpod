import { readFileSync } from 'node:fs';
import { readdir, readFile, rm } from 'node:fs/promises';
import { resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';

import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import type {
  AstroConfig,
  AstroIntegration,
  AstroIntegrationLogger
} from 'astro';
import { fontProviders } from 'astro/config';
import * as pagefind from 'pagefind';
import type { Plugin as VitePlugin } from 'vite';

import { parse } from 'valibot';

import { CastFileSchema, type CastFile } from './cast-file';
import { validateHead, type HeadEntry } from './head';
import { withTranscriptTimestamps } from './markdown-processor';
import type { SearchRecord } from './pages/_starpod/search-records.json';
import { validateStarpodConfig, type StarpodConfig } from './utils/config';
import {
  main as applyVercelMarkdownNegotiation,
  pagesToMarkdownPaths
} from './vercel-md-negotiation.mjs';

/**
 * Built-in components a site may replace via `options.components`. Each maps
 * to the default implementation shipped with the package; call sites import
 * them through `virtual:starpod/components/<Name>` so an override swaps the
 * module everywhere at once.
 */
const OVERRIDABLE_COMPONENTS = {
  Breadcrumbs: './components/Breadcrumbs.astro',
  EpisodeList: './components/EpisodeList.astro',
  Hosts: './components/Hosts.astro',
  InfoCard: './components/InfoCard.astro',
  LargePlatforms: './components/LargePlatforms.astro',
  NotFoundContent: './components/NotFoundContent.astro',
  Platforms: './components/Platforms.astro',
  ShowArtwork: './components/ShowArtwork.astro'
} as const;

export type OverridableComponent = keyof typeof OVERRIDABLE_COMPONENTS;

export interface StarpodOptions {
  /**
   * Enable the Turso/Drizzle database for per-episode guests and sponsors.
   * Requires `ASTRO_DB_REMOTE_URL` and `ASTRO_DB_APP_TOKEN`. When disabled
   * (the default), episode pages simply render without the guests and
   * sponsors sections.
   */
  database?: boolean;
  /**
   * A file of every episode's guests and sponsors (see `src/cast-file.ts`),
   * for a site without the database, e.g. `'./cast.json'`. Read when the
   * site builds; resolved from the project root.
   */
  cast?: string;
  /**
   * Replace built-in components with your own, e.g.
   * `{ Hosts: './src/components/MyHosts.astro' }`. Paths are resolved from
   * the project root.
   */
  components?: Partial<Record<OverridableComponent, string>>;
  /**
   * Extra stylesheets loaded after the built-in styles, e.g.
   * `['./src/styles/theme.css']`. Paths are resolved from the project root.
   */
  customCss?: string[];
  /**
   * Extra tags for every page's `<head>`, after Starpod's own, e.g.
   * `[{ tag: 'meta', attrs: { name: 'robots', content: 'noindex' } }]`.
   * A tag is `link`, `meta`, `noscript`, `script` or `style`; Starpod writes
   * the title, description and social cards itself.
   */
  head?: Array<HeadEntry>;
}

/** The cast file, parsed; a malformed one fails the build rather than dropping people. */
function readCastFile(rootDir: string, path: string | undefined): CastFile | null {
  if (!path) {
    return null;
  }
  const file = resolvePath(rootDir, path);
  try {
    return parse(CastFileSchema, JSON.parse(readFileSync(file, 'utf8')));
  } catch (error) {
    throw new Error(`[starpod] The cast file ${file} could not be read.`, { cause: error });
  }
}

const VIRTUAL_CONFIG_ID = 'virtual:starpod/config';
const RESOLVED_VIRTUAL_CONFIG_ID = '\0' + VIRTUAL_CONFIG_ID;
const VIRTUAL_USER_CSS_ID = 'virtual:starpod/user-css';
const RESOLVED_VIRTUAL_USER_CSS_ID = '\0' + VIRTUAL_USER_CSS_ID;
const VIRTUAL_COMPONENT_PREFIX = 'virtual:starpod/components/';

/**
 * Serves the virtual modules that connect the consuming site to the package:
 * the validated config (plus feature flags), user CSS, and component
 * overrides.
 */
function starpodVitePlugin(
  config: StarpodConfig,
  options: StarpodOptions,
  root: URL,
  onVercel: () => boolean
): VitePlugin {
  const rootDir = fileURLToPath(root);

  return {
    name: 'starpod',
    resolveId(id) {
      if (id === VIRTUAL_CONFIG_ID) {
        return RESOLVED_VIRTUAL_CONFIG_ID;
      }
      if (id === VIRTUAL_USER_CSS_ID) {
        return RESOLVED_VIRTUAL_USER_CSS_ID;
      }
      if (id.startsWith(VIRTUAL_COMPONENT_PREFIX)) {
        const name = id.slice(
          VIRTUAL_COMPONENT_PREFIX.length
        ) as OverridableComponent;
        const defaultPath = OVERRIDABLE_COMPONENTS[name];
        if (!defaultPath) {
          throw new Error(
            `[starpod] Unknown component "${name}". Overridable components: ${Object.keys(OVERRIDABLE_COMPONENTS).join(', ')}`
          );
        }
        const override = options.components?.[name];
        return override
          ? resolvePath(rootDir, override)
          : fileURLToPath(new URL(defaultPath, import.meta.url));
      }
    },
    load(id) {
      if (id === RESOLVED_VIRTUAL_CONFIG_ID) {
        return [
          `export default ${JSON.stringify(config)};`,
          `export const database = ${options.database === true};`,
          `export const castFile = ${JSON.stringify(readCastFile(rootDir, options.cast))};`,
          `export const vercel = ${onVercel()};`,
          `export const head = ${JSON.stringify(options.head ?? [])};`
        ].join('\n');
      }
      if (id === RESOLVED_VIRTUAL_USER_CSS_ID) {
        const imports = (options.customCss ?? []).map(
          (css) =>
            `import ${JSON.stringify(
              css.startsWith('.') ? resolvePath(rootDir, css) : css
            )};`
        );
        return imports.join('\n') || 'export {};';
      }
    }
  };
}

/**
 * Every route the integration injects, mirroring the file-based routes the
 * pages had when they lived in the consuming site's `src/pages`.
 */
const ROUTES: Array<{ pattern: string; entrypoint: string }> = [
  { pattern: '/', entrypoint: 'index.astro' },
  { pattern: '/index.html.md', entrypoint: 'index.html.md.ts' },
  { pattern: '/contact.html.md', entrypoint: 'contact.html.md.ts' },
  { pattern: '/404', entrypoint: '404.astro' },
  { pattern: '/[...notFound]', entrypoint: '[...notFound].astro' },
  { pattern: '/[episode]', entrypoint: '[episode].astro' },
  { pattern: '/[episode].html.md', entrypoint: '[episode].html.md.ts' },
  { pattern: '/about', entrypoint: 'about.astro' },
  { pattern: '/about.html.md', entrypoint: 'about.html.md.ts' },
  { pattern: '/contact', entrypoint: 'contact.astro' },
  {
    pattern: '/episodes-index.html.md',
    entrypoint: 'episodes-index.html.md.ts'
  },
  { pattern: '/for-llms', entrypoint: 'for-llms.astro' },
  { pattern: '/for-llms.html.md', entrypoint: 'for-llms.html.md.ts' },
  { pattern: '/llms.txt', entrypoint: 'llms.txt.ts' },
  { pattern: '/openapi.json', entrypoint: 'openapi.json.ts' },
  { pattern: '/robots.txt', entrypoint: 'robots.txt.ts' },
  { pattern: '/api/contact', entrypoint: 'api/contact.ts' },
  {
    pattern: '/api/episodes/[page].json',
    entrypoint: 'api/episodes/[page].json.ts'
  },
  {
    pattern: '/api/cues/[episode].json',
    entrypoint: 'api/cues/[episode].json.ts'
  },
  {
    pattern: '/api/episodes/search.json',
    entrypoint: 'api/episodes/search.json.ts'
  },
  { pattern: '/api/palette.json', entrypoint: 'api/palette.json.ts' }
];

// Widths Starpod's own images ask for. Vercel's image CDN serves only the
// widths in the adapter's imagesConfig.sizes and snaps any other request to
// the nearest one (down, on a tie), so a list missing these serves the stage
// art and host photos visibly soft on high-density screens.
const IMAGE_WIDTHS = [160, 320, 640, 960];

function warnOnVercelImageSizes(
  config: AstroConfig,
  logger: AstroIntegrationLogger,
  onVercel: boolean
) {
  if (!onVercel) {
    return;
  }
  // A service set as { entrypoint } alone, or split into build and runtime
  // targets, may carry no config at all.
  const service = config.image.service;
  const target = 'config' in service ? service : service.build;
  const sizes: unknown = target?.config?.sizes;
  if (!Array.isArray(sizes)) {
    return;
  }
  const missing = IMAGE_WIDTHS.filter((width) => !sizes.includes(width));
  if (missing.length) {
    logger.warn(
      `Vercel's imagesConfig.sizes is missing ${missing.join(', ')}, widths Starpod's images ask for; Vercel serves the nearest listed width instead, so artwork can look soft. Use sizes: [160, 320, 640, 960, 1280, 1920].`
    );
  }
}

// Built by `astro build` only: the episodes the show-notes index is made
// from. The build hook indexes it, then deletes it so it does not ship.
const SEARCH_RECORDS = '_starpod/search-records.json';

/**
 * Write the Pagefind index the search palette's "In show notes" results come
 * from, out of the records route's episodes, to `<dir>/pagefind`. Indexing
 * records rather than pages keeps transcripts, players and navigation out.
 * Throws if Pagefind reports an error: a site whose index silently went
 * missing would only find titles.
 */
async function writeSearchIndex(dir: URL, logger: AstroIntegrationLogger) {
  const recordsFile = new URL(SEARCH_RECORDS, dir);
  const records = JSON.parse(
    await readFile(recordsFile, 'utf8')
  ) as Array<SearchRecord>;
  const fail = (step: string, errors: string[]) => {
    if (errors.length) {
      throw new Error(`[starpod] Pagefind ${step}: ${errors.join('; ')}`);
    }
  };
  const { errors, index } = await pagefind.createIndex();
  fail('createIndex', errors);
  if (!index) {
    throw new Error('[starpod] Pagefind createIndex returned no index');
  }
  try {
    for (const { url, slug, title, content } of records) {
      const added = await index.addCustomRecord({
        url,
        content,
        language: 'en',
        meta: { title },
        // So the palette can leave out the episodes it already shows.
        filters: { slug: [slug] }
      });
      fail(`addCustomRecord ${url}`, added.errors);
    }
    const written = await index.writeFiles({
      outputPath: fileURLToPath(new URL('pagefind', dir))
    });
    fail('writeFiles', written.errors);
  } finally {
    await pagefind.close();
  }
  await removeUnusedPagefindFiles(new URL('pagefind/', dir));
  await rm(new URL('_starpod', dir), { recursive: true, force: true });
  logger.info(`Indexed ${records.length} episodes' show notes for search`);
}

// What writeFiles emits that the palette never loads: Pagefind's own search
// widgets and highlighter, and the wasm for pages with no language (every
// record is 'en').
const UNUSED_PAGEFIND_FILE =
  /^(?:pagefind-(?:ui|component-ui|modular-ui)\.(?:js|css)|pagefind-highlight\.js|wasm\.unknown\.pagefind)$/;

async function removeUnusedPagefindFiles(pagefindDir: URL) {
  for (const name of await readdir(pagefindDir)) {
    if (UNUSED_PAGEFIND_FILE.test(name)) {
      await rm(new URL(name, pagefindDir));
    }
  }
}

const MISSING_CONFIG_MESSAGE = `[starpod] Missing podcast config.

Create starpod.config.ts at your project root:

  import { defineStarpodConfig } from 'starpod/config';

  export default defineStarpodConfig({
    blurb: 'A one-line tagline for your show.',
    description: 'A few sentences about your show.',
    hosts: [{ name: 'Your Name', bio: 'A short bio.', img: 'your-name.jpg' }],
    platforms: {},
    rssFeed: 'https://example.com/feed.xml'
  });

Then pass it to the integration in astro.config.mjs:

  import starpodConfig from './starpod.config';

  export default defineConfig({
    integrations: [starpod(starpodConfig)]
  });
`;

export default function starpod(
  config?: StarpodConfig,
  options: StarpodOptions = {}
): AstroIntegration {
  if (!config) {
    // `astro add starpod` writes `starpod()` with no arguments; fail with
    // instructions rather than a crash deeper in the build.
    throw new Error(MISSING_CONFIG_MESSAGE);
  }
  // Validated here too so configs that skipped defineStarpodConfig still
  // get checked.
  const starpodConfig = validateStarpodConfig(config);
  const starpodOptions = { ...options, head: validateHead(options.head) };
  let projectRoot: URL;
  // The site picks its adapter in astro.config.mjs; Starpod only reads it.
  // Known once astro:config:done runs, before any module loads.
  let onVercel = false;

  // Starpod calls the sitemap integration's hooks itself instead of adding it
  // through updateConfig(). Integrations added that way run after the Vercel
  // adapter has copied the static files to .vercel/output/static, so the
  // sitemap never got deployed. Starpod's own build:done runs before that copy.
  const sitemapHooks = sitemap({
    filter: (page) => {
      const pathname = new URL(page).pathname;
      // Exclude episode number pages and only include slug pages.
      return !/^\/\d+\/?$/.test(pathname);
    }
  }).hooks as Record<
    string,
    ((options: unknown) => void | Promise<void>) | undefined
  >;

  return {
    name: 'starpod',
    hooks: {
      'astro:config:setup': ({
        command,
        config,
        injectRoute,
        updateConfig
      }) => {
        projectRoot = config.root;

        for (const route of ROUTES) {
          injectRoute({
            pattern: route.pattern,
            entrypoint: new URL(`./pages/${route.entrypoint}`, import.meta.url)
          });
        }
        if (command === 'build') {
          injectRoute({
            pattern: `/${SEARCH_RECORDS}`,
            entrypoint: new URL(`./pages/${SEARCH_RECORDS}.ts`, import.meta.url)
          });
        }

        updateConfig({
          build: {
            inlineStylesheets: 'auto'
          },
          // Astro 7's default, 'jsx', drops the whitespace between inline
          // elements on separate lines, which Starpod's markup relies on.
          compressHTML: true,
          experimental: {
            clientPrerender: true
          },
          fonts: [
            // UI and display.
            {
              provider: fontProviders.google(),
              name: 'Familjen Grotesk',
              cssVariable: '--astro-font-familjen',
              formats: ['woff2'],
              styles: ['normal'],
              subsets: ['latin'],
              weights: ['400 700']
            },
            // One face per voice in the live transcript. Archivo's width axis
            // lets the live line swell; Young Serif is the second voice.
            {
              provider: fontProviders.google(),
              name: 'Archivo',
              cssVariable: '--astro-font-archivo',
              formats: ['woff2'],
              styles: ['normal'],
              subsets: ['latin'],
              weights: ['400 900'],
              options: {
                experimental: { variableAxis: { wdth: [[62, 125]] } }
              }
            },
            {
              provider: fontProviders.google(),
              name: 'Young Serif',
              cssVariable: '--astro-font-young-serif',
              formats: ['woff2'],
              styles: ['normal'],
              subsets: ['latin'],
              weights: ['400']
            }
          ],
          image: {
            remotePatterns: [{ protocol: 'https' }, { protocol: 'http' }]
          },
          integrations: [
            preact({
              // The preset's default exclude is /node_modules/, which would
              // skip this package's own .tsx components when starpod is
              // installed as a dependency. Exclude everything else but keep
              // starpod's sources in the Preact JSX transform.
              exclude: [/node_modules(?!.*[\\/]starpod[\\/])/]
            })
          ],
          markdown: {
            processor: withTranscriptTimestamps(config.markdown.processor)
          },
          prefetch: {
            prefetchAll: true,
            defaultStrategy: 'viewport'
          },
          trailingSlash: 'never',
          vite: {
            build: {
              // Vite 8 minifies CSS with Lightning CSS, which rejects
              // `@container anchored(...)` queries.
              cssMinify: 'esbuild'
            },
            plugins: [
              tailwindcss(),
              starpodVitePlugin(
                starpodConfig,
                starpodOptions,
                config.root,
                () => onVercel
              )
            ]
          }
        });
      },
      'astro:routes:resolved': (options) =>
        sitemapHooks['astro:routes:resolved']?.(options),
      'astro:config:done': async (options) => {
        const { config, logger } = options;
        await sitemapHooks['astro:config:done']?.(options);
        onVercel = config.adapter?.name === '@astrojs/vercel';
        warnOnVercelImageSizes(config, logger, onVercel);
      },
      'astro:build:done': async (options) => {
        const { dir, assets, logger } = options;
        await sitemapHooks['astro:build:done']?.(options);
        // Before the Vercel adapter copies `dir` to .vercel/output/static.
        await writeSearchIndex(dir, logger);
        if (!onVercel) {
          return;
        }
        // Injects `Accept: text/markdown` content-negotiation routes into the
        // Vercel build output. The adapter runs
        // first in astro:build:done (Astro unshifts it), so config.json exists
        // here — but the static dir is only copied afterwards, so the markdown
        // twin paths are derived from the build's generated assets, not the
        // filesystem.
        const outputBase = fileURLToPath(dir);
        const generated = [...assets.values()]
          .flat()
          .map((url) => fileURLToPath(url).slice(outputBase.length));
        applyVercelMarkdownNegotiation(
          fileURLToPath(new URL('./.vercel/output', projectRoot)),
          pagesToMarkdownPaths(generated)
        );
      }
    }
  };
}

export {
  defineStarpodConfig,
  type Host,
  type StarpodConfig
} from './utils/config';
