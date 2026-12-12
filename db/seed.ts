import 'dotenv/config';

import { sql } from 'drizzle-orm';

import { createDb } from '@starpod/turso/db';
import {
  Episode,
  HostOrGuest,
  Person,
  Sponsor,
  SponsorForEpisode
} from '@starpod/turso/schema';
import { getAllEpisodes } from 'starpod/src/lib/rss';

import starpodConfig from '../starpod.config';
import people from './data/people';
import peoplePerEpisode from './data/people-per-episode';
import sponsors from './data/sponsors';
import sponsorsPerEpisode from './data/sponsors-per-episode';

const db = createDb(
  process.env.ASTRO_DB_REMOTE_URL!,
  process.env.ASTRO_DB_APP_TOKEN!
);

async function seed() {
  await db
    .insert(Person)
    .values(people as any)
    .onConflictDoUpdate({
      target: Person.id,
      set: { name: sql`excluded.name`, img: sql`excluded.img` }
    });

  await db
    .insert(Sponsor)
    .values(sponsors)
    .onConflictDoUpdate({
      target: Sponsor.id,
      set: {
        name: sql`excluded.name`,
        img: sql`excluded.img`,
        url: sql`excluded.url`
      }
    });

  const allEpisodes = await getAllEpisodes(starpodConfig);
  const episodes = allEpisodes.map((episode) => {
    return {
      episodeSlug: episode.episodeSlug
    };
  });

  await db.insert(Episode).values(episodes).onConflictDoNothing();

  const hostsOrGuestsToInsert = [];
  const sponsorsForEpisodesToInsert = [];
  for (let episode of episodes) {
    if (peoplePerEpisode[episode.episodeSlug]?.length) {
      for (let person of peoplePerEpisode[episode.episodeSlug]) {
        hostsOrGuestsToInsert.push({
          episodeSlug: episode.episodeSlug,
          isHost:
            person.host !== undefined
              ? Boolean(person.host)
              : ['argyleink', 'chuckcarpenter', 'robbiethewagner'].includes(
                  person.id
                ),
          personId: person.id
        });
      }
    }

    if (sponsorsPerEpisode[episode.episodeSlug]?.length) {
      for (let sponsor of sponsorsPerEpisode[episode.episodeSlug]) {
        sponsorsForEpisodesToInsert.push({
          episodeSlug: episode.episodeSlug,
          sponsorId: sponsor.id,
          url: sponsor.url ?? null
        });
      }
    }
  }

  await db
    .insert(HostOrGuest)
    .values(hostsOrGuestsToInsert)
    .onConflictDoNothing();

  await db
    .insert(SponsorForEpisode)
    .values(sponsorsForEpisodesToInsert)
    .onConflictDoUpdate({
      target: [SponsorForEpisode.episodeSlug, SponsorForEpisode.sponsorId],
      set: { url: sql`excluded.url` }
    });

  console.log('Seed complete!');
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
