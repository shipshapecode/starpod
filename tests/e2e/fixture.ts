/**
 * The suite's `test`: every page's requests to the fixture show's hosts
 * (its audio, video and artwork) are answered from
 * tests/fixture-site/feed/routes.mjs, the table the build reads through MSW.
 * A request that leaves the site for anywhere else fails the test.
 *
 * Redirects are followed here rather than by the browser: Chromium doesn't
 * route a media element's request again once it follows a fulfilled
 * redirect, so it would go to the network. The build still meets every
 * redirect as a real one (feed/msw.mjs).
 */
import { expect, test as base } from '@playwright/test';

import { respond } from '../fixture-site/feed/routes.mjs';

export { expect };

export const test = base.extend({
  context: async ({ context, baseURL }, use) => {
    const site = new URL(baseURL!).origin;
    const strays: Array<string> = [];
    await context.route(
      (url) => url.origin !== site,
      (route) => {
        const request = route.request();
        const range = request.headers().range;
        let answer = respond(request.url(), range);
        while (answer && answer.status >= 300 && answer.status < 400) {
          answer = respond(answer.headers.location, range);
        }
        if (!answer) {
          strays.push(request.url());
          return route.abort('blockedbyclient');
        }
        return route.fulfill({
          status: answer.status,
          headers: answer.headers,
          body: answer.body
        });
      }
    );
    await use(context);
    expect(strays, 'requests that left the fixture site').toEqual([]);
  }
});
