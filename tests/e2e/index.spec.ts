import { type Page } from '@playwright/test';

import { episodes, show } from '../fixture-site/feed/episodes';
import { expect, test } from './fixture';

/** The width an image URL serves at, once the page has loaded it. */
const servedWidth = (page: Page, src: string) =>
  page.evaluate(
    (src) =>
      new Promise<number>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image.naturalWidth);
        image.onerror = reject;
        image.src = src;
      }),
    src
  );

test('index page has correct meta', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle(show.title);

  const ogTitle = page.locator('meta[property="og:title"]');
  await expect(ogTitle).toHaveAttribute('content', show.title);

  const twitterTitle = page.locator('meta[name="twitter:title"]');
  await expect(twitterTitle).toHaveAttribute('content', show.title);

  const description = page.locator('meta[name="description"]');
  await expect(description).toHaveAttribute('content', show.description);

  // The show's artwork, resized by the site to 640 wide rather than linked
  // from the feed's art host.
  const ogImage = await page
    .locator('meta[property="og:image"]')
    .getAttribute('content');
  expect(ogImage).not.toContain('fixture.example');
  expect(await servedWidth(page, ogImage!)).toBe(640);
  await expect(
    page.locator('meta[name="twitter:image:src"]')
  ).toHaveAttribute('content', ogImage!);

  // The newest episode's own artwork, resized to 320 wide.
  const thumbnail = await page
    .locator('[aria-label="Episodes"] li:first-of-type .xp-art img')
    .getAttribute('src');
  expect(thumbnail).not.toContain('fixture.example');
  expect(thumbnail).not.toBe(ogImage);
  expect(await servedWidth(page, thumbnail!)).toBe(320);
});

test("every page has the head option's tags, after Starpod's own", async ({ page }) => {
  for (const path of ['/', `/${episodes[0].slug}`, '/about']) {
    await page.goto(path);

    await expect(page.locator('head meta[name="fixture-head"]')).toHaveAttribute(
      'content',
      'from the head option'
    );
    await expect(page.locator('html')).toHaveAttribute('data-fixture-head', 'ran');
    // Added to Starpod's tags, not in place of them.
    await expect(page.locator('head meta[name="description"]')).toHaveCount(1);
  }
});
