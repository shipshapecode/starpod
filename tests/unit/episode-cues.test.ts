import { afterEach, describe, expect, it, vi } from 'vitest';

import { prefetchFeedTranscripts } from 'starpod/src/lib/episode-cues';
import type { Episode } from 'starpod/src/lib/rss';

vi.mock('astro:content', () => ({
  getEntry: vi.fn(),
  getCollection: vi.fn(async () => [{ id: '7' }])
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('prefetchFeedTranscripts', () => {
  it('downloads only the feed transcripts no markdown transcript replaces', async () => {
    vi.stubEnv('DEV', false);
    const fetchMock = vi.fn(async () => ({
      ok: true,
      text: async () => '',
      headers: { get: () => null }
    }));
    vi.stubGlobal('fetch', fetchMock);
    const episode = (episodeNumber: string, transcriptUrl: string) =>
      ({ episodeNumber, transcriptUrl }) as Episode;

    await prefetchFeedTranscripts([
      episode('7', 'https://example.com/prefetch-7.vtt'),
      episode('8', 'https://example.com/prefetch-8.vtt'),
      episode('Bonus', 'https://example.com/prefetch-bonus.vtt')
    ]);

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'https://example.com/prefetch-8.vtt',
      'https://example.com/prefetch-bonus.vtt'
    ]);
  });
});
