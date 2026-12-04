// Preloaded into the fixture site's build, dev server and seed
// (`node --import ./feed/msw.mjs`): every request to the fixture show's
// hosts is answered from routes.mjs. Anything else that isn't Google Fonts
// fails the run, so the build can never quietly reach the network.
import process from 'node:process';

import { http, HttpResponse, passthrough } from 'msw';
import { setupServer } from 'msw/node';

import { respond } from './routes.mjs';

const server = setupServer(
  http.all(
    /^https?:\/\/[^/]+\.fixture\.example\//,
    ({ request }) => {
      const { status, headers, body } = respond(
        request.url,
        request.headers.get('range')
      );
      return new HttpResponse(body.length ? body : null, { status, headers });
    }
  ),
  // The integration's typefaces, which Astro downloads and self-hosts.
  http.all(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, () => passthrough())
);

server.listen({
  onUnhandledRequest(request) {
    console.error(`[fixture] Unhandled request to ${request.url}`);
    process.exitCode = 1;
    throw new Error(`[fixture] ${request.url} is not a fixture URL`);
  }
});
