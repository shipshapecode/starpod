/**
 * Serves `.vercel/output` the way Vercel does, closely enough for the e2e
 * suite: the routes in `config.json` (redirects, `Accept: text/markdown`
 * negotiation, the on-demand `_render` function) over the static files, plus
 * `/_vercel/image`.
 *
 * Usage: pnpm exec astro build && pnpm tsx scripts/serve-vercel-output.ts --port 4321
 */

import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import {
  createServer,
  type IncomingMessage,
  type ServerResponse
} from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import sharp from 'sharp';

type Route =
  | { handle: 'filesystem' }
  | {
      src: string;
      dest?: string;
      headers?: Record<string, string>;
      status?: number;
      continue?: boolean;
      has?: { type: 'header'; key: string; value: string }[];
    };

type Resolution =
  | { kind: 'redirect'; status: number; location: string }
  | { kind: 'file'; file: string; status: number; headers: Headers }
  | { kind: 'function'; headers: Headers };

type Handler = { fetch(request: Request): Promise<Response> };

const { values } = parseArgs({
  options: { port: { type: 'string', default: '4321' } }
});
const output = resolve('.vercel/output');
const staticDir = join(output, 'static');
const config = JSON.parse(
  await readFile(join(output, 'config.json'), 'utf8')
) as { routes: Route[] };
const split = config.routes.findIndex((route) => 'handle' in route);
const beforeFilesystem = config.routes.slice(0, split);
const afterFilesystem = config.routes.slice(split + 1);
const render = (
  (await import(
    pathToFileURL(join(output, 'functions/_render.func/dist/server/entry.mjs'))
      .href
  )) as { default: Handler }
).default;

const contentTypes: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8'
};

function substitute(template: string, match: RegExpExecArray) {
  return template.replace(/\$(\d+)/g, (_, index) => match[Number(index)] ?? '');
}

function matches(
  route: Exclude<Route, { handle: string }>,
  path: string,
  request: IncomingMessage
) {
  const match = new RegExp(route.src).exec(path);
  if (!match) return null;
  const satisfied = (route.has ?? []).every(({ key, value }) => {
    const header = request.headers[key.toLowerCase()];
    return typeof header === 'string' && new RegExp(`^${value}$`).test(header);
  });
  return satisfied ? match : null;
}

async function staticFile(path: string) {
  const file = normalize(join(staticDir, path));
  if (!file.startsWith(staticDir)) return null;
  for (const candidate of [file, join(file, 'index.html')]) {
    const info = await stat(candidate).catch(() => null);
    if (info?.isFile()) return candidate;
  }
  return null;
}

async function resolveRoute(
  request: IncomingMessage,
  pathname: string
): Promise<Resolution> {
  const headers = new Headers();
  let path = pathname;
  for (const route of beforeFilesystem) {
    if ('handle' in route) continue;
    const match = matches(route, path, request);
    if (!match) continue;
    for (const [key, value] of Object.entries(route.headers ?? {})) {
      headers.set(key, substitute(value, match));
    }
    const location = headers.get('location');
    if (route.status && location) {
      return { kind: 'redirect', status: route.status, location };
    }
    if (route.dest) path = substitute(route.dest, match);
    if (!route.continue) break;
  }

  const file = await staticFile(path);
  if (file) return { kind: 'file', file, status: 200, headers };

  for (const route of afterFilesystem) {
    if ('handle' in route) continue;
    const match = matches(route, path, request);
    if (!match || !route.dest) continue;
    if (route.dest === '_render') return { kind: 'function', headers };
    const fallback = await staticFile(route.dest);
    if (fallback) {
      return {
        kind: 'file',
        file: fallback,
        status: route.status ?? 200,
        headers
      };
    }
  }
  throw new Error(`No route for ${pathname}`);
}

const images = new Map<string, Promise<{ type: string; body: Buffer }>>();

// The site's own images come as paths, such as `_astro/host.jpg`.
async function source(url: string) {
  if (!/^https?:/.test(url)) {
    const file = await staticFile(`/${url.replace(/^\//, '')}`);
    if (!file) throw new Error(`No static file for ${url}`);
    return readFile(file);
  }
  const upstream = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!upstream.ok) throw new Error(`${upstream.status} fetching ${url}`);
  return Buffer.from(await upstream.arrayBuffer());
}

async function optimize(
  url: string,
  width: number,
  quality: number,
  webp: boolean
) {
  const resized = sharp(await source(url)).resize({
    width,
    withoutEnlargement: true
  });
  return webp
    ? { type: 'image/webp', body: await resized.webp({ quality }).toBuffer() }
    : { type: 'image/jpeg', body: await resized.jpeg({ quality }).toBuffer() };
}

async function image(
  request: IncomingMessage,
  query: URLSearchParams,
  response: ServerResponse
) {
  const url = query.get('url');
  if (!url) {
    response.writeHead(400).end('Missing url');
    return;
  }
  const webp = (request.headers.accept ?? '').includes('image/webp');
  const key = `${query}|${webp}`;
  let pending = images.get(key);
  if (!pending) {
    pending = optimize(
      url,
      Number(query.get('w') ?? 640),
      Number(query.get('q') ?? 75),
      webp
    );
    images.set(key, pending);
    pending.catch(() => images.delete(key));
  }
  const { type, body } = await pending;
  response.writeHead(200, {
    'content-type': type,
    'cache-control': 'public, max-age=3600'
  });
  response.end(body);
}

async function callFunction(
  request: IncomingMessage,
  response: ServerResponse,
  headers: Headers
) {
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const result = await render.fetch(
    new Request(`http://${request.headers.host}${request.url}`, {
      method: request.method,
      headers: Object.entries(request.headers).flatMap(([key, value]) =>
        value === undefined ? [] : [[key, String(value)] as [string, string]]
      ),
      ...(hasBody
        ? { body: Readable.toWeb(request) as ReadableStream, duplex: 'half' }
        : {})
    } as RequestInit)
  );
  headers.forEach((value, key) => {
    if (!result.headers.has(key)) result.headers.set(key, value);
  });
  response.writeHead(result.status, Object.fromEntries(result.headers));
  if (result.body && request.method !== 'HEAD') {
    Readable.fromWeb(result.body as never).pipe(response);
  } else {
    response.end();
  }
}

async function handle(request: IncomingMessage, response: ServerResponse) {
  const url = new URL(request.url ?? '/', 'http://localhost');
  if (url.pathname === '/_vercel/image') {
    await image(request, url.searchParams, response);
    return;
  }
  const resolution = await resolveRoute(
    request,
    decodeURIComponent(url.pathname)
  );
  switch (resolution.kind) {
    case 'redirect':
      response
        .writeHead(resolution.status, { location: resolution.location })
        .end();
      return;
    case 'function':
      await callFunction(request, response, resolution.headers);
      return;
    case 'file': {
      const type = contentTypes[extname(resolution.file)];
      response.writeHead(resolution.status, {
        ...Object.fromEntries(resolution.headers),
        ...(type ? { 'content-type': type } : {})
      });
      if (request.method === 'HEAD') response.end();
      else createReadStream(resolution.file).pipe(response);
    }
  }
}

createServer((request, response) => {
  handle(request, response).catch((error: unknown) => {
    console.error(request.url, error);
    if (!response.headersSent) response.writeHead(502);
    response.end();
  });
}).listen(Number(values.port), () => {
  console.log(`Serving ${output} on http://localhost:${values.port}`);
});
