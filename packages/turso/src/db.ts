import { drizzle } from 'drizzle-orm/libsql';

import * as schema from './schema';

/**
 * The database, through Drizzle. The cast source passes ASTRO_DB_REMOTE_URL
 * and ASTRO_DB_APP_TOKEN; standalone scripts (a seed) pass their own.
 */
export function createDb(url: string, authToken?: string) {
  return drizzle({
    connection: { url, authToken },
    schema
  });
}

export type Database = ReturnType<typeof createDb>;
