// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';

import type { StarpodConfig } from 'starpod/src/utils/config';

import { archived, episodes, ORIGINS } from '../fixture-site/feed/episodes';
import { respond } from '../fixture-site/feed/routes.mjs';
import { fixtureFiles } from '../fixture-site/feed/write-feed';

vi.mock('starpod/src/lib/optimize-episode-image', () => ({
  optimizeImage: async (image?: string) => image
}));

// The fixture show's hosts, answered from the table the site's build and
// the e2e suite use.
const server = setupServer(
  http.all(/\.fixture\.example\//, ({ request }) => {
    const { status, headers, body } = respond(
      request.url,
      request.headers.get('range')
    )!;
    return new HttpResponse(body.length ? body : null, { status, headers });
  })
);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());

const config = { rssFeed: `${ORIGINS.feed}/show.xml` } as StarpodConfig;

async function load() {
  vi.resetModules();
  const rss = await import('starpod/src/lib/rss');
  const transcript = await import('starpod/src/lib/transcript');
  return { ...rss, ...transcript };
}

describe('the fixture feed', () => {
  test('is on disk as episodes.ts describes it (run `pnpm feed:write` if not)', () => {
    for (const [path, text] of Object.entries(fixtureFiles())) {
      expect(
        readFileSync(resolve('tests/fixture-site', path), 'utf8'),
        path
      ).toBe(text);
    }
  });

  test('gives the site the episodes, numbers and slugs the specs name', async () => {
    const { getAllEpisodes } = await load();
    const parsed = await getAllEpisodes(config);
    expect(
      parsed.map(({ episodeNumber, episodeSlug, video }) => ({
        episodeNumber,
        episodeSlug,
        video: Boolean(video)
      }))
    ).toEqual(
      episodes.map(({ number, slug, video }) => ({
        episodeNumber: number === undefined ? 'Bonus' : String(number),
        episodeSlug: slug,
        video: Boolean(video)
      }))
    );
  });

  test('picks the video out of several alternate enclosures', async () => {
    const { getAllEpisodes } = await load();
    const hero = (await getAllEpisodes(config))[0]!;
    expect(hero.video).toEqual({
      src: `${ORIGINS.media}/video/master.m3u8`,
      type: 'application/x-mpegURL'
    });
  });

  test('reads a transcript with no type, or under the wrong Content-Type', async () => {
    const { getAllEpisodes, getRssTranscriptParagraphs } = await load();
    const parsed = await getAllEpisodes(config);
    for (const number of [42, 41]) {
      const episode = parsed.find(({ id }) => id === archived(number).guid)!;
      expect(
        (await getRssTranscriptParagraphs(episode))?.length,
        `${number}`
      ).toBeGreaterThan(0);
    }
  });

  test('leaves out a transcript that is missing, malformed or empty', async () => {
    const { getAllEpisodes, getRssTranscriptParagraphs } = await load();
    const parsed = await getAllEpisodes(config);
    for (const number of [40, 39, 38]) {
      const episode = parsed.find(({ id }) => id === archived(number).guid)!;
      expect(episode.transcriptUrl, `${number}`).toBeTruthy();
      expect(await getRssTranscriptParagraphs(episode), `${number}`).toBeNull();
    }
  });

  test('fails the build with the reason when the feed host errors', async () => {
    server.use(
      http.get(
        `${ORIGINS.feed}/show.xml`,
        () => new HttpResponse(null, { status: 500 })
      )
    );
    const { getAllEpisodes } = await load();
    await expect(getAllEpisodes(config)).rejects.toThrow(
      `Fetching the feed ${ORIGINS.feed}/show.xml failed: 500`
    );
    server.resetHandlers();
  });
});

describe('the fixture hosts', () => {
  const vtt = `${ORIGINS.feed}/transcripts/fixture-sections.vtt`;
  const size = readFileSync(
    resolve(
      __dirname,
      '../fixture-site/feed/files/transcripts/fixture-sections.vtt'
    )
  ).length;

  test('answer a suffix range longer than the file with the whole file', () => {
    const { status, headers, body } = respond(vtt, `bytes=-${size + 1000}`)!;
    expect(status).toBe(206);
    expect(headers['content-range']).toBe(`bytes 0-${size - 1}/${size}`);
    expect(body.length).toBe(size);
  });

  test('refuse a range that starts past the end', () => {
    const { status, headers } = respond(vtt, `bytes=${size}-`)!;
    expect(status).toBe(416);
    expect(headers['content-range']).toBe(`bytes */${size}`);
  });

  test('keep double-encoded dot segments inside the fixture files', () => {
    expect(
      respond(
        `${ORIGINS.media}/%252e%252e/%252e%252e/%252e%252e/package.json`,
        null
      )!.status
    ).toBe(404);
  });

  test('serve artwork only for a plain id', () => {
    expect(respond(`${ORIGINS.art}/image?id=episode-amber`, null)!.status).toBe(
      200
    );
    expect(
      respond(`${ORIGINS.art}/image?id=../../../art/episode-amber`, null)!
        .status
    ).toBe(404);
  });
});
