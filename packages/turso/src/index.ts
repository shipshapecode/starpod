/**
 * `tursoCast()`: a Starpod cast source that reads each episode's guests and
 * sponsors from a Turso/libSQL database (the tables in ./schema.ts), at
 * ASTRO_DB_REMOTE_URL with ASTRO_DB_APP_TOKEN. This module stays free of the
 * database client, so starpod.config.ts can import it cheaply; the build
 * loads ./cast.ts.
 */
import type { CastSource } from 'starpod/cast';

export function tursoCast(): CastSource {
  return {
    name: 'turso',
    entrypoint: new URL('./cast.ts', import.meta.url),
    // The tables key episodes by slug.
    keys: 'slug'
  };
}
