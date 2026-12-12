# Your Starpod site

A podcast website powered by [Starpod](https://github.com/Skill-Issue-Studios-LLC/starpod),
an Astro integration that turns an RSS feed into a full site: episode pages,
transcripts with clickable timestamps, search, an audio player, LLM-friendly
markdown twins of every page, and an OpenAPI-documented JSON API.

## Commands

- `pnpm dev` — start the dev server on localhost:4321
- `pnpm build` — type-check and build for production
- `pnpm preview` — preview the production build

## Deploying

`astro.config.mjs` sets the host through Astro's `adapter` field. With the
Node adapter (the default), `pnpm build` and then
`node dist/server/entry.mjs` serves the site on `PORT` from any Node host:
Fly, Render, Railway, Docker or a VPS. In a container, also set
`HOST=0.0.0.0`; the server listens on `localhost` otherwise. Episode artwork is resized at build
time; keep `node_modules/.astro/` between builds so the next build reuses it.

On Vercel, swap in `@astrojs/vercel` (or scaffold with `--adapter vercel`).
That adds Vercel's image CDN, Web Analytics and Speed Insights, and
`Accept: text/markdown` negotiation for prerendered pages. Elsewhere, agents
get the markdown from each page's `.html.md` URL. See Deploying in the
[Starpod README](https://github.com/Skill-Issue-Studios-LLC/starpod/tree/main/packages/starpod#deploying).

## Configure your show

Everything starts in `starpod.config.ts`: title blurb, description, hosts, and
the RSS feed URL. The site rebuilds its episode pages from the feed on every
build.

- **Host photos** go in `src/img/people/` and are referenced by filename from
  the `hosts` array in `starpod.config.ts`. A placeholder avatar is shown for
  any missing photo.
- **Favicons** and other static files go in `public/`.
- **Transcripts**: drop `<episode-number>.md` files into
  `src/content/transcripts/`. `[HH:MM:SS]` timestamps become clickable and
  seek the player. Without a file, the site falls back to the transcript
  referenced by the feed's `<podcast:transcript>` tag.

## Options

Add options to the config object in `starpod.config.ts`:

- `cast` — where each episode's guests and sponsors come from:
  `castFile('./cast.json')` from `starpod/cast` for a JSON file, or
  `tursoCast()` from [`@starpod/turso`](https://github.com/Skill-Issue-Studios-LLC/starpod/tree/main/packages/turso)
  for a [Turso](https://turso.tech) database (see `.env.example`). Without
  one, episodes show the people their feed's `<podcast:person>` tags name,
  else the hosts, and no sponsors. See Guests and sponsors in the Starpod
  README for the file's shape.
- `components: { Hosts: './src/components/MyHosts.astro' }` — replace built-in
  components with your own. Overridable: Breadcrumbs, EpisodeList, Hosts,
  InfoCard, LargePlatforms, NotFoundContent, Platforms, ShowArtwork.
- `customCss: ['./src/styles/theme.css']` — stylesheets loaded after the
  built-in styles. Set the theme's CSS variables there (`--accent`,
  `--font-ui`, `--r-card`, `--text-sm` and the rest) to restyle the site;
  the built-in CSS and the Tailwind utilities both read them. See Theming in
  the Starpod README for the full list.
- `head: [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex' } }]`
  — extra tags for every page's `<head>`, after Starpod's own.

## Custom pages

Starpod injects the core routes (home, episodes, about, contact, search and
the JSON/markdown APIs); anything else is a normal Astro page you add to
`src/pages/`, composed from the package's building blocks:

```astro
---
// src/pages/sponsor.astro
import Layout from 'starpod/layout';
---

<Layout title="Sponsor">
  <div class="relative z-10 px-8 lg:px-18">Your pitch here.</div>
</Layout>
```

Link it from the site navigation via `links` in `starpod.config.ts`. See
[whiskey.fm's sponsor page](https://github.com/Skill-Issue-Studios-LLC/starpod/blob/main/src/pages/sponsor.astro)
for a full reference implementation.

## Writing your own tests

The `tsconfig.json` maps `starpod/src/*` to the package source, so unit tests
can import any engine module directly, e.g.
`import { getAllEpisodes } from 'starpod/src/lib/rss';`. If you use Vitest,
add the same mapping as a `resolve.alias` entry in `vitest.config.ts`.
