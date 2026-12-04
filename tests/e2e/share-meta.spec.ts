import { expect, test } from '@playwright/test';

// Link-preview crawlers (Slack, iMessage, Bluesky, X, Discord) and search
// engines drop relative URLs in these tags, so a share shows no artwork.
async function sharedUrls(page: import('@playwright/test').Page) {
  const tagged = await page
    .locator(
      'meta[property="og:image"], meta[name="twitter:image:src"], meta[property="og:url"]'
    )
    .evaluateAll((tags) =>
      tags.map((tag) => [
        tag.getAttribute('property') ?? tag.getAttribute('name'),
        tag.getAttribute('content')
      ])
    );
  const canonical = await page
    .locator('link[rel="canonical"]')
    .getAttribute('href');
  const structured = (
    await page.locator('script[type="application/ld+json"]').allTextContents()
  ).flatMap((text) => {
    const item = JSON.parse(text) as { '@type': string; image?: string };
    return item.image ? [[`${item['@type']} image`, item.image]] : [];
  });
  return [...tagged, ['canonical', canonical], ...structured];
}

for (const path of [
  '/',
  '/fehh-x-www-ai-vr-and-the-future-of-web-development'
]) {
  test(`${path} shares absolute URLs`, async ({ page }) => {
    await page.goto(path);
    const urls = await sharedUrls(page);
    expect(urls.map(([name]) => name)).toEqual(
      expect.arrayContaining([
        'og:image',
        'twitter:image:src',
        'og:url',
        'canonical'
      ])
    );
    for (const [name, url] of urls) {
      expect(url, `${name} is absolute`).toMatch(/^https:\/\//);
    }
  });
}
