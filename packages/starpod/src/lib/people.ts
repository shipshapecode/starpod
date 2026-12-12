/**
 * Who is on each episode, for every page that shows people. Like
 * transcripts (a markdown file, else the feed's), people come from the first
 * source that names the episode: the site's cast source (src/cast), else the
 * feed's `<podcast:person>` tags (src/lib/feed-media.ts), else the show's
 * hosts from the config.
 *
 * Server-only.
 */
import type { ImageMetadata } from 'astro';
import config from 'virtual:starpod/config';

// The face for someone without a photo, light or dark with the page.
import avatar from '../assets/avatar.svg?url';
import { dasherize } from '../utils/dasherize';
import { matchEach, type CastPerson } from './cast';
import { getCast, slugFinder } from './cast-source';
import { getLoadableImage } from './remote-image';
import { getAllEpisodes } from './rss';

let people: Promise<Map<string, Array<CastPerson>>> | undefined;

/**
 * Each episode's hosts and guests, keyed by episode slug: the cast's where
 * it lists the episode, else the feed's. A name the feed gives that the cast
 * knows (the same name, or surely the same person) is that record, so one
 * person has one id, and one photo, across both. Gathered once.
 */
export function peopleBySlug(): Promise<Map<string, Array<CastPerson>>> {
  people ??= (async () => {
    const [cast, episodes] = await Promise.all([getCast(), getAllEpisodes()]);
    const everyone = cast.people;
    const slugOf = slugFinder(episodes);
    const personOf = new Map(everyone.map((person) => [person.id, person]));
    const bySlug = new Map<string, Array<CastPerson>>();
    // One episode may be named by its feed id and its slug both; a person
    // appears on it once, as the first appearance in the cast has them.
    const seen = new Set<string>();
    for (const { episode, personId, isHost } of cast.appearances) {
      const slug = slugOf(episode);
      const person = personOf.get(personId);
      const key = `${slug}\0${personId}`;
      if (slug && person && !seen.has(key)) {
        seen.add(key);
        bySlug.set(slug, [...(bySlug.get(slug) ?? []), { ...person, isHost }]);
      }
    }
    const recordOf = matchEach(
      [
        ...episodes.flatMap(
          (episode) => episode.people?.map((person) => person.name) ?? []
        ),
        ...config.hosts.map((host) => host.name)
      ],
      everyone.map((person) => person.name)
    );
    const byName = new Map(everyone.map((person) => [person.name, person]));
    for (const episode of episodes) {
      if (!episode.people || bySlug.has(episode.episodeSlug)) {
        continue;
      }
      bySlug.set(
        episode.episodeSlug,
        episode.people.map((person) => {
          const record = byName.get(recordOf.get(person.name) ?? '');
          return {
            id: record?.id ?? dasherize(person.name),
            img: record?.img ?? person.img ?? null,
            isHost: person.role === 'host',
            name: record?.name ?? person.name
          };
        })
      );
    }
    // An episode with no people anywhere has the show's hosts.
    const hosts = config.hosts.map((host) => {
      const record = byName.get(recordOf.get(host.name) ?? '');
      return {
        id: record?.id ?? dasherize(host.name),
        img: record?.img ?? host.img ?? null,
        isHost: true,
        name: record?.name ?? host.name
      };
    });
    for (const episode of episodes) {
      if (!bySlug.has(episode.episodeSlug) && hosts.length > 0) {
        bySlug.set(episode.episodeSlug, hosts);
      }
    }
    return bySlug;
  })();
  return people;
}

const photos = import.meta.glob<{ default: ImageMetadata }>(
  '/src/img/people/*.{jpeg,jpg,png}'
);
const faces = new Map<string, Promise<string>>();

/**
 * A person's face, square at `size`: their photo (a file in src/img/people,
 * or the feed's image URL), else the avatar.
 */
export function faceOf(
  img: string | null | undefined,
  size: number
): Promise<string> {
  const key = `${img ?? ''}@${size}`;
  if (!faces.has(key)) {
    faces.set(
      key,
      (async () => {
        const src = !img
          ? undefined
          : /^https?:\/\//i.test(img)
            ? img
            : (await photos[`/src/img/people/${img}`]?.())?.default;
        if (!src) {
          return avatar;
        }
        try {
          return (
            await getLoadableImage({
              src,
              width: size,
              height: size,
              format: 'webp'
            })
          ).src;
        } catch {
          return avatar;
        }
      })()
    );
  }
  return faces.get(key)!;
}
