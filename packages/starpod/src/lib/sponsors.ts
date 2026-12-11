/**
 * Each episode's sponsors, for the episode pages. Server-only.
 */
import { count, eq } from 'drizzle-orm';
import { database } from 'virtual:starpod/config';

import { createDb } from '../db';
import { Episode, Sponsor, SponsorForEpisode } from '../db/schema';

export interface EpisodeSponsor {
  id: string;
  img: string | null;
  name: string;
  /** The episode's own link for the sponsor if it has one, else theirs. */
  url: string;
}

interface Sponsors {
  bySlug: Map<string, Array<EpisodeSponsor>>;
  /** How many episodes each sponsor presented. */
  presented: Map<string, number>;
}

let sponsors: Promise<Sponsors> | undefined;

/**
 * Every episode's sponsors keyed by episode slug, and each sponsor's episode
 * count. Empty when the database is off. Gathered once.
 */
export function episodeSponsors(): Promise<Sponsors> {
  sponsors ??= (async () => {
    if (!database) {
      return { bySlug: new Map(), presented: new Map() };
    }
    const db = createDb(
      import.meta.env.ASTRO_DB_REMOTE_URL,
      import.meta.env.ASTRO_DB_APP_TOKEN
    );
    const [rows, counts] = await Promise.all([
      db
        .select({
          slug: SponsorForEpisode.episodeSlug,
          id: Sponsor.id,
          img: Sponsor.img,
          name: Sponsor.name,
          url: Sponsor.url,
          episodeUrl: SponsorForEpisode.url
        })
        .from(SponsorForEpisode)
        .innerJoin(
          Episode,
          eq(SponsorForEpisode.episodeSlug, Episode.episodeSlug)
        )
        .innerJoin(Sponsor, eq(SponsorForEpisode.sponsorId, Sponsor.id))
        .orderBy(SponsorForEpisode.episodeSlug, SponsorForEpisode.sponsorId),
      db
        .select({ id: SponsorForEpisode.sponsorId, episodes: count() })
        .from(SponsorForEpisode)
        .groupBy(SponsorForEpisode.sponsorId)
    ]);
    const bySlug = new Map<string, Array<EpisodeSponsor>>();
    for (const { slug, episodeUrl, ...sponsor } of rows) {
      bySlug.set(slug, [
        ...(bySlug.get(slug) ?? []),
        { ...sponsor, url: episodeUrl ?? sponsor.url }
      ]);
    }
    return {
      bySlug,
      presented: new Map(counts.map((row) => [row.id, row.episodes]))
    };
  })();
  return sponsors;
}
