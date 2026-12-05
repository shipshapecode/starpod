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

  describe('items real feeds send', () => {
    async function episodesOf(...items: Array<string>) {
      const feed = FEED.replace(
        '  </channel>',
        `${items.join('\n')}\n  </channel>`
      );
      fetchMock.mockImplementation(async () => new Response(feed));
      const { getAllEpisodes } = await loadRss();
      return getAllEpisodes(config);
    }

    // A well-formed item, from which each case swaps or drops one tag.
    function item(guid: string, edit: (xml: string) => string = (xml) => xml) {
      return edit(`<item>
        <guid isPermaLink="false">${guid}</guid>
        <title>Episode ${guid}</title>
        <pubDate>Tue, 02 Jan 2024 00:00:00 GMT</pubDate>
        <description>Notes</description>
        <itunes:duration>60</itunes:duration>
        <itunes:episode>2</itunes:episode>
        <itunes:episodeType>full</itunes:episodeType>
        <enclosure url="https://show.example/${guid}.mp3" type="audio/mpeg"/>
      </item>`);
    }

    function duration(value: string) {
      return (xml: string) =>
        xml.replace(/<itunes:duration>.*<\/itunes:duration>/, value);
    }

    it('reads an itunes:duration as seconds, clock-style or bare', async () => {
      const episodes = await episodesOf(
        item('hms', duration('<itunes:duration>01:02:03</itunes:duration>')),
        item('ms', duration('<itunes:duration>12:34</itunes:duration>')),
        item('long-ms', duration('<itunes:duration>62:03</itunes:duration>')),
        item('none', duration(''))
      );

      expect(
        Object.fromEntries(
          episodes.map((episode) => [episode.id, episode.duration])
        )
      ).toEqual({ 'ep-1': 600, hms: 3723, ms: 754, 'long-ms': 3723, none: 0 });
    });

    it('keeps an item with no guid, identified by its enclosure', async () => {
      const episodes = await episodesOf(
        item('no-guid', (xml) => xml.replace(/<guid.*<\/guid>/, ''))
      );

      expect(episodes.map((episode) => episode.id)).toEqual([
        'ep-1',
        'https://show.example/no-guid.mp3'
      ]);
    });

    it('keeps a guid with no attributes, and finds its video by it', async () => {
      const episodes = await episodesOf(
        item('plain', (xml) =>
          xml.replace(
            /<guid.*<\/guid>/,
            `<guid>plain</guid>
            <podcast:alternateEnclosure type="video/mp4">
              <podcast:source uri="https://show.example/plain.mp4"/>
            </podcast:alternateEnclosure>`
          )
        )
      );

      expect(episodes[1].id).toBe('plain');
      expect(episodes[1].video?.src).toBe('https://show.example/plain.mp4');
    });

    it('keeps an all-digit title as text', async () => {
      const episodes = await episodesOf(
        item('digits', (xml) =>
          xml.replace(/<title>.*<\/title>/, '<title>1984</title>')
        )
      );

      expect(episodes[1].title).toBe('1984');
      expect(episodes[1].episodeSlug).toBe('1984');
    });

    it('treats an item with no itunes:episodeType as a full episode', async () => {
      const episodes = await episodesOf(
        item('untyped', (xml) =>
          xml.replace(/<itunes:episodeType>.*<\/itunes:episodeType>/, '')
        )
      );

      expect(episodes.map((episode) => episode.episodeNumber)).toEqual([
        '1',
        '2'
      ]);
    });

    it('falls back to itunes:summary when an item has no description', async () => {
      const episodes = await episodesOf(
        item('summary-only', (xml) =>
          xml.replace(
            /<description>.*<\/description>/,
            '<itunes:summary>Summary notes</itunes:summary>'
          )
        )
      );

      expect(episodes[1].description).toBe('Summary notes');
      expect(episodes[1].content).toBe('Summary notes');
    });

    it('keeps an item whose pubDate does not parse', async () => {
      const episodes = await episodesOf(
        item('undated', (xml) =>
          xml.replace(
            /<pubDate>.*<\/pubDate>/,
            '<pubDate>sometime last week</pubDate>'
          )
        )
      );

      expect(
        episodes.map((episode) => [episode.id, episode.published])
      ).toEqual([
        ['ep-1', Date.parse('Mon, 01 Jan 2024 00:00:00 GMT')],
        ['undated', 0]
      ]);
    });

    it('decodes character references in titles before slugging them', async () => {
      const episodes = await episodesOf(
        item('refs', (xml) =>
          xml.replace(
            /<title>.*<\/title>/,
            '<title>Emoji &#x1F600; and it&#8217;s &amp; more</title>'
          )
        )
      );

      expect(episodes[1].title).toBe('Emoji \u{1F600} and it’s & more');
      expect(episodes[1].episodeSlug).toBe('emoji-\u{1F600}-and-its-more');
    });
  });
});
