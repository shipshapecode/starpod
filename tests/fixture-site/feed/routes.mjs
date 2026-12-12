// The fixture show's hosts: what each fixture URL answers. The build reads
// them through msw.mjs, the e2e suite's browsers through tests/e2e/fixture.ts
// and the unit tests through MSW too, so every fixture URL is defined here
// once. Nothing under these origins exists on the network.
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ORIGINS = {
  /** The feed and its transcripts. */
  feed: 'https://feed.fixture.example',
  /** Audio and video. */
  media: 'https://media.fixture.example',
  /** Artwork and photos. */
  art: 'https://art.fixture.example',
  /** Another host artwork redirects through, as flightcast's did to S3. */
  cdn: 'https://cdn.fixture.example',
  /** A podtrac-style analytics prefix that redirects to the media. */
  tracker: 'https://tracker.fixture.example'
};

const FILES = new URL('./files/', import.meta.url);

/**
 * @typedef {{ status: number, headers: Record<string, string>, body: Buffer | string }} Answer
 */

const TYPES = {
  '.jpg': 'image/jpeg',
  '.json': 'application/json',
  '.m3u8': 'application/vnd.apple.mpegurl',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.srt': 'application/x-subrip',
  '.svg': 'image/svg+xml',
  '.ts': 'video/mp2t',
  '.vtt': 'text/vtt',
  '.webp': 'image/webp',
  '.xml': 'application/rss+xml; charset=utf-8'
};

/** Whether a URL belongs to the fixture show, http or https. */
export function isFixtureUrl(url) {
  const { host } = new URL(url);
  return Object.values(ORIGINS).some((origin) => new URL(origin).host === host);
}

/** @returns {Answer} */
const redirect = (status, location) => ({
  status,
  headers: { location },
  body: ''
});

/** @type {Answer} */
const notFound = { status: 404, headers: {}, body: '' };

/**
 * A file under feed/files, whole or in the byte range asked for.
 * @returns {Answer}
 */
function file(path, range, type = TYPES[extname(path)]) {
  const location = new URL(path, FILES);
  if (!location.href.startsWith(FILES.href)) {
    return notFound;
  }
  let body;
  try {
    body = readFileSync(fileURLToPath(location));
  } catch {
    return notFound;
  }
  const headers = {
    'accept-ranges': 'bytes',
    'access-control-allow-origin': '*',
    'content-type': type ?? 'application/octet-stream'
  };
  const asked = /^bytes=(\d*)-(\d*)$/.exec(range ?? '');
  if (!asked) {
    return { status: 200, headers, body };
  }
  const size = body.length;
  const start = asked[1]
    ? Number(asked[1])
    : Math.max(0, size - Number(asked[2]));
  const end =
    asked[1] && asked[2] ? Math.min(Number(asked[2]), size - 1) : size - 1;
  if (start >= size || start > end) {
    return {
      status: 416,
      headers: { ...headers, 'content-range': `bytes */${size}` },
      body: ''
    };
  }
  return {
    status: 206,
    headers: { ...headers, 'content-range': `bytes ${start}-${end}/${size}` },
    body: body.subarray(start, end + 1)
  };
}

/**
 * The response to a fixture URL: `{ status, headers, body }`, or undefined
 * for a URL outside the fixture show.
 * @param {string} url
 * @param {string | null | undefined} range
 * @returns {Answer | undefined}
 */
export function respond(url, range) {
  if (!isFixtureUrl(url)) {
    return undefined;
  }
  const { host, pathname, searchParams } = new URL(url);
  const path = decodeURIComponent(pathname).replace(/^\/+/, '');
  if (path.includes('..')) {
    return notFound;
  }
  switch (host) {
    case new URL(ORIGINS.feed).host:
      if (path === 'show.xml') {
        return file('feed.xml', range);
      }
      // A transcript its host labels as plain text whatever it holds.
      if (path.startsWith('transcripts/mislabeled/')) {
        return file(path.replace('mislabeled/', ''), range, 'text/plain');
      }
      return path.startsWith('transcripts/') ? file(path, range) : notFound;

    case new URL(ORIGINS.media).host:
      return file(`media/${path}`, range);

    case new URL(ORIGINS.tracker).host: {
      // Two hops, as analytics prefixes chain: tracker, tracker, media.
      const [hop, ...rest] = path.split('/');
      if (hop === 'a') {
        return redirect(302, `${ORIGINS.tracker}/b/${rest.join('/')}`);
      }
      if (hop === 'b') {
        return redirect(307, `${ORIGINS.media}/${rest.join('/')}`);
      }
      return notFound;
    }

    case new URL(ORIGINS.cdn).host:
      // The last hop of a redirected image: back to the art host.
      return path.startsWith('moved/')
        ? redirect(302, `${ORIGINS.art}/${path.slice('moved/'.length)}`)
        : notFound;

    case new URL(ORIGINS.art).host: {
      // Moved for good to another host, which redirects again.
      if (path.startsWith('moved/')) {
        return redirect(301, `${ORIGINS.cdn}/${path}`);
      }
      // A query string and no extension.
      if (path === 'image') {
        const id = searchParams.get('id') ?? '';
        return /^[\w-]+$/.test(id) ? file(`art/${id}.jpg`, range) : notFound;
      }
      // Gone, or a web page where the image should be.
      if (path.startsWith('gone/')) {
        return notFound;
      }
      if (path.startsWith('page/')) {
        return {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
          body: '<!doctype html><title>Not an image</title><p>Nothing here.</p>'
        };
      }
      // A JPEG its host doesn't name.
      if (path.startsWith('unlabeled/')) {
        return file(
          `art/${path.slice('unlabeled/'.length)}`,
          range,
          'application/octet-stream'
        );
      }
      return file(`art/${path}`, range);
    }

    default:
      return notFound;
  }
}
