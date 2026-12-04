/**
 * Everything the home page's explorer renders, gathered once at build time:
 * each episode's artwork at card sizes, its hosts and guests (the guests
 * database's or the feed's: src/lib/people.ts), and the menus' choices
 * (years, people).
 *
 * Server-only.
 */
import starpodConfig from 'virtual:starpod/config';

import { sortCast, type CastPerson } from '../../lib/cast';
import { faceOf, peopleBySlug } from '../../lib/people';
import { getLoadableImage } from '../../lib/remote-image';
import type { Episode, Show } from '../../lib/rss';

export interface ArchivePerson {
  id: string;
  name: string;
  avatar: string;
  isHost: boolean;
}

export interface ArchiveCard {
  episode: Episode;
  /** Feed order: 0 is the newest. */
  index: number;
  art: { src: string; srcset?: string };
  people: Array<ArchivePerson>;
  year: string;
}

export interface ArchiveChoice {
  value: string;
  label: string;
  count: number;
  avatar?: string;
  /** Hosted most of their episodes (people only; set by loadPeople). */
  host?: boolean;
}

const avatarFor = (img: string | null) => faceOf(img, 64);

/** Square artwork at the sizes a card can be shown at, grid tile to list row. */
async function cardArt(src: string | undefined, fallback: string) {
  if (!src) {
    return { src: fallback };
  }
  try {
    const image = await getLoadableImage({
      src,
      format: 'webp',
      height: 320,
      quality: 75,
      width: 320,
      widths: [160, 320, 640]
    });
    return { src: image.src, srcset: image.srcSet.attribute };
  } catch {
    return { src: fallback };
  }
}

let everyone: Promise<Array<ArchiveChoice>> | undefined;

/**
 * Everyone in the archive and how many episodes they are on, most first: the
 * With filter's choices without the card art, for the search palette (every
 * page). Gathered once; empty when no episode names anyone.
 */
export function loadPeople(): Promise<Array<ArchiveChoice>> {
  everyone ??= (async () => {
    const counted = new Map<
      string,
      CastPerson & { count: number; hosted: number }
    >();
    for (const cast of (await peopleBySlug()).values()) {
      for (const person of cast) {
        const seen = counted.get(person.id);
        counted.set(person.id, {
          ...person,
          count: (seen?.count ?? 0) + 1,
          hosted: (seen?.hosted ?? 0) + (person.isHost ? 1 : 0)
        });
      }
    }
    const choices = await Promise.all(
      [...counted.values()].map(
        async (person): Promise<ArchiveChoice> => ({
          value: person.id,
          label: person.name,
          count: person.count,
          avatar: await avatarFor(person.img),
          host: person.hosted * 2 > person.count
        })
      )
    );
    return choices.sort(
      (a, b) => b.count - a.count || a.label.localeCompare(b.label)
    );
  })().catch(() => []);
  return everyone;
}

export async function loadArchive(episodes: Array<Episode>, show: Show) {
  const people = await peopleBySlug();
  const hosts = starpodConfig.hosts.map((host) => host.name);

  const cards: Array<ArchiveCard> = await Promise.all(
    episodes.map(async (episode, index) => ({
      episode,
      index,
      art: await cardArt(
        episode.episodeImage,
        episode.episodeThumbnail ?? show.image
      ),
      people: await Promise.all(
        sortCast(people.get(episode.episodeSlug) ?? [], hosts).map(
          async (person) => ({
            id: person.id,
            name: person.name,
            avatar: await avatarFor(person.img),
            isHost: person.isHost
          })
        )
      ),
      year: String(new Date(episode.published).getFullYear())
    }))
  );

  const years = new Map<string, number>();
  const everyone = new Map<string, ArchiveChoice>();
  for (const card of cards) {
    years.set(card.year, (years.get(card.year) ?? 0) + 1);
    for (const person of card.people) {
      const choice = everyone.get(person.id);
      everyone.set(person.id, {
        value: person.id,
        label: person.name,
        count: (choice?.count ?? 0) + 1,
        avatar: person.avatar
      });
    }
  }

  return {
    cards,
    years: [...years]
      .sort(([a], [b]) => Number(b) - Number(a))
      .map(
        ([year, count]): ArchiveChoice => ({ value: year, label: year, count })
      ),
    people: [...everyone.values()].sort(
      (a, b) => b.count - a.count || a.label.localeCompare(b.label)
    )
  };
}
