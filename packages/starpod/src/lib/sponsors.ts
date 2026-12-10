/**
 * Each episode's sponsors, for the episode pages. Server-only.
 */
import { count, eq } from 'drizzle-orm';
import { castFile, database } from 'virtual:starpod/config';

import { createDb } from '../db';
import { Episode, Sponsor, SponsorForEpisode } from '../db/schema';
import { getAllEpisodes } from './rss';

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
 * count, from the cast file or the database; empty with neither. Gathered once.
 */
export function episodeSponsors(): Promise<Sponsors> {
  sponsors ??= (async () => {
    if (castFile) {
      const slugOf = new Map(
        (await getAllEpisodes()).map((episode) => [episode.id, episode.episodeSlug])
      );
      const sponsorOf = new Map(castFile.sponsors.map((sponsor) => [sponsor.id, sponsor]));
      const bySlug = new Map<string, Array<EpisodeSponsor>>();
      const presented = new Map<string, number>();
      for (const { episode, sponsorId } of castFile.sponsorships) {
        const slug = slugOf.get(episode);
        const sponsor = sponsorOf.get(sponsorId);
        if (slug && sponsor) {
          bySlug.set(slug, [...(bySlug.get(slug) ?? []), sponsor]);
          presented.set(sponsorId, (presented.get(sponsorId) ?? 0) + 1);
        }
      }
      return { bySlug, presented };
    }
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
