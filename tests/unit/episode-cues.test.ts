import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  getEpisodeCues,
  prefetchFeedTranscripts
} from 'starpod/src/lib/episode-cues';
import type { Episode } from 'starpod/src/lib/rss';

vi.mock('astro:content', () => ({
  getEntry: vi.fn(),
  getCollection: vi.fn(async () => [
    { id: '7', body: '[00:00:05] **Al:** Timed and named.' },
    { id: '8', body: 'A transcript with no times.' }
  ])
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('prefetchFeedTranscripts', () => {
  it('downloads only the feed transcripts no timed markdown transcript replaces', async () => {
    vi.stubEnv('DEV', false);
    const fetchMock = vi.fn(async (_url: string) => ({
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

  it('leaves an episode with neither transcript alone, and gives it no lines', async () => {
    vi.stubEnv('DEV', false);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const episode = {
      episodeNumber: '9',
      transcriptUrl: undefined
    } as unknown as Episode;

    await prefetchFeedTranscripts([episode]);

    expect(await getEpisodeCues(episode)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
