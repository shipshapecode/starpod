// @vitest-environment node
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { pushSQLiteSchema } from 'drizzle-kit/api';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { tursoCast } from '@starpod/turso';
import { createDb } from '@starpod/turso/db';
import * as schema from '@starpod/turso/schema';
import loadTursoCast from '../../packages/turso/src/cast';

const root = new URL('file:///site/');

/** A local database file with the schema's tables, seeded. */
async function database() {
  const url = `file:${join(mkdtempSync(join(tmpdir(), 'starpod-turso-')), 'cast.db')}`;
  const db = createDb(url);
  await (await pushSQLiteSchema(schema, db)).apply();
  await db
    .insert(schema.Episode)
    .values([{ episodeSlug: 'one' }, { episodeSlug: 'two' }]);
  await db.insert(schema.Person).values([
    { id: 'robbie', name: 'Robbie Wagner', img: 'robbie.jpg' },
    { id: 'jane', name: 'Jane Guest' }
  ]);
  await db.insert(schema.HostOrGuest).values([
    { episodeSlug: 'one', personId: 'robbie', isHost: true },
    { episodeSlug: 'one', personId: 'jane', isHost: false }
  ]);
  await db
    .insert(schema.Sponsor)
    .values([
      { id: 'acme', name: 'Acme', url: 'https://acme.test', img: 'acme.svg' }
    ]);
  await db.insert(schema.SponsorForEpisode).values([
    { episodeSlug: 'two', sponsorId: 'acme', url: 'https://acme.test/?ep=two' },
    { episodeSlug: 'one', sponsorId: 'acme' }
  ]);
  return url;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('tursoCast()', () => {
  it('names its loader, with no options', () => {
    const source = tursoCast();
    expect(source.name).toBe('turso');
    expect(fileURLToPath(source.entrypoint as URL)).toMatch(
      /packages[\\/]turso[\\/]src[\\/]cast\.ts$/
    );
    expect(source.options).toBeUndefined();
  });

  it('reads the cast from the database, keyed by episode slug', async () => {
    vi.stubEnv('ASTRO_DB_REMOTE_URL', await database());
    expect(await loadTursoCast(undefined, { root })).toEqual({
      people: [
        { id: 'robbie', name: 'Robbie Wagner', img: 'robbie.jpg' },
        { id: 'jane', name: 'Jane Guest', img: null }
      ],
      appearances: [
        { episode: 'one', personId: 'robbie', isHost: true },
        { episode: 'one', personId: 'jane', isHost: false }
      ],
      sponsors: [
        { id: 'acme', name: 'Acme', url: 'https://acme.test', img: 'acme.svg' }
      ],
      sponsorships: [
        { episode: 'one', sponsorId: 'acme', url: null },
        { episode: 'two', sponsorId: 'acme', url: 'https://acme.test/?ep=two' }
      ]
    });
  });

  it('warns and gives an empty cast when the database is out of reach', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubEnv('ASTRO_DB_REMOTE_URL', 'file:/nonexistent/dir/cast.db');
    expect(await loadTursoCast(undefined, { root })).toEqual({
      people: [],
      appearances: [],
      sponsors: [],
      sponsorships: []
    });
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(/out of reach/),
      expect.anything()
    );
  });

  it('warns and gives an empty cast without a database URL', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubEnv('ASTRO_DB_REMOTE_URL', '');
    expect((await loadTursoCast(undefined, { root })).people).toEqual([]);
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(/ASTRO_DB_REMOTE_URL is not set/)
    );
  });
});
