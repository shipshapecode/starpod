# @starpod/turso

A [Starpod](../starpod/README.md) cast source: each episode's guests and
sponsors from a [Turso](https://turso.tech) (libSQL) database, through
Drizzle.

```sh
pnpm add @starpod/turso
pnpm add -D drizzle-kit drizzle-orm tsx dotenv
```

```ts
// starpod.config.ts
import { tursoCast } from '@starpod/turso';
import { defineStarpodConfig } from 'starpod/config';

export default defineStarpodConfig({
  // …the show's details…
  cast: tursoCast()
});
```

Set these in `.env` or your host's environment:

| Variable | |
|----------|-|
| `ASTRO_DB_REMOTE_URL` | The database URL, e.g. `libsql://your-db.turso.io`, or `file:local.db` for a local file |
| `ASTRO_DB_APP_TOKEN` | Its auth token (not needed for a local file) |

When the URL isn't set or the database is out of reach, the build warns and
the cast is empty: episodes show the people their feed names, else the
show's hosts, and no sponsors.

## Tables

The schema is [`src/schema.ts`](./src/schema.ts), exported as
`@starpod/turso/schema`:

- `Person` — `id`, `name`, `img` (a filename inside `src/img/people/`, or a
  URL)
- `Episode` — `episodeSlug`
- `HostOrGuest` — who is on which episode (`episodeSlug`, `personId`,
  `isHost`)
- `Sponsor` — `id`, `name`, `url`, `img` (a square SVG or PNG inside
  `src/img/sponsors/`, or a URL)
- `SponsorForEpisode` — which sponsor ran on which episode (`episodeSlug`,
  `sponsorId`), with an optional `url` for that episode's own link

Rows name episodes by slug, the episode title dasherized, as Starpod's page
URLs do.

Point drizzle-kit at it:

```ts
// drizzle.config.ts
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './node_modules/@starpod/turso/src/schema.ts',
  out: './drizzle',
  dialect: 'turso',
  dbCredentials: {
    url: process.env.ASTRO_DB_REMOTE_URL!,
    authToken: process.env.ASTRO_DB_APP_TOKEN!
  }
});
```

Then `drizzle-kit push` creates the tables.

## Seeding

`createDb(url, authToken)` from `@starpod/turso/db` gives a Drizzle database
with the schema. A seed script inserts your people and sponsors, and which
episodes they're on:

```ts
import 'dotenv/config';

import { createDb } from '@starpod/turso/db';
import { Episode, HostOrGuest, Person } from '@starpod/turso/schema';

const db = createDb(process.env.ASTRO_DB_REMOTE_URL!, process.env.ASTRO_DB_APP_TOKEN);

await db.insert(Person).values([{ id: 'ada', name: 'Ada Host', img: 'ada.jpg' }]);
await db.insert(Episode).values([{ episodeSlug: 'my-first-episode' }]);
await db
  .insert(HostOrGuest)
  .values([{ episodeSlug: 'my-first-episode', personId: 'ada', isHost: true }]);
```

whiskey.fm's [`db/seed.ts`](../../db/seed.ts) is a full one, reading its data
from `db/data/`.

## Upgrading from Starpod 2

Starpod 2 shipped the database in `starpod` itself. In Starpod 3 (the
full guide is
[Upgrading from 2.x to 3.0](../starpod/README.md#upgrading-from-2x-to-30)):

1. `pnpm add @starpod/turso`.
2. In `starpod.config.ts`, replace `database: true` with
   `cast: tursoCast()`, imported from `@starpod/turso`.
3. In your seed script, import `createDb` from `@starpod/turso/db` (was
   `starpod/db`) and the tables from `@starpod/turso/schema` (was
   `starpod/db/schema`).
4. In `drizzle.config.ts`, set `schema` to
   `./node_modules/@starpod/turso/src/schema.ts`.

The tables are unchanged, so there is nothing to push or re-seed.

### Per-episode sponsor links

Sites scaffolded before `SponsorForEpisode.url` existed have a seed that
doesn't write it, and the scaffolder copied `db/seed.ts` and `db/data/` into
the site, so upgrading doesn't change them. Make these changes yourself:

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
   before you deploy the upgrade, or the build warns
   `no such column: SponsorForEpisode.url` and the site builds without its
   guests and sponsors.

4. Run `pnpm db:seed`.

## License

MIT
