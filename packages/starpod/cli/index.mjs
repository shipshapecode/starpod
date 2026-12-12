#!/usr/bin/env node
/**
 * The starpod CLI. Currently one command: scaffold a podcast website powered
 * by the starpod Astro integration. Dependency-free on purpose — prompts use
 * node:readline.
 *
 * Usage:
 *   npx starpod new [dir] [--name "My Show"] [--rss <url>]
 *     [--adapter node|vercel] [--database] [--yes]
 */

import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync
} from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const TEMPLATE_DIR = fileURLToPath(new URL('./template', import.meta.url));

/**
 * A new site depends on the starpod that created it, so the config shape the
 * scaffold writes is the one the site installs.
 */
const STARPOD_VERSION = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8')
).version;

/**
 * @starpod/turso versions on its own, so this package can't read its version.
 * Its 1.x line is the one for Starpod 3; move this when it takes a major.
 */
const TURSO_RANGE = '^1.0.0';

const HELP = `starpod — podcast websites from an RSS feed

Usage:
  npx starpod new [dir] [options]

Options:
  --name "My Show"   Podcast name
  --rss <url>        RSS feed URL
  --adapter <name>   Where you deploy: node (default, any Node host) or vercel
  --database         Keep guests & sponsors in a Turso database (@starpod/turso)
  --yes              Skip prompts, accept defaults
`;

const [command, ...args] = process.argv.slice(2);

if (command !== 'new') {
  console.log(HELP);
  process.exit(command === '--help' || command === undefined ? 0 : 1);
}

const flags = new Set(args.filter((a) => a.startsWith('--')));
const positional = args.filter((a) => !a.startsWith('--'));

/**
 * The adapters the scaffold can write, keyed by --adapter value. Node runs
 * anywhere; Vercel adds its image CDN, analytics and Speed Insights, and
 * markdown negotiation for prerendered pages.
 */
const ADAPTERS = {
  node: {
    package: ['@astrojs/node', '^11.1.15'],
    importLine: "import node from '@astrojs/node';",
    call: "node({ mode: 'standalone' })",
    scripts: { start: 'node dist/server/entry.mjs' }
  },
  vercel: {
    package: ['@astrojs/vercel', '^12.0.0'],
    importLine: "import vercel from '@astrojs/vercel';",
    call: `vercel({
    // Vercel's image CDN resizes artwork on request, not at build time.
    imageService: true,
    imagesConfig: {
      formats: ['image/avif'],
      remotePatterns: [{ protocol: 'https' }, { protocol: 'http' }],
      sizes: [160, 320, 640, 960, 1280, 1920]
    },
    // Turn on Web Analytics in your Vercel project's dashboard too.
    webAnalytics: { enabled: true }
  })`,
    scripts: {}
  }
};

const flagValue = (name) => {
  const index = args.indexOf(name);
  return index !== -1 && args[index + 1] && !args[index + 1].startsWith('--')
    ? args[index + 1]
    : undefined;
};

// A --flag with a following value keeps that value out of positionals.
for (const name of ['--name', '--rss', '--adapter']) {
  const value = flagValue(name);
  if (value) {
    positional.splice(positional.indexOf(value), 1);
  }
}

const dasherize = (value) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'my-podcast';

async function collectAnswers() {
  const skipPrompts = flags.has('--yes');
  const rl = skipPrompts
    ? null
    : readline.createInterface({ input: process.stdin, output: process.stdout });

  const ask = async (question, fallback) => {
    if (!rl) {
      return fallback;
    }
    const answer = (await rl.question(`${question} (${fallback}) `)).trim();
    return answer || fallback;
  };

  const name =
    flagValue('--name') ?? (await ask('What is your podcast called?', 'My Podcast'));
  const dir = positional[0] ?? (await ask('Where should we create it?', dasherize(name)));
  const rssFeed =
    flagValue('--rss') ??
    (await ask('RSS feed URL?', 'https://example.com/feed.xml'));
  const adapter = (
    flagValue('--adapter') ??
    (await ask('Deploy with which adapter, node or vercel?', 'node'))
  ).toLowerCase();
  if (!Object.hasOwn(ADAPTERS, adapter)) {
    rl?.close();
    console.error(
      `\n✖ Unknown adapter "${adapter}". Choose one of: ${Object.keys(ADAPTERS).join(', ')}.`
    );
    process.exit(1);
  }
  const database = flags.has('--database')
    ? true
    : skipPrompts
      ? false
      : (await ask('Keep guests & sponsors in a Turso database?', 'no'))
          .toLowerCase()
          .startsWith('y');

  rl?.close();
  return { name, dir, rssFeed, adapter, database };
}

function generatePackageJson({ name, adapter, database }) {
  const [adapterPackage, adapterVersion] = ADAPTERS[adapter].package;
  const pkg = {
    name: dasherize(name),
    private: true,
    type: 'module',
    version: '0.0.1',
    scripts: {
      astro: 'astro',
      build: 'astro check && astro build',
      dev: 'astro dev',
      preview: 'astro preview',
      ...ADAPTERS[adapter].scripts,
      ...(database && {
        'db:push': 'drizzle-kit push',
        'db:seed': 'tsx db/seed.ts',
        'db:studio': 'drizzle-kit studio'
      })
    },
    dependencies: {
      '@astrojs/preact': '^6.1.6',
      [adapterPackage]: adapterVersion,
      ...(database && { '@starpod/turso': TURSO_RANGE }),
      astro: '^7.4.14',
      preact: '^10.29.2',
      starpod: `^${STARPOD_VERSION}`
    },
    devDependencies: {
      '@astrojs/check': '^0.9.12',
      sharp: '^0.34.5',
      typescript: '^5.9.3',
      // db/seed.ts imports drizzle-orm's sql; @starpod/turso brings the
      // database client and schema.
      ...(database && {
        dotenv: '^17.4.2',
        'drizzle-kit': '^0.31.10',
        'drizzle-orm': '^0.45.2',
        tsx: '^4.22.4'
      })
    },
    pnpm: {
      onlyBuiltDependencies: ['@tailwindcss/oxide', 'esbuild', 'sharp']
    }
  };
  return JSON.stringify(pkg, null, 2) + '\n';
}

function generateStarpodConfig({ name, rssFeed, database }) {
  return `${database ? "import { tursoCast } from '@starpod/turso';\n" : ''}import { defineStarpodConfig } from 'starpod/config';

export default defineStarpodConfig({
  blurb: 'A short one-line tagline for ${name}.',
  description:
    'A couple of sentences describing what ${name} is about. Shown on the about page and in metadata.',
  hosts: [
    {
      name: 'Your Name',
      bio: 'A short bio.',
      // Drop a photo into src/img/people/ and reference its filename here.
      img: 'your-name.jpg'
    }
  ],
  platforms: {
    // Add the platforms your show is published on; unset ones are hidden.
    // apple: 'https://podcasts.apple.com/us/podcast/your-show/id0000000000',
    // spotify: 'https://open.spotify.com/show/...',
    // overcast: 'https://overcast.fm/itunes0000000000',
    // pocketCasts: 'https://pca.st/...',
    // youtube: 'https://www.youtube.com/@yourshow'
  },
  rssFeed: '${rssFeed}',
  // Extra navigation links, e.g. a merch store or custom pages you add to
  // src/pages/ (see "Custom pages" in the README):
  // links: [
  //   { label: 'Store', href: 'https://example.com/store' },
  //   { label: 'Become a sponsor', href: '/sponsor' }
  // ],
${
  database
    ? `  // Each episode's guests and sponsors, from the Turso database. Set
  // ASTRO_DB_REMOTE_URL and ASTRO_DB_APP_TOKEN (see .env.example).
  cast: tursoCast()`
    : `  // Options you can enable later:
  // Each episode's guests and sponsors, from a JSON file (import castFile
  // from 'starpod/cast') or a Turso database (tursoCast from @starpod/turso).
  // Without one, episodes show the people their feed names, else the hosts.
  // cast: castFile('./cast.json'),
  // components: { Hosts: './src/components/MyHosts.astro' },
  // customCss: ['./src/styles/theme.css'],
  // head: [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex' } }]`
}
});
`;
}

function generateAstroConfig({ adapter }) {
  return `${ADAPTERS[adapter].importLine}
import { defineConfig } from 'astro/config';
import starpod from 'starpod';

import starpodConfig from './starpod.config';

// https://astro.build/config
export default defineConfig({
  output: 'static',
  adapter: ${ADAPTERS[adapter].call},
  // Set this to your production URL.
  site: 'https://example.com',
  // Starpod's options all live in starpod.config.ts.
  integrations: [starpod(starpodConfig)]
});
`;
}

async function main() {
  const answers = await collectAnswers();
  const target = resolve(process.cwd(), answers.dir);

  if (existsSync(target) && readdirSync(target).length > 0) {
    console.error(`\n✖ ${answers.dir} already exists and is not empty.`);
    process.exit(1);
  }

  mkdirSync(target, { recursive: true });
  cpSync(join(TEMPLATE_DIR, 'base'), target, { recursive: true });
  if (answers.database) {
    cpSync(join(TEMPLATE_DIR, 'database'), target, { recursive: true });
  }

  // npm strips dotfiles from published packages, so these ship undotted.
  renameSync(join(target, 'gitignore'), join(target, '.gitignore'));
  renameSync(join(target, 'env.example'), join(target, '.env.example'));

  writeFileSync(join(target, 'package.json'), generatePackageJson(answers));
  writeFileSync(join(target, 'starpod.config.ts'), generateStarpodConfig(answers));
  writeFileSync(join(target, 'astro.config.mjs'), generateAstroConfig(answers));

  console.log(`\n✔ Scaffolded ${answers.name} in ${answers.dir}\n`);
  console.log('Next steps:');
  console.log(`  cd ${answers.dir}`);
  console.log('  pnpm install   (or npm install / yarn)');
  console.log('  pnpm dev');
  if (answers.database) {
    console.log('\nDatabase setup:');
    console.log('  1. Create a Turso database and copy .env.example to .env');
    console.log('  2. pnpm db:push   (create the tables)');
    console.log('  3. Edit db/data/*.ts, then pnpm db:seed');
  }
  console.log('');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
