/**
 * Writes the fixture feed and every transcript from episodes.ts, and the
 * cast file from ../cast. Run
 * `pnpm feed:write` after changing the episodes; a unit test fails while the
 * files on disk and episodes.ts disagree.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import cast from '../cast';
import {
  AUDIO,
  AUDIO_BYTES,
  ORIGINS,
  feedItems,
  show,
  type FeedPerson,
  type FixtureEpisode
} from './episodes';

const escape = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const cdata = (html: string) => `<![CDATA[${html}]]>`;

const person = ({ name, role, img, href }: FeedPerson) =>
  `<podcast:person${role ? ` role="${role}"` : ''}${img ? ` img="${escape(img)}"` : ''}${href ? ` href="${escape(href)}"` : ''}>${escape(name)}</podcast:person>`;

const STREAM = `${ORIGINS.media}/video/master.m3u8`;

function enclosure(episode: FixtureEpisode) {
  const { url, type, length } = episode.enclosure ?? {
    url: AUDIO,
    type: 'audio/mpeg',
    length: AUDIO_BYTES
  };
  return `<enclosure url="${escape(url)}"${length ? ` length="${length}"` : ''} type="${type}"/>`;
}

function transcriptTag(episode: FixtureEpisode) {
  const { format, served, type } = episode.feedTranscript!;
  const url = `${ORIGINS.feed}/transcripts/${served ? `${served}/` : ''}${transcriptFile(episode)}`;
  return `<podcast:transcript url="${url}"${type === null ? '' : ` type="${TRANSCRIPT_TYPES[format]}"`}/>`;
}

/** Every non-ASCII character as a numeric reference: decimal, or hex past the BMP. */
const numericEntities = (text: string) =>
  [...text]
    .map((char) => {
      const code = char.codePointAt(0)!;
      if (code < 128) {
        return char;
      }
      return code > 0xffff ? `&#x${code.toString(16).toUpperCase()};` : `&#${code};`;
    })
    .join('');

function guidTag({ guid, written }: FixtureEpisode) {
  if (written?.guid === 'missing') {
    return undefined;
  }
  return written?.guid === 'plain' ? `<guid>${guid}</guid>` : `<guid isPermaLink="false">${guid}</guid>`;
}

function duration({ duration: seconds, written }: FixtureEpisode) {
  if (written?.duration === 'HH:MM:SS') {
    return clock(seconds);
  }
  if (written?.duration === 'MM:SS') {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }
  return seconds;
}

function description(episode: FixtureEpisode) {
  if (episode.written?.description === 'summary-only') {
    return `<itunes:summary>${escape(episode.summary)}</itunes:summary>`;
  }
  return `<description>${episode.escapedSummary ? escape(episode.summary) : cdata(episode.summary)}</description>`;
}

function item(episode: FixtureEpisode): string {
  const title = escape(episode.title);
  const lines = [
    `<title>${episode.written?.title === 'numeric-entities' ? numericEntities(title) : title}</title>`,
    guidTag(episode),
    `<pubDate>${new Date(episode.published).toUTCString()}</pubDate>`,
    description(episode),
    episode.notes && `<content:encoded>${cdata(episode.notes)}</content:encoded>`,
    enclosure(episode),
    `<itunes:duration>${duration(episode)}</itunes:duration>`,
    episode.written?.episodeType !== 'missing' &&
      `<itunes:episodeType>${episode.type}</itunes:episodeType>`,
    episode.season !== undefined &&
      `<itunes:season>${episode.season}</itunes:season>`,
    episode.number !== undefined &&
      `<itunes:episode>${episode.number}</itunes:episode>`,
    episode.art && `<itunes:image href="${escape(episode.art)}"/>`,
    // The audio again first, so the site must pick the video out of several.
    episode.video &&
      `<podcast:alternateEnclosure type="audio/mpeg" length="${AUDIO_BYTES}" title="Audio"><podcast:source uri="${AUDIO}"/></podcast:alternateEnclosure>`,
    episode.video &&
      `<podcast:alternateEnclosure type="application/x-mpegURL" title="Video"><podcast:source uri="${STREAM}"/></podcast:alternateEnclosure>`,
    episode.feedTranscript && transcriptTag(episode),
    ...(episode.people ?? []).map(person)
  ];
  return `<item>\n${lines
    .filter(Boolean)
    .map((line) => `  ${line}`)
    .join('\n')}\n</item>`;
}

export function feedXml(): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:podcast="https://podcastindex.org/namespace/1.0">
<channel>
<title>${escape(show.title)}</title>
<link>${show.link}</link>
<description>${escape(show.description)}</description>
<language>en</language>
<itunes:image href="${show.art}"/>
<image><url>${show.art}</url><title>${escape(show.title)}</title><link>${show.link}</link></image>
${feedItems.map(item).join('\n')}
</channel>
</rss>
`;
}

const clock = (seconds: number) =>
  [seconds / 3600, (seconds % 3600) / 60, seconds % 60]
    .map((part) => String(Math.floor(part)).padStart(2, '0'))
    .join(':');

const transcriptFile = (episode: FixtureEpisode) =>
  `${episode.guid}.${episode.feedTranscript!.format}`;

const TRANSCRIPT_TYPES = {
  json: 'application/json',
  srt: 'application/x-subrip',
  vtt: 'text/vtt'
};

function feedTranscript({ format, lines, raw }: NonNullable<FixtureEpisode['feedTranscript']>) {
  if (raw !== undefined) {
    return raw;
  }
  if (format === 'json') {
    return JSON.stringify(
      {
        version: '1.0.0',
        segments: lines.map(({ at, speaker, text }) => ({
          speaker,
          startTime: at,
          endTime: at + 4,
          body: text
        }))
      },
      null,
      2
    );
  }
  const separator = format === 'vtt' ? '.' : ',';
  const stamp = (seconds: number) =>
    `${clock(seconds)}${separator}${String(Math.round((seconds % 1) * 1000)).padStart(3, '0')}`;
  const cues = lines.map(
    ({ at, speaker, text }, i) =>
      `${format === 'srt' ? `${i + 1}\n` : ''}${stamp(at)} --> ${stamp(at + 4)}\n${format === 'vtt' && speaker ? `<v ${speaker}>` : ''}${text}`
  );
  return [...(format === 'vtt' ? ['WEBVTT'] : []), ...cues].join('\n\n');
}

function markdownTranscript({ style, lines }: NonNullable<FixtureEpisode['markdown']>) {
  return lines
    .map(({ at, speaker, text }) =>
      style === 'timed'
        ? `[${clock(at)}] **${speaker}:** ${text}`
        : `**${speaker}:** [${clock(at).slice(3)}] ${text}`
    )
    .join('\n\n');
}

/** Each transcript, keyed by its path in the fixture site. */
function transcriptFiles(): Record<string, string> {
  return Object.fromEntries(
    feedItems.flatMap((episode) => [
      ...(episode.feedTranscript && episode.feedTranscript.served !== 'missing'
        ? [[`feed/files/transcripts/${transcriptFile(episode)}`, feedTranscript(episode.feedTranscript)]]
        : []),
      ...(episode.markdown
        ? [[`src/content/transcripts/${episode.number}.md`, markdownTranscript(episode.markdown)]]
        : [])
    ])
  );
}

const SITE = new URL('../', import.meta.url);

/** Every generated file, keyed by its path in the fixture site. */
export function fixtureFiles(): Record<string, string> {
  return {
    'feed/files/feed.xml': feedXml(),
    'cast.json': `${JSON.stringify(cast, null, 2)}\n`,
    ...transcriptFiles()
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [path, text] of Object.entries(fixtureFiles())) {
    const file = new URL(path, SITE);
    mkdirSync(new URL('./', file), { recursive: true });
    writeFileSync(file, text);
  }
}
