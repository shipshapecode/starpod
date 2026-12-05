// Preloaded into the fixture site's build, dev server and seed
// (`node --import ./feed/msw.mjs`): every request to the fixture show's
// hosts is answered from routes.mjs. Anything else that isn't Google Fonts
// fails the run, so the build can never quietly reach the network.
import process from 'node:process';

import { http, HttpResponse, passthrough } from 'msw';
import { setupServer } from 'msw/node';

import { respond } from './routes.mjs';

/**
 * The body as a stream that has already ended. MSW never settles a reader's
 * cancel() on a body it streams itself, and Astro's image probe
 * (inferRemoteSize) cancels once it has an image's size, so every artwork
 * timed out unread and the build kept the feed's URLs.
 */
const closedStream = (body) =>
  new ReadableStream({
    start(controller) {
      controller.enqueue(typeof body === 'string' ? new TextEncoder().encode(body) : body);
      controller.close();
    }
  });

const server = setupServer(
  http.all(
    /^https?:\/\/[^/]+\.fixture\.example\//,
    ({ request }) => {
      const { status, headers, body } = respond(
        request.url,
        request.headers.get('range')
      );
      return new HttpResponse(body.length ? closedStream(body) : null, {
        status,
        headers
      });
    }
  ),
  // The integration's typefaces, which Astro downloads and self-hosts
  // (fonts.google.com lists them for Astro 7's font resolver).
  http.all(/^https:\/\/fonts\.(google|googleapis|gstatic)\.com\//, () => passthrough())
);

server.listen({
  onUnhandledRequest(request) {
    console.error(`[fixture] Unhandled request to ${request.url}`);
    process.exitCode = 1;
    throw new Error(`[fixture] ${request.url} is not a fixture URL`);
  }
});
