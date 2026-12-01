import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { StarpodConfig } from 'starpod/src/utils/config';

vi.mock('starpod/src/lib/optimize-episode-image', () => ({
  optimizeImage: async (image?: string) => image
}));

const config = {
  rssFeed: 'https://feed.example/podcast.xml'
} as StarpodConfig;

const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:podcast="https://podcastindex.org/namespace/1.0">
  <channel>
    <title>The Show</title>
    <description>About the show</description>
    <link>https://show.example</link>
    <itunes:image href="https://show.example/art.png"/>
    <item>
      <guid isPermaLink="false">ep-1</guid>
      <title>First Episode</title>
      <pubDate>Mon, 01 Jan 2024 00:00:00 GMT</pubDate>
      <description>Notes</description>
      <itunes:duration>600</itunes:duration>
      <itunes:episode>1</itunes:episode>
      <itunes:episodeType>full</itunes:episodeType>
      <enclosure url="https://show.example/1.mp3" type="audio/mpeg"/>
      <podcast:alternateEnclosure type="application/x-mpegURL">
        <podcast:source uri="https://show.example/1.m3u8"/>
      </podcast:alternateEnclosure>
      <podcast:person role="guest">Ada Lovelace</podcast:person>
    </item>
  </channel>
</rss>`;

async function loadRss() {
  vi.resetModules();
  return import('starpod/src/lib/rss');
}

describe('the feed', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is fetched once for the show, its episodes, and their video and people', async () => {
    fetchMock.mockImplementation(async () => new Response(FEED));
    const { getAllEpisodes, getShowInfo } = await loadRss();

    const [show, episodes] = await Promise.all([
      getShowInfo(config),
      getAllEpisodes(config),
      getAllEpisodes(config)
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(show.title).toBe('The Show');
    expect(episodes).toHaveLength(1);
    expect(episodes[0].video?.src).toBe('https://show.example/1.m3u8');
    expect(episodes[0].people?.map((person) => person.name)).toEqual([
      'Ada Lovelace'
    ]);
  });

  it('is fetched again after a failed fetch', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockImplementation(async () => new Response(FEED));
    const { getAllEpisodes } = await loadRss();

    await expect(getAllEpisodes(config)).rejects.toThrow('503');
    await expect(getAllEpisodes(config)).resolves.toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('is fetched with a deadline, and says so when it runs out', async () => {
    fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => {
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      throw new DOMException('The operation timed out.', 'TimeoutError');
    });
    const { getAllEpisodes } = await loadRss();

    await expect(getAllEpisodes(config)).rejects.toThrow(
      'Fetching the feed https://feed.example/podcast.xml timed out after 30s'
    );
  });
});
