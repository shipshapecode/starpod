# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with
code in this repository.

## What is Starpod?

Starpod is an open-source Astro-based podcast website generator. It creates a
full podcast site from an RSS feed and a `starpod.config.ts` configuration file.
The reference deployment is [whiskey.fm](https://whiskey.fm) (Whiskey Web and
Whatnot podcast).

## Commands

- **Dev server:** `pnpm dev` (runs on localhost:4321)
- **Build:** `pnpm build` (runs `astro check` and `astro build`). whiskey.fm
  uses the Vercel adapter, so the integration's `astro:build:done` hook runs
  `packages/starpod/src/vercel-md-negotiation.mjs`, which injects
  `Accept: text/markdown` content-negotiation routes into the Vercel build
  output. A Starpod site picks its own adapter in `astro.config.mjs`; new
  projects default to Node. On every adapter the same hook writes the
  Pagefind index of episodes' show notes to `<build dir>/pagefind/`, from the
  build-only `/_starpod/search-records.json` route, which it then deletes.
  The search palette's "In show notes" results read it
  (`src/components/notes-search.ts`); `astro dev` has none.
- **Lint:** `pnpm lint` (ESLint with caching)
- **Lint fix:** `pnpm lint:fix`
- **All tests:** `pnpm test` (runs unit + e2e concurrently)
- **Unit tests only:** `pnpm test:unit` (Vitest)
- **Single unit test:** `pnpm exec vitest run tests/unit/Island.test.tsx`
- **E2E tests only:** `pnpm test:e2e` (Playwright; builds and serves the
  fixture site in `tests/fixture-site`, see Testing). `E2E_DEV=1` serves it
  with the dev server instead, for iterating.
- **E2E on another port:** `E2E_PORT=4340 pnpm test:e2e` (default 4400, where
  outside CI Playwright reuses whatever server is running; use a free port in a worktree)
- **Seed remote DB:** `pnpm db:seed`
- **Push schema to DB:** `pnpm db:push`
- **Drizzle Studio:** `pnpm db:studio`

## Architecture

Starpod ships as the `starpod` Astro integration in `packages/starpod/`.
`packages/turso/` is `@starpod/turso`, the Turso cast source. The repo root is the whiskey.fm reference site that consumes it: its config files,
`db/seed.ts` and `db/data/`, and a `src/` holding only the sponsor page,
images and transcripts. Below, `src/...` means `packages/starpod/src/...`
unless it says the site's `src/`.

### Framework Stack

- **Astro 7** with static output (Node 22.23.4 or later). whiskey.fm deploys
  to Vercel; new Starpod sites default to the Node adapter and run on any
  Node host
- **Preact** for interactive components (player, search, contact form)
- **Tailwind CSS v4** via Vite plugin
- **Drizzle ORM** with Turso/libSQL for whiskey.fm's episode guests and
  sponsors, in `@starpod/turso`
- **Valibot** for config validation

### Key Configuration

- `starpod.config.ts` — the one object `starpod()` takes: podcast metadata
  (hosts, platforms, RSS feed URL, description, links) and the site's options
  (`cast`, `components`, `customCss`, `head`). Uses
  `defineStarpodConfig()` from `src/utils/config.ts` for type safety and
  validation. `starpod()` refuses a second argument.
- `astro.config.mjs` — Astro config. It picks the Vercel adapter when
  `VERCEL` is set and the Node adapter otherwise. The site always chooses
  the adapter; the integration only reads `config.adapter.name` in
  `astro:config:done` and turns on the Vercel-only extras (Speed Insights,
  markdown negotiation, and the Accept-header lines in llms.txt, robots.txt
  and openapi.json) through `vercel` from `virtual:starpod/config`. The Node
  build resizes images with sharp and caches them in
  `node_modules/.astro/assets/`.
- `drizzle.config.ts` — Drizzle Kit config for schema push, migrations, and
  studio, on `@starpod/turso`'s schema.

### Data Flow

Episodes are fetched from the RSS feed at build time via `src/lib/rss.ts`.
Each episode's hosts and guests come from the site's cast source where it
lists the episode, else from the feed's `<podcast:person>` tags, else the
config's `hosts` (`src/lib/people.ts`); its sponsors come from the cast
source alone (`src/lib/sponsors.ts`). A cast source (`src/cast/index.ts`,
the `cast` option) names an entrypoint module whose default export loads a
`Cast`; the integration serves it as `virtual:starpod/cast`, and
`src/lib/cast-source.ts` loads it once and validates it. A cast names each
episode by feed id (guid, else audio URL) or slug, feed id first.
`castFile(path)` (`src/cast/file.ts`, from `starpod/cast`) reads a JSON
file; `tursoCast()` (`packages/turso`) reads Turso. whiskey.fm uses Turso:
its guest/sponsor data lives in `db/data/` as TypeScript files and is seeded
via `db/seed.ts`. The schema is in `packages/turso/src/schema.ts` (Drizzle
ORM) with tables: Episode, Person, HostOrGuest, Sponsor, SponsorForEpisode;
`createDb` is in `packages/turso/src/db.ts`.

### Source Structure

- `src/pages/` — Astro pages and API routes. Dynamic episode pages use
  `[episode].astro`. LLM-friendly `.html.md.ts` endpoints generate markdown
  versions. `openapi.json.ts` publishes an OpenAPI spec for the JSON API.
  `[...notFound].astro` is an on-demand (prerender=false) catch-all that
  returns agent-friendly 404s: JSON errors for `/api/*`, a markdown body for
  `Accept: text/markdown` clients, and the styled 404 page otherwise. API
  routes return structured JSON errors via `src/lib/api-errors.ts`.
- `src/components/` — Mix of `.astro` (static) and `.tsx` (Preact interactive)
  components. The media player (`src/components/media/`) and search dialog are
  Preact. `src/components/explorer/` is the home page's episode explorer.
- `src/components/state.ts` — Preact signals for shared player state
  (current episode, Watch/Listen preference, playback readouts).
- `src/components/media/engine.ts` — one persistent `<video>` element for the
  whole visit. It plays the episode's HLS video (hls.js outside Safari) or MP3,
  and physically moves between an episode stage's `[data-media-slot]` and the
  persisted dock's `[data-media-dock]`. It mirrors playback state onto
  `<html data-*>` attributes so CSS can react without islands; progress is
  the media clock's `--live-progress`, written on elements that opt in with
  `data-props-for="media-clock"` (`src/components/media/publish.ts`).
- `src/motion/propflip.ts` and `propflip.css` — the FLIP motion layer, a port
  of PropFLIP: the invert goes to typed custom properties and plays as a CSS
  transition.
- `prop-for-that` (a dependency) publishes live values, such as pointer
  position and the media clock, as CSS custom properties.
- Styling: `src/styles/global.css` imports the shared styles in cascade order:
  `tailwind.css`, `anchored-auto-layout`, `motion/propflip.css`, `tilt.css`
  and `search-icon.css` first, then tokens in `tokens.css`, the people
  identity in `people.css`, the app shell in `shell.css`, the episode stage
  in `stage.css` and `worlds.css`, hover/press states in
  `interactions.css`, then the rail and player (`rail.css`, `player.css`).
  Pages import their own: `index.astro` imports `explorer.css`, and the
  episode and standalone pages import `episode.css`. Prefer Tailwind
  utilities for new work; the palette is exposed as Tailwind colors via
  `@theme inline` in `tailwind.css`. The type, leading, measure, blur,
  tracking, weight, shadow and radius scales are Starpod's own (`text-sm`
  is 13px, `font-demibold` is 650, `rounded-card` is `--r-card`) and live in
  `tailwind.css`; use those named steps rather than arbitrary values, and
  `var(--text-sm)` and the like in the stylesheets.
- Video comes from the feed's `<podcast:alternateEnclosure>` (HLS or another
  video type), and people from its `<podcast:person>` tags, which
  `src/lib/feed-media.ts` scans from the raw XML; `src/lib/feed.ts` parses
  the rest of the feed with `fast-xml-parser`.
  `/api/cues/[episode].json` serves timed transcript lines for the stage's
  live transcript (`src/lib/cues.ts`).
- `src/lib/` — Core utilities: RSS fetching, image optimization, LLM content
  generation.
- The site's `src/content/transcripts/` — Markdown transcript files named by
  episode number. When one is absent, the site falls back to the transcript
  referenced by the feed's `<podcast:transcript>` tag (fetched/parsed in
  `src/lib/transcript.ts`). Both sources are rendered on the server, with
  timestamp chips that seek the player through one delegated handler in the
  `episode/InteractiveTranscript` island: RSS paragraphs via the static
  `episode/Transcript` component, and markdown `[HH:MM:SS]` timestamps via the
  `rehype-transcript-timestamps` plugin (registered by the integration in
  `src/index.ts`). Note: changing that rehype plugin needs a dev server
  restart to take effect, since Astro's content render cache doesn't reload
  it on hot-reload.
- `src/layouts/Layout.astro` — Single shared layout.
- `src/cast/` — the cast source types and schema (`index.ts`, exported as
  `starpod/cast`) and `castFile()`'s loader (`file.ts`). The site's `db/`
  holds whiskey.fm's seed script (`seed.ts`) and static data files
  (`data/`).

### Testing

- **Unit tests** (`tests/unit/`): Vitest + jsdom + @testing-library/preact.
  Setup file at `tests/unit/test-setup.ts`.
- **E2E tests** (`tests/e2e/`): Playwright testing against chromium, firefox,
  and webkit. They run on `tests/fixture-site`, a Starpod site for a made-up
  show, not on whiskey.fm. Its episodes, people and transcripts are defined
  once in `tests/fixture-site/feed/episodes.ts`, which writes the feed, its
  transcripts and the site's markdown transcripts in `src/content/transcripts`
  (`pnpm --filter starpod-fixture-site feed:write`) and which the specs import
  for slugs and titles. Every fixture URL (`*.fixture.example`) is answered
  from `feed/routes.mjs`: in the build by MSW (`feed/msw.mjs`, preloaded with
  `--import`), and in the browser by the `test` in `tests/e2e/fixture.ts`,
  which every spec imports. Any other request fails the build or the test,
  except the build's requests to Google Fonts, which Astro's font resolver
  needs and `feed/msw.mjs` lets through.
  The media is generated silence and colour bars (`feed/media.sh`). Its
  guests and sponsors come from `castFile('./cast.json')`, which
  `feed:write` also writes, from `tests/fixture-site/cast/`. The Turso source
  is covered by `tests/unit/turso-cast.test.ts` and CI's whiskey-fm build.

### TypeScript

Strict mode. The root `tsconfig.json` maps `starpod/src/*` to
`packages/starpod/src/*`. JSX is configured for Preact
(`jsxImportSource: "preact"`).

## Environment Variables

- `DISCORD_WEBHOOK` — Used by the contact form API route
  (`src/pages/api/contact.ts`) to post to Discord.
- `ASTRO_DB_REMOTE_URL` — Turso/libSQL database URL (e.g.,
  `libsql://your-db.turso.io`).
- `ASTRO_DB_APP_TOKEN` — Authentication token for Turso database.
- `STANDARD_SITE_DID` — Your ATProto DID for standard.site verification (e.g.,
  `did:plc:abc123`). Find yours at https://bsky.app/settings.
- `STANDARD_SITE_PUBLICATION_RKEY` — The publication record key returned when
  creating a publication via `scripts/create-publication.ts`.
- `ATPROTO_HANDLE` — Your Bluesky handle (e.g., `you.bsky.social`) for
  publishing episodes to ATProto.
- `ATPROTO_APP_PASSWORD` — App password for ATProto API access. Create at
  https://bsky.app/settings/app-passwords.
- `STANDARD_SITE_URL` — Your podcast website URL (e.g., `https://whiskey.fm`)
  used as the publication site when publishing documents.
