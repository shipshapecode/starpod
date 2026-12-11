/**
 * The guests and sponsors of every episode as a file, for a site built
 * without the database: the same rows as its tables (src/db/schema.ts), with
 * episodes keyed by their feed id (the <guid>, else the audio URL) rather
 * than a slug, so a retitled episode keeps its people. starpod.dev writes one
 * per build; `starpod({ cast: './cast.json' })` reads it.
 */
import {
  array,
  boolean,
  type InferOutput,
  nullable,
  object,
  string
} from 'valibot';

export const CastFileSchema = object({
  people: array(object({ id: string(), name: string(), img: nullable(string()) })),
  appearances: array(
    object({ episode: string(), personId: string(), isHost: boolean() })
  ),
  sponsors: array(
    object({ id: string(), name: string(), url: string(), img: nullable(string()) })
  ),
  sponsorships: array(object({ episode: string(), sponsorId: string() }))
});

export type CastFile = InferOutput<typeof CastFileSchema>;
