/**
 * Who is on each episode, for every page that shows people. Like
 * transcripts (a markdown file, else the feed's), people come from the first
 * source that names the episode: the guests database, or the cast file in its
 * place (src/cast-file.ts); else the feed's `<podcast:person>` tags
 * (src/lib/feed-media.ts); else the show's hosts from the config.
 *
 * Server-only.
 */
import type { ImageMetadata } from 'astro';
import { eq } from 'drizzle-orm';
import config, { castFile, database } from 'virtual:starpod/config';

// The face for someone without a photo, light or dark with the page.
import avatar from '../assets/avatar.svg?url';
import { createDb } from '../db';
import { HostOrGuest, Person } from '../db/schema';
import { dasherize } from '../utils/dasherize';
import { matchEach, type CastPerson } from './cast';
import { getLoadableImage, remoteSize, type RemoteSize } from './remote-image';
import type { CastFile } from '../cast-file';
import { getAllEpisodes, type Episode } from './rss';

interface Records {
  bySlug: Map<string, Array<CastPerson>>;
  everyone: Array<Pick<CastPerson, 'id' | 'img' | 'name'>>;
}

/** The database's casts, and everyone in it; nothing when it is off or out of reach. */
async function fromDatabase(): Promise<Records> {
  const none: Records = { bySlug: new Map(), everyone: [] };
  if (!database) {
    return none;
  }
  try {
    const db = createDb(
      import.meta.env.ASTRO_DB_REMOTE_URL,
      import.meta.env.ASTRO_DB_APP_TOKEN
    );
    const [rows, everyone] = await Promise.all([
      db
        .select({
          id: Person.id,
          img: Person.img,
          isHost: HostOrGuest.isHost,
          name: Person.name,
          slug: HostOrGuest.episodeSlug
        })
        .from(HostOrGuest)
        .innerJoin(Person, eq(HostOrGuest.personId, Person.id)),
      db
        .select({ id: Person.id, img: Person.img, name: Person.name })
        .from(Person)
    ]);
    const bySlug = new Map<string, Array<CastPerson>>();
    for (const { slug, ...person } of rows) {
      bySlug.set(slug, [...(bySlug.get(slug) ?? []), person]);
    }
    return { bySlug, everyone };
  } catch (error) {
    console.warn(
      '[starpod] The guests database is out of reach; people come from the feed alone.',
      error
    );
    return none;
  }
}

/** The cast file's appearances on the episodes the feed has, keyed by slug. */
function fromCastFile(file: CastFile, episodes: Array<Episode>): Records {
  const slugOf = new Map(episodes.map((episode) => [episode.id, episode.episodeSlug]));
  const personOf = new Map(file.people.map((person) => [person.id, person]));
  const bySlug = new Map<string, Array<CastPerson>>();
  for (const { episode, personId, isHost } of file.appearances) {
    const slug = slugOf.get(episode);
    const person = personOf.get(personId);
    if (slug && person) {
      bySlug.set(slug, [...(bySlug.get(slug) ?? []), { ...person, isHost }]);
    }
  }
  return { bySlug, everyone: file.people };
}

let cast: Promise<Map<string, Array<CastPerson>>> | undefined;

/**
 * Each episode's hosts and guests, keyed by episode slug: the database's
 * where it lists the episode, else the feed's. A name the feed gives that the
 * database knows (the same name, or surely the same person) is that record,
 * so one person has one id, and one photo, across both. Gathered once.
 */
export function peopleBySlug(): Promise<Map<string, Array<CastPerson>>> {
  cast ??= (async () => {
    const [records, episodes] = await Promise.all([
      castFile ? undefined : fromDatabase(),
      getAllEpisodes()
    ]);
    const { bySlug, everyone } = records ?? fromCastFile(castFile!, episodes);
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
  return cast;
}

const photos = import.meta.glob<{ default: ImageMetadata }>(
  '/src/img/people/*.{jpeg,jpg,png,webp}'
);

/**
 * A person's photo, for Astro's images: the file in the site's
 * src/img/people, or a URL Astro can load, with its size. Undefined, for the
 * avatar, when there is no photo, no such file, or a URL that doesn't load.
 */
export async function photoOf(
  img: string | null | undefined
): Promise<ImageMetadata | (RemoteSize & { src: string; remote: true }) | undefined> {
  if (!img) {
    return undefined;
  }
  if (/^https?:\/\//i.test(img)) {
    const size = await remoteSize(img);
    return size && { ...size, src: img, remote: true };
  }
  return (await photos[`/src/img/people/${img}`]?.())?.default;
}

const faces = new Map<string, Promise<string>>();

/**
 * A person's face, square at `size`: their photo (a file in src/img/people,
 * or an image URL, as WebP; an SVG URL as it is), else the avatar.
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
        const photo = await photoOf(img);
        const src = photo && 'remote' in photo ? photo.src : photo;
        if (!src) {
          return avatar;
        }
        // An SVG scales itself, and Astro's image service can't convert it.
        if (photo && 'remote' in photo && photo.format === 'svg') {
          return photo.src;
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
