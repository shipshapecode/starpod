import { htmlToText } from 'html-to-text';
import parseFeed from 'rss-to-json';
import {
  array,
  fallback,
  number,
  object,
  optional,
  parse,
  pipe,
  string,
  transform,
  union
} from 'valibot';

import { decodeEntities } from './entities';
import {
  extractGuids,
  extractPeopleByGuid,
  extractVideosByGuid,
  type FeedPerson,
  type FeedVideo
} from './feed-media';
import { optimizeImage } from './optimize-episode-image';
import type { StarpodConfig } from '../utils/config';
import { dasherize } from '../utils/dasherize';
import { truncate } from '../utils/truncate';

// rss-to-json is CJS with `__esModule: true` and both `exports.parse` and
// `exports.default` pointing at the same function, so what the default import
// yields depends on whether the bundler externalized it. Normalize both
// shapes to the parse function.
type ParseFeedFn = (
  url: string,
  config: { adapter: (config: unknown) => Promise<unknown> }
) => Promise<unknown>;
const parseFeedModule: unknown = parseFeed;
const parseRssFeed: ParseFeedFn =
  typeof parseFeedModule === 'function'
    ? (parseFeedModule as ParseFeedFn)
    : (parseFeedModule as { parse: ParseFeedFn }).parse;

// Shares one load among every caller in the process, concurrent ones
// included. A failed load is forgotten so the next call tries again.
function once<Args extends Array<unknown>, T>(
  load: (...args: Args) => Promise<T>
): (...args: Args) => Promise<T> {
  let pending: Promise<T> | undefined;
  return (...args) => {
    if (!pending) {
      pending = load(...args);
      pending.catch(() => (pending = undefined));
    }
    return pending;
  };
}

// The deadline covers the whole request, body included, so a server that
// stalls fails the build instead of hanging it. Every page needs the feed, so
// it gets longer than the optional transcripts' 10s.
const FEED_TIMEOUT_MS = 30_000;

const fetchFeedXml = once(async (url: string) => {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(FEED_TIMEOUT_MS)
    });
    if (!response.ok) {
      throw new Error(
        `[starpod] Fetching the feed ${url} failed: ${response.status}`
      );
    }
    return await response.text();
  } catch (error) {
    // An abort is a DOMException, which isn't an Error in every runtime.
    if ((error as { name?: unknown } | null)?.name === 'TimeoutError') {
      throw new Error(
        `[starpod] Fetching the feed ${url} timed out after ${FEED_TIMEOUT_MS / 1000}s`,
        { cause: error }
      );
    }
    throw error;
  }
});

// rss-to-json only takes a URL and fetches it with axios; an axios adapter
// hands it the shared feed text instead.
function parseFeedXml(url: string) {
  return parseRssFeed(url, {
    adapter: async (config) => ({
      data: await fetchFeedXml(url),
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
      request: {}
    })
  });
}

// Inside Astro (dev, build, vitest) the config comes from the integration's
// virtual module. Standalone scripts (e.g. `db/seed.ts` under tsx) have no
// Vite, so they must pass their config explicitly and the dynamic import is
// never reached.
async function resolveRssFeed(config?: StarpodConfig): Promise<string> {
  if (config) {
    return config.rssFeed;
  }
  const { default: starpodConfig } = await import('virtual:starpod/config');
  return starpodConfig.rssFeed;
}

export interface Show {
  title: string;
  description: string;
  image: string;
  link: string;
}

export interface Episode {
  id: string;
  title: string;
  published: number;
  description: string;
  duration: number;
  content: string;
  episodeImage?: string;
  episodeNumber?: string;
  episodeSlug: string;
  episodeThumbnail?: string;
  audio: {
    src: string;
    type: string;
  };
  // The episode's video stream, from a `<podcast:alternateEnclosure>` with a
  // video or HLS type. When present the site leads with video and offers a
  // switch to audio.
  video?: FeedVideo;
  // The episode's hosts and guests from its `<podcast:person>` tags, when the
  // feed names them (src/lib/people.ts prefers the guests database).
  people?: Array<FeedPerson>;
  // A transcript referenced by the feed's `<podcast:transcript>` tag, if any.
  // Used as a fallback when no explicit markdown transcript is provided for the
  // episode.
  transcriptUrl?: string;
  transcriptType?: string;
}

// A single `<podcast:transcript>` entry from the RSS feed.
const TranscriptSchema = object({
  url: string(),
  type: optional(string()),
  language: optional(string()),
  rel: optional(string())
});

// A feed may list zero, one, or several transcripts per episode. Prefer a JSON
// transcript (Flightcast's format), then VTT, then whatever comes first.
function pickTranscript(
  transcript:
    | { url: string; type?: string }
    | Array<{ url: string; type?: string }>
    | undefined
) {
  if (!transcript) {
    return undefined;
  }

  const list = Array.isArray(transcript) ? transcript : [transcript];

  return (
    list.find((t) => t.type?.toLowerCase().includes('json')) ??
    list.find((t) => t.type?.toLowerCase().includes('vtt')) ??
    list[0]
  );
}

// An `<itunes:duration>` is seconds or a clock time (`HH:MM:SS` or `MM:SS`).
function toSeconds(duration: number | string): number {
  const seconds =
    typeof duration === 'number'
      ? duration
      : duration
          .split(':')
          .reduce((total, part) => total * 60 + Number(part), 0);
  return Number.isFinite(seconds) ? seconds : 0;
}

// fast-xml-parser, under rss-to-json, turns all-digit text into a number.
const Text = pipe(
  union([string(), number()]),
  transform((text) => `${text}`)
);

export const getShowInfo = once(async (config?: StarpodConfig) => {
  const showInfo = (await parseFeedXml(await resolveRssFeed(config))) as Show;
  showInfo.image = (await optimizeImage(showInfo.image, {
    height: 640,
    width: 640
  })) as string;
  return showInfo;
});

export const getAllEpisodes = once(async (config?: StarpodConfig) => {
  let FeedSchema = object({
    items: array(
      object({
        title: pipe(Text, transform(decodeEntities)),
        // NaN when the pubDate doesn't parse.
        published: fallback(number(), 0),
        description: optional(Text),
        itunes_summary: optional(Text),
        content_encoded: optional(string()),
        podcast_transcript: optional(
          union([TranscriptSchema, array(TranscriptSchema)])
        ),
        itunes_duration: optional(
          pipe(union([number(), string()]), transform(toSeconds)),
          0
        ),
        itunes_episode: optional(number()),
        itunes_episodeType: optional(string(), 'full'),
        itunes_image: optional(object({ href: optional(string()) })),
        // A feed may list several enclosures (e.g. the audio file plus a
        // generated cover image); the image enclosure has no `type`.
        enclosures: array(
          object({
            url: string(),
            type: optional(string())
          })
        )
      })
    )
  });

  const feedUrl = await resolveRssFeed(config);
  const [feed, xml] = await Promise.all([
    parseFeedXml(feedUrl),
    fetchFeedXml(feedUrl)
  ]);
  const videos = extractVideosByGuid(xml);
  const people = extractPeopleByGuid(xml);
  const guids = extractGuids(xml);
  let items = parse(FeedSchema, feed).items.map((item, index) => ({
    ...item,
    guid: guids[index]
  }));

  let episodes: Array<Episode> = await Promise.all(
    items
      .filter((item) => item.itunes_episodeType !== 'trailer')
      .map(
        async ({
          description: feedDescription,
          itunes_summary,
          content_encoded,
          guid,
          title,
          enclosures,
          published,
          podcast_transcript,
          itunes_duration,
          itunes_episode,
          itunes_episodeType,
          itunes_image
        }) => {
          const episodeNumber =
            itunes_episodeType === 'bonus' ? 'Bonus' : `${itunes_episode}`;
          const episodeSlug = dasherize(title);
          const description =
            feedDescription ?? itunes_summary ?? content_encoded ?? '';
          const episodeContent = content_encoded || description;
          const transcript = pickTranscript(podcast_transcript);
          const audioEnclosure =
            enclosures.find((enclosure) =>
              enclosure.type?.toLowerCase().startsWith('audio/')
            ) ?? enclosures[0];
          const id = guid ?? audioEnclosure.url;

          return {
            id,
            title,
            content: episodeContent,
            description: truncate(htmlToText(description), 260),
            duration: itunes_duration,
            episodeImage: itunes_image?.href,
            episodeNumber,
            episodeSlug,
            episodeThumbnail: await optimizeImage(itunes_image?.href),
            published,
            transcriptUrl: transcript?.url,
            transcriptType: transcript?.type,
            audio: {
              src: audioEnclosure.url,
              type: audioEnclosure.type ?? 'audio/mpeg'
            },
            video: videos.get(id),
            people: people.get(id)
          };
        }
      )
  );

  return episodes;
});
