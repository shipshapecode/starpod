import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  // The tables ship with @starpod/turso.
  schema: './node_modules/@starpod/turso/src/schema.ts',
  // Only Starpod's tables: a push never touches anything else in the database.
  tablesFilter: ['Episode', 'Person', 'HostOrGuest', 'Sponsor', 'SponsorForEpisode'],
  out: './drizzle',
  dialect: 'turso',
  dbCredentials: {
    url: process.env.ASTRO_DB_REMOTE_URL!,
    authToken: process.env.ASTRO_DB_APP_TOKEN!
  }
});
