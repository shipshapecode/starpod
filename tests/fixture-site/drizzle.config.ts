import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './node_modules/starpod/src/db/schema.ts',
  dialect: 'turso',
  dbCredentials: { url: 'file:fixture.db' }
});
