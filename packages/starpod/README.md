# Starpod

Turn an RSS feed into a full podcast website. Starpod is an
[Astro](https://astro.build) integration: install it, point it at your feed,
and it generates your whole site — episode pages, a persistent audio player,
search, transcripts with clickable timestamps, and a suite of agent-friendly
endpoints (llms.txt, markdown twins of every page, an OpenAPI-documented JSON
API).

The reference deployment is [whiskey.fm](https://whiskey.fm).

## New project

```bash
npx starpod new my-podcast
cd my-podcast
pnpm install
pnpm dev
```

The scaffolder asks for your show's name, RSS feed and host, and generates a
ready-to-deploy project. It deploys to any Node host by default; pass
`--adapter vercel` for Vercel (see Deploying).

## Existing Astro project

```bash
pnpm add starpod @astrojs/preact preact @astrojs/node
pnpm add -D sharp
```

Create `starpod.config.ts` at your project root:

```ts
import { defineStarpodConfig } from 'starpod/config';

export default defineStarpodConfig({
  blurb: 'A one-line tagline for your show.',
  description: 'A few sentences about your show.',
  hosts: [
    {
      name: 'Your Name',
      bio: 'A short bio.',
      // A filename inside your site's src/img/people/
      img: 'your-name.jpg'
    }
  ],
  platforms: {
    // Links for the platforms your show is on; unset ones are hidden.
    // apple, appleIdNumber, overcast, pocketCasts, spotify, youtube
  },
  rssFeed: 'https://example.com/feed.xml'
});
```

Then wire it up in `astro.config.mjs`, with an adapter for your host (see
Deploying):

```js
import node from '@astrojs/node';
import { defineConfig } from 'astro/config';
import starpod from 'starpod';

import starpodConfig from './starpod.config';

export default defineConfig({
  site: 'https://your-podcast.com',
  output: 'static',
  adapter: node({ mode: 'standalone' }),
  integrations: [starpod(starpodConfig)]
});
```

## Configuration

`starpod()` takes one config object, the show's details and the site's
options together. Keep it in `starpod.config.ts`, as above, or write it in
the call. Every field is documented in the
[`StarpodConfig` type](./src/utils/config.ts); `defineStarpodConfig` (and
`starpod()` itself) validates the whole object and lists every problem with
its field path.

The show:

- `blurb` — one-line tagline
- `description` — a few sentences about the show
- `hosts` — name, bio, image filename (from `src/img/people/`), and social
  links per host
- `platforms` — links to Apple Podcasts, Spotify, Overcast, Pocket Casts,
  and YouTube
- `rssFeed` — the feed your episodes are read from at build time
- `links` (optional) — extra navigation links after About and Contact, e.g.
  `[{ label: 'Store', href: 'https://example.com/store', icon: 'store' }]`.
  `icon` is one of `external`, `heart`, `link`, `sponsor`, or `store`; it
  defaults to `external` for URLs and `link` for local pages.

The site's options, all optional, are described under
[Site options](#site-options): `database`, `cast`, `components`,
`customCss` and `head`.

Starpod 2 took the options as a second argument,
`starpod(starpodConfig, { database: true })`. They now go in the config
object, and a second argument fails the build with the new shape.

## Video

Starpod is video-first with no setup. When an episode's feed item carries a
`<podcast:alternateEnclosure>` with a video or HLS type, its page leads with
the video and offers a Watch / Listen switch; the visitor's choice is
remembered. Episodes without video lead with their artwork and play the
audio enclosure. Playback continues across pages: the video floats into a
mini player when its stage scrolls away or the visitor navigates.

## Site options

They go in the same object as the show's details:

```ts
export default defineStarpodConfig({
  blurb: 'A one-line tagline for your show.',
  // …the rest of the show's details…
  // Per-episode guests and sponsors stored in Turso (see Database below).
  database: true,
  // Or the same guests and sponsors from a JSON file (see Cast file below).
  // cast: './cast.json',
  // Replace built-in components with your own.
  components: { Hosts: './src/components/MyHosts.astro' },
  // Stylesheets loaded after the built-in ones — set the theme's CSS
  // variables here (see Theming).
  customCss: ['./src/styles/theme.css'],
  // Extra tags for every page's <head> (see Head tags below).
  head: [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex' } }]
});
```

For a different look, set the theme's variables (see Theming). For
different markup or behaviour, override the component. Class names inside
the built-in components aren't part of the API and can change between
releases, so don't style against them.

Overridable components: `Breadcrumbs`, `EpisodeList`, `Hosts`,
`InfoCard`, `LargePlatforms`, `NotFoundContent`, `Platforms`, `ShowArtwork`.

### Head tags

`head` adds tags to every page's `<head>`, after the ones Starpod writes.
Use it for an analytics snippet, a verification tag, or to keep search
engines away while a site is unfinished. Each entry is a `tag` (`link`,
`meta`, `noscript`, `script` or `style`), its `attrs`, and its `content`:

```js
head: [
  { tag: 'meta', attrs: { name: 'robots', content: 'noindex' } },
  { tag: 'script', attrs: { src: 'https://example.com/analytics.js', defer: true } },
  { tag: 'script', content: "console.log('Hello from every page')" }
]
```

Starpod writes each page's title, description, canonical link, icons and
social cards itself, so `head` can't add a second one: `title` and `base`
aren't accepted, and neither is a `meta` for the description, viewport,
charset, theme colour, `og:*` or `twitter:*`, or a `link` with `rel` of
`canonical`, `icon`, `apple-touch-icon`, `manifest` or `sitemap`. Each is
refused with the entry it came from. Anything else in `head` is written as
given, so keep each tag's attributes to one spelling. A script in `head` runs on the first page someone loads, not on
each page they move to: to run on every page, listen for Astro's
`astro:page-load` event.

### Overrides in the sidebar

`InfoCard` (the sidebar's links after Episodes), `Platforms` and `Hosts`
also render in the desktop sidebar, where the layout passes them an
optional `anchored` prop. An override can ignore it and render plain
content. The layout keeps everything the sidebar needs on its own
wrappers:

- the "Follow the show" label;
- the anchors that the collapsed sidebar's stacks and flyouts open from;
- making a group unfocusable while it's collapsed.

Without `anchored`, your markup simply lays out in place. When the sidebar
collapses:

- each group keeps to the icon column;
- its stack opens a flyout with your component rendered in full (that
  copy gets no `anchored` prop).

What `anchored` buys: the built-in components use it to make each link,
mark and face a piece on its own anchored slot (anchored-auto-layout's
`data-⚓️-*` attributes). The pieces then glide between the open and
icon sidebar, the follow marks gather into a deck, and the host faces
gather into a co-author stack. The nav links get a sliding highlight and
tooltips in the icon sidebar. See the built-in `Platforms.astro`,
`Hosts.astro` and `InfoCard.astro` for the markup this takes.

For an overriding `InfoCard`, give each link an icon `<svg>` and its label
in a `<span>`, as the built-in does. The icon sidebar then shows the icon
alone and names the link in a tooltip. A link with bare text keeps its
text, cut to the icon column, and is still named by the tooltip.

## Theming

Everything Starpod draws reads its values from CSS variables on `:root`:
the built-in stylesheets with `var(--accent)`, and the Tailwind utilities
too (`bg-accent` compiles to `background: var(--accent)`, `text-sm` to
`font-size: var(--text-sm)`). Set the variables in a stylesheet listed in
`customCss`, and both pick them up:

```css
/* src/styles/theme.css */
:root {
  --iris-500: oklch(62% 0.19 25);
  --iris-700: oklch(48% 0.17 25);
  --font-ui: 'Inter', ui-sans-serif, system-ui, sans-serif;
  --r-card: 12px;
}
```

The stylesheet loads after Starpod's, so a plain `:root` rule wins in both
the light and the dark scheme. To change one scheme only, wrap the rule in
`@media (prefers-color-scheme: dark)`, as Starpod's own `tokens.css` does.
A font you name in `--font-ui` needs its own `@font-face` or `@import` in
the same stylesheet.

### Colour

Write colours in OKLCH, as the built-in palette does.

- **Accent scales:** `--iris-100` to `--iris-700` (the light scheme's
  accent) and `--aqua-100` to `--aqua-700` (the dark scheme's). Changing a
  scale re-colours that scheme's accents. The one exception is the dark
  scheme's `--accent-soft`, a deep tint of its own, so set it alongside the
  aqua scale.
- **Surfaces and text, set per scheme:** `--ground` (the page),
  `--surface`, `--raised`, `--line`, `--line-strong`, `--ink` (headings and
  primary text), `--text`, `--muted`, `--on-ink` (text on an `--ink`
  fill).
- **Accent roles:** `--accent`, `--accent-ink`, `--accent-soft`, the
  `--glow-a`/`--glow-b` gradient and `--on-glow` (text on it), and
  `--voice-0`/`--voice-1` (the two hosts' transcript colours).
- **Over video and artwork, the same in both schemes:** `--on-media`,
  `--on-media-ink`, `--media-shade`, `--media-glass`, `--media-ground`.
- **Effects:** `--hairline` (the edge drawn over images), and the
  `--shadow-soft` and `--shadow-float` shadows.

### Type

- **Fonts:** `--font-ui` (everything), `--font-display` (the large display
  titles, the UI font by default), and `--font-voice-0`/`--font-voice-1` (the two hosts'
  transcript lines).
- **Sizes:** `--text-3xs` (10px), `--text-2xs` (11px), `--text-xs` (12px),
  `--text-sm` (13px, most UI text), `--text-md` (14px), `--text-base` (15px),
  `--text-lg` (16px, body), `--text-xl` (17px), `--text-2xl` (18px) and
  `--text-3xl` (21px). These are Starpod's own steps, not Tailwind's
  defaults. The large display headings scale with the viewport and don't
  use a step.
- **Line heights:** `--leading-none` (1), `--leading-tight` (1.2),
  `--leading-snug` (1.3), `--leading-normal` (1.45), `--leading-relaxed`
  (1.75).
- **Weights:** `--font-weight-normal` (400) to `--font-weight-black` (900).
  They include `--font-weight-demibold` (650) and `--font-weight-heavy`
  (850).
- **Letter spacing:** `--tracking-tight` and `--tracking-snug`.

### Shape and motion

- **Radii:** `--radius` (chrome) and `--radius-frame` (the media frame).
  Components nest from `--r-thumb` (12px) to `--r-row`, `--r-tile`,
  `--r-tray` and `--r-card` (28px). Each inner radius is its container's
  radius minus the gap between them, so change them together.
- **Easing:** `--ease-out` and `--ease-spring`, and `--quick` for small
  colour changes.

Layout measurements such as `--rail-w`, `--topbar-h` and `--gutter` are
also variables, but the layout's geometry depends on them, so they aren't
meant for theming.

## Custom pages

Starpod injects the core routes; anything else is a normal Astro page in
your own `src/pages/`, composed from the package's building blocks:

```astro
---
// src/pages/sponsor.astro
import Layout from 'starpod/layout';
---

<Layout title="Sponsor">
  <div class="relative z-10 px-8 lg:px-18">Your pitch here.</div>
</Layout>
```

Supported imports for custom pages: `starpod/layout`,
`starpod/components/AdPackageCard`, `starpod/components/PageHeader` (a
standalone page's display heading, with an optional lede in its slot), and
`starpod/rss` (feed data). Link custom pages from the nav via `links` in your
config. See
[whiskey.fm's sponsor page](https://github.com/Skill-Issue-Studios-LLC/starpod/blob/main/src/pages/sponsor.astro)
for a full reference.

## Transcripts

Drop `<episode-number>.md` files into `src/content/transcripts/` and add a
`src/content.config.ts`:

```ts
import { defineCollection } from 'astro:content';
import { transcriptsLoader } from 'starpod/content';

export const collections = {
  transcripts: defineCollection({ loader: transcriptsLoader() })
};
```

`[HH:MM:SS]` timestamps become clickable and seek the player. Without a
file, Starpod falls back to the transcript referenced by the feed's
`<podcast:transcript>` tag. Write speakers as `[00:01:23] **Name:** text` and
the two most frequent speakers each get their own typeface in the live
transcript beside the player.

## Search

The search palette (⌘K) answers from two places:

- **Instantly**, as you type: episode titles, numbers, descriptions and
  people, matched in the browser.
- **In show notes**: up to five more episodes whose full show notes match,
  each with the matching snippet, listed below the instant results. These
  come from a [Pagefind](https://pagefind.app) index that `astro build`
  writes to `pagefind/` in the build output. It holds each episode's title,
  people and show notes, and never its transcript.

Both match a word you type where it starts a word: "ember" finds "Ember"
and "EmberConf", not "remember", and "12" finds episode 12 and 120 to 129.
Words split the way Pagefind splits them, so "next", "js" and "next.js" all
find "Next.js". Pagefind also stems words ("episodes" finds "episode"), so
the show-notes results can find a little more than the instant ones.

`astro dev` builds no index, so there the palette searches titles, numbers,
descriptions and people only. Run `astro build` and `astro preview` to try
show-notes search (the Vercel adapter has no preview: serve
`.vercel/output/static` with any static server instead). The home page's
episode filter searches instantly only.

## Database (guests & sponsors)

Optional, via [Turso](https://turso.tech) + Drizzle. Enable with
`database: true` in your config, set `ASTRO_DB_REMOTE_URL` and `ASTRO_DB_APP_TOKEN`, point
drizzle-kit at `./node_modules/starpod/src/db/schema.ts`, and seed with your
own data (the scaffolder generates all of this — run
`npx starpod new --database`). When disabled, episode pages show the people
the feed's `<podcast:person>` tags name, and no sponsors.

An episode that neither the database nor the feed names anyone on shows the
show's `hosts` from `starpod.config.ts`.

A sponsor's logo, its `img`, sits in a circle, so it must be square: an SVG,
or a PNG if the sponsor has no SVG. Give a filename inside
`src/img/sponsors/` or the logo's URL. The build fails on a logo in another
format, a local file that's missing or not square (an SVG by its `viewBox`),
or a URL that doesn't end in `.svg` or `.png`. To square a wide SVG without
redrawing it, widen its `viewBox` evenly on the short side.

A sponsor links to its `url` on every episode it sponsored. To send one
episode somewhere else, such as a per-episode tracking link, give that
episode's entry its own `url` in `db/data/sponsors-per-episode.ts`:

```ts
'my-episode-slug': [{ id: 'acme', url: 'https://acme.com/?ep=42' }]
```

### Cast file

To keep guests and sponsors without a database, for example when another
tool generates them, pass `cast: './cast.json'` (resolved from the project
root). The file holds the same rows as the database's tables, with each
episode keyed by its feed id, the `<guid>` or else the audio URL, so a
retitled episode keeps its people:

```json
{
  "people": [{ "id": "ada", "name": "Ada Host", "img": "https://example.com/ada.jpg" }],
  "appearances": [{ "episode": "episode-guid-42", "personId": "ada", "isHost": true }],
  "sponsors": [{ "id": "acme", "name": "Acme", "url": "https://acme.com", "img": null }],
  "sponsorships": [{ "episode": "episode-guid-42", "sponsorId": "acme" }]
}
```

The schema is `CastFileSchema` in `src/cast-file.ts`. A file that doesn't
match it fails the build. With `cast` set, Starpod reads the file instead of
the database. Feed tags still name people on episodes the file leaves out.

### Upgrading to per-episode sponsor links

The scaffolder copied `db/seed.ts` and `db/data/` into your site, so
upgrading `starpod` doesn't change them. Make these changes yourself:

1. In `db/data/sponsors-per-episode.ts`, let an entry carry a `url`:

   ```ts
   } as Record<string, Array<{ id: string; url?: string }>>;
   ```

2. In `db/seed.ts`, store each entry's `url`, and update rows that already
   exist instead of skipping them, so re-seeding fills in their URLs:

   ```ts
   sponsorsForEpisodesToInsert.push({
     episodeSlug: episode.episodeSlug,
     sponsorId: sponsor.id,
     url: sponsor.url ?? null
   });
   ```

   ```ts
   await db
     .insert(SponsorForEpisode)
     .values(sponsorsForEpisodesToInsert)
     .onConflictDoUpdate({
       target: [SponsorForEpisode.episodeSlug, SponsorForEpisode.sponsorId],
       set: { url: sql`excluded.url` }
     });
   ```

   `sql` comes from `drizzle-orm`, which the seed already imports.

3. Run `pnpm db:push` to add the `url` column to `SponsorForEpisode`. Do this
   before you deploy the upgrade, or the build fails with
   `no such column: SponsorForEpisode.url`.

4. Run `pnpm db:seed`.

## Environment variables

| Variable | Used for |
|----------|----------|
| `DISCORD_WEBHOOK` | Contact form submissions (posted to Discord) |
| `ASTRO_DB_REMOTE_URL` | Turso database URL (`database: true` only) |
| `ASTRO_DB_APP_TOKEN` | Turso auth token (`database: true` only) |

## Deploying

Pick a host the standard Astro way: set `adapter` in `astro.config.mjs`.
Starpod reads which adapter you chose and turns on the extras that host
supports. It never picks or wraps the adapter for you.

### Node (the default)

`npx starpod new` writes the [Node adapter](https://docs.astro.build/en/guides/integrations-guide/node/)
in standalone mode:

```js
import node from '@astrojs/node';

export default defineConfig({
  output: 'static',
  adapter: node({ mode: 'standalone' }),
  integrations: [starpod(starpodConfig)]
});
```

`pnpm build`, then `node dist/server/entry.mjs` (the scaffold's
`pnpm start`) serves the whole site on `PORT` (default 4321). That runs on
any Node host: Fly, Render, Railway, a Docker image, or a VPS. It listens on
`localhost` unless `HOST` says otherwise, so in a container set
`HOST=0.0.0.0` to reach it through a published port. Pages are prerendered;
the server handles the contact form, the agent-friendly 404s, and Astro's
`/_image` endpoint, which resizes the 404 page's images on request.

Images go through Astro's own image service (sharp), so episode artwork is
resized to real files under `dist/client/_astro/` at build time. A large back
catalogue makes that the slowest part of a cold build. Astro keeps the
results in `node_modules/.astro/assets/` and reuses them on the next build,
so keep that directory between builds (in CI, cache it).

### Vercel

```js
import vercel from '@astrojs/vercel';

export default defineConfig({
  output: 'static',
  adapter: vercel({
    imageService: true,
    imagesConfig: {
      formats: ['image/avif'],
      remotePatterns: [{ protocol: 'https' }, { protocol: 'http' }],
      sizes: [160, 320, 640, 960, 1280, 1920]
    },
    webAnalytics: { enabled: true }
  }),
  integrations: [starpod(starpodConfig)]
});
```

`npx starpod new --adapter vercel` writes this for you. Vercel adds what the
Node build can't:

- **Image CDN.** With `imageService: true`, artwork is resized on request by
  Vercel instead of at build time, so builds skip the image work.
- **Web Analytics**, through the adapter's `webAnalytics` option.
- **Speed Insights.** Starpod adds the script automatically under the Vercel
  adapter, and only there. Enable both in your Vercel project's dashboard.
- **Markdown negotiation.** Pages with markdown twins also answer
  `Accept: text/markdown` (per [acceptmarkdown.com](https://acceptmarkdown.com)):
  Starpod patches `.vercel/output/config.json` after the build.

### Markdown on other hosts

Every page with a markdown twin also has a `.html.md` URL, such as
`/about.html.md` or `/<episode-slug>.html.md`, on every host. Only the
`Accept: text/markdown` negotiation is Vercel-only: the Node adapter serves
prerendered pages as static files before any Astro code runs, so nothing can
choose markdown for them. `llms.txt` and `<link rel="alternate">` tags point
agents at the `.html.md` URLs.

### Netlify, Cloudflare and others

Starpod only needs an adapter that can serve a static Astro site with a few
on-demand routes, so [`@astrojs/netlify`](https://docs.astro.build/en/guides/integrations-guide/netlify/)
and [`@astrojs/cloudflare`](https://docs.astro.build/en/guides/integrations-guide/cloudflare/)
should work. Neither is tested yet.

## Testing your site

`starpod/src/*` exposes the package internals for unit tests (the scaffolded
`tsconfig.json` maps it for TypeScript; add the same mapping as a Vitest
alias). Note that `starpod/src/*` is internal API — it can change in any
release. The stable surface is `starpod`, `starpod/config`,
`starpod/content`, `starpod/db`, `starpod/db/schema`, `starpod/layout`,
`starpod/components/AdPackageCard`, `starpod/components/PageHeader`, and
`starpod/rss`.

## License

MIT
