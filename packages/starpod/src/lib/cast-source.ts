/**
 * The site's cast, from its cast source (`virtual:starpod/cast`), for
 * people.ts and sponsors.ts. Server-only.
 */
import { safeParse } from 'valibot';
import loadCast, { keys, name } from 'virtual:starpod/cast';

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
 * source that returns something other than a cast, null included, fails the
 * build.
 */
export function getCast(): Promise<Cast> {
  cast ??= (async () => {
    if (name === null) {
      return EMPTY;
    }
    const result = safeParse(CastSchema, await loadCast());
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
 * by slug, or by slug alone for a source whose keys are slugs; undefined
 * for an episode the feed doesn't have.
 */
export function slugFinder(episodes: Array<Episode>, onlySlugs = keys === 'slug') {
  const byId = new Map(
    onlySlugs ? [] : episodes.map((episode) => [episode.id, episode.episodeSlug])
  );
  const slugs = new Set(episodes.map((episode) => episode.episodeSlug));
  return (episode: string) =>
    byId.get(episode) ?? (slugs.has(episode) ? episode : undefined);
}
