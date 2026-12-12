/**
 * The site's cast, from its cast source (`virtual:starpod/cast`), for
 * people.ts and sponsors.ts. Server-only.
 */
import { safeParse } from 'valibot';
import loadCast, { name } from 'virtual:starpod/cast';

import { CastSchema, type Cast } from '../cast';
import type { Episode } from './rss';

const EMPTY: Cast = {
  people: [],
  appearances: [],
  sponsors: [],
  sponsorships: []
};

let cast: Promise<Cast> | undefined;

/**
 * The cast source's cast, checked; empty without a source. Loaded once. A
 * source that returns something other than a cast fails the build.
 */
export function getCast(): Promise<Cast> {
  cast ??= (async () => {
    const loaded = await loadCast();
    if (loaded === null) {
      return EMPTY;
    }
    const result = safeParse(CastSchema, loaded);
    if (!result.success) {
      const problems = result.issues
        .map((issue) => {
          const path = issue.path?.map((segment) => segment.key).join('.');
          return `  - ${path ? `${path}: ` : ''}${issue.message}`;
        })
        .join('\n');
      throw new Error(
        `[starpod] The ${name} cast source returned a malformed cast:\n${problems}`
      );
    }
    return result.output;
  })();
  return cast;
}

/**
 * The slug of the episode a cast's `episode` names: by feed id first, then
 * by slug; undefined for an episode the feed doesn't have.
 */
export function slugFinder(episodes: Array<Episode>) {
  const byId = new Map(
    episodes.map((episode) => [episode.id, episode.episodeSlug])
  );
  const slugs = new Set(episodes.map((episode) => episode.episodeSlug));
  return (episode: string) =>
    byId.get(episode) ?? (slugs.has(episode) ? episode : undefined);
}
