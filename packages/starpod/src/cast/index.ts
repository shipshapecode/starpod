/**
 * Where each episode's guests and sponsors come from: a cast source. Like an
 * Astro adapter's server entrypoint, a source names a module rather than
 * passing a function, since functions can't cross from astro.config.mjs into
 * the built pages but a module path and JSON options can. The module's
 * default export loads the cast (`CastLoader`), once per build.
 *
 * `castFile(path)` is the built-in source; `tursoCast()` from
 * `@starpod/turso` reads a Turso/libSQL database. With no source, episodes
 * take their people from the feed's `<podcast:person>` tags, else the
 * show's configured hosts.
 */
import {
  array,
  boolean,
  type InferOutput,
  nullable,
  nullish,
  object,
  string
} from 'valibot';

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | Array<JsonValue>
  | { [key: string]: JsonValue };

export interface CastSource {
  /** What the source is called in messages: "cast file", "turso". */
  name: string;
  /**
   * The module that loads the cast: a URL, a bare specifier, or a path from
   * the project root. Its default export is a `CastLoader`.
   */
  entrypoint: string | URL;
  /** Passed to the loader; JSON, since it is written into the build. */
  options?: JsonValue;
  /**
   * What the cast's `episode` values are. By default each is tried as a
   * feed id, then as a slug; `'slug'` says they are always slugs, so a feed
   * id that happens to equal another episode's slug can't claim its rows.
   */
  keys?: 'slug';
}

/**
 * Every episode's people and sponsors. An `episode` is the episode's feed id
 * (its `<guid>`, else its audio URL) or its slug; feed ids are tried first,
 * so a retitled episode keyed by feed id keeps its people.
 */
export const CastSchema = object({
  people: array(
    object({ id: string(), name: string(), img: nullable(string()) })
  ),
  appearances: array(
    object({ episode: string(), personId: string(), isHost: boolean() })
  ),
  sponsors: array(
    object({
      id: string(),
      name: string(),
      url: string(),
      img: nullable(string())
    })
  ),
  sponsorships: array(
    object({
      episode: string(),
      sponsorId: string(),
      /** This episode's link for the sponsor, in place of the sponsor's own. */
      url: nullish(string())
    })
  )
});

export type Cast = InferOutput<typeof CastSchema>;

export interface CastContext {
  /** The project root, to resolve paths in the options from. */
  root: URL;
}

/** A cast source entrypoint's default export. */
export type CastLoader<Options = JsonValue | undefined> = (
  options: Options,
  context: CastContext
) => Promise<Cast>;

/**
 * Every episode's guests and sponsors from a JSON file (`Cast`), e.g.
 * `castFile('./cast.json')`. The path is resolved from the project root when
 * the site builds; a missing or malformed file fails the build.
 */
export function castFile(path: string): CastSource {
  return {
    name: 'cast file',
    entrypoint: new URL('./file.ts', import.meta.url),
    options: { path }
  };
}
