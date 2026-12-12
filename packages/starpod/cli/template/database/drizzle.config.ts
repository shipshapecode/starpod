import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  // The tables ship with @starpod/turso.
  schema: './node_modules/@starpod/turso/src/schema.ts',
  out: './drizzle',
  dialect: 'turso',
  dbCredentials: {
    url: process.env.ASTRO_DB_REMOTE_URL!,
    authToken: process.env.ASTRO_DB_APP_TOKEN!
  }
});
