/**
 * Each episode's sponsors, for the episode pages, from the site's cast
 * source (src/cast). Server-only.
 */
import { getCast, slugFinder } from './cast-source';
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
  /** How many of the feed's episodes each sponsor presented. */
  presented: Map<string, number>;
}

let sponsors: Promise<Sponsors> | undefined;

/**
 * Every episode's sponsors keyed by episode slug, and each sponsor's episode
 * count, from the cast; empty without a cast source. Gathered once.
 */
export function episodeSponsors(): Promise<Sponsors> {
  sponsors ??= (async () => {
    const [cast, episodes] = await Promise.all([getCast(), getAllEpisodes()]);
    const slugOf = slugFinder(episodes);
    const sponsorOf = new Map(
      cast.sponsors.map((sponsor) => [sponsor.id, sponsor])
    );
    const bySlug = new Map<string, Array<EpisodeSponsor>>();
    const presented = new Map<string, number>();
    for (const { episode, sponsorId, url } of cast.sponsorships) {
      const slug = slugOf(episode);
      const sponsor = sponsorOf.get(sponsorId);
      if (slug && sponsor) {
        bySlug.set(slug, [
          ...(bySlug.get(slug) ?? []),
          { ...sponsor, url: url ?? sponsor.url }
        ]);
        presented.set(sponsorId, (presented.get(sponsorId) ?? 0) + 1);
      }
    }
    return { bySlug, presented };
  })();
  return sponsors;
}
