/**
 * `tursoCast()`'s entrypoint: the cast from the database's tables, where
 * episodes are keyed by slug. A database out of reach warns and gives an
 * empty cast, so the site still builds with the feed's people.
 */
import type { Cast, CastLoader } from 'starpod/cast';

import { createDb } from './db';
import { HostOrGuest, Person, Sponsor, SponsorForEpisode } from './schema';

const EMPTY: Cast = {
  people: [],
  appearances: [],
  sponsors: [],
  sponsorships: []
};

const loadTursoCast: CastLoader = async () => {
  // Inside the build, Astro gives import.meta.env the site's .env.
  const url = import.meta.env.ASTRO_DB_REMOTE_URL;
  const authToken = import.meta.env.ASTRO_DB_APP_TOKEN;
  if (!url) {
    console.warn(
      '[starpod] ASTRO_DB_REMOTE_URL is not set, so the Turso cast is empty; people come from the feed alone.'
    );
    return EMPTY;
  }
  try {
    const db = createDb(url, authToken);
    // One batch is one transaction, so every table is read from the same
    // snapshot: a build overlapping a seed never sees an appearance or a
    // sponsorship without its person or sponsor.
    const [people, appearances, sponsors, sponsorships] = await db.batch([
      db
        .select({ id: Person.id, name: Person.name, img: Person.img })
        .from(Person),
      db
        .select({
          episode: HostOrGuest.episodeSlug,
          personId: HostOrGuest.personId,
          isHost: HostOrGuest.isHost
        })
        .from(HostOrGuest),
      db
        .select({
          id: Sponsor.id,
          name: Sponsor.name,
          url: Sponsor.url,
          img: Sponsor.img
        })
        .from(Sponsor),
      db
        .select({
          episode: SponsorForEpisode.episodeSlug,
          sponsorId: SponsorForEpisode.sponsorId,
          url: SponsorForEpisode.url
        })
        .from(SponsorForEpisode)
        .orderBy(SponsorForEpisode.episodeSlug, SponsorForEpisode.sponsorId)
    ]);
    return { people, appearances, sponsors, sponsorships };
  } catch (error) {
    console.warn(
      '[starpod] The Turso database is out of reach, so its cast is empty; people come from the feed alone.',
      error
    );
    return EMPTY;
  }
};

export default loadTursoCast;
