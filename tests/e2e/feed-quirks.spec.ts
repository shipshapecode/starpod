import { type Page } from '@playwright/test';

import { archived, episodes } from '../fixture-site/feed/episodes';
import { expect, test } from './fixture';

/*
  What real feeds send that the site must survive (feed/episodes.ts lists
  each quirk on an episode of the back catalogue). The build meets every one
  of them; these check what a listener then sees.
*/

/** A card's artwork: its address, and whether it drew. */
const cardArt = (page: Page, guid: string) =>
  page
    .locator(`.xp-card[data-id="${guid}"] .xp-art img`)
    .evaluate(async (img: HTMLImageElement) => {
      img.loading = 'eager';
      await img.decode().catch(() => {});
      return { src: img.currentSrc || img.src, drawn: img.naturalWidth > 0 };
    });

test('artwork that redirects, hides its type or is huge still shows as its own', async ({
  page
}) => {
  await page.goto('/');
  await expect(page.locator('[data-explorer][data-live]')).toBeAttached();
  // An episode without artwork shows the show's.
  const plain = episodes.find((episode) => !episode.art)!;
  const fallback = await cardArt(page, plain.guid);
  expect(fallback.drawn).toBe(true);

  for (const number of [58, 57, 56, 55, 54, 52, 51]) {
    const { art, guid } = archived(number);
    const shown = await cardArt(page, guid);
    expect(shown.drawn, `${art} draws`).toBe(true);
    expect(shown.src, `${art} is its own`).not.toBe(fallback.src);
  }
});

test('artwork that cannot load stays at its feed address, and its page still opens', async ({
  page
}) => {
  await page.goto('/');
  await expect(page.locator('[data-explorer][data-live]')).toBeAttached();
  // Gone (404), and a web page where the image should be.
  for (const number of [50, 53]) {
    const { art, guid } = archived(number);
    expect((await cardArt(page, guid)).src, `${number}'s card`).toBe(art);
  }
  for (const number of [50, 53]) {
    const { art, path } = archived(number);
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page.locator('.stage-art')).toHaveAttribute('src', art!);
  }
});

test('titles with markup, entities, emoji or great length read as written, at an address that works', async ({
  page
}) => {
  // 29's title arrives as numeric character references.
  for (const number of [48, 47, 46, 29]) {
    const { path, title } = archived(number);
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page.locator('h1.stage-title')).toHaveText(title);
  }
});

test('a transcript the feed mislabels still reads; one it cannot deliver is left out', async ({
  page
}) => {
  const missing = page.getByText('No transcript for this one yet.', {
    exact: false
  });
  // No type in the feed, or the wrong Content-Type from its host.
  for (const number of [42, 41]) {
    await page.goto(archived(number).path);
    await expect(
      page.locator('article.transcript').getByRole('button', { name: /^Play from/ }).first()
    ).toBeVisible();
    await expect(missing).toHaveCount(0);
  }
  // Missing, malformed or empty: the page says so rather than failing.
  for (const number of [40, 39, 38]) {
    const response = await page.goto(archived(number).path);
    expect(response?.status()).toBe(200);
    await expect(missing).toBeVisible();
  }
});

test('items in the shapes real feeds send read as their episodes', async ({
  page
}) => {
  const facts = page.locator('.stage-facts');
  // Durations as HH:MM:SS, and as MM:SS past the hour.
  for (const [number, length] of [
    [37, '1 hr 2 min'],
    [36, '1 hr 8 min']
  ] as const) {
    await page.goto(archived(number).path);
    await expect(facts).toContainText(length);
  }
  // A guid with no attributes: the site still finds the item's video.
  await page.goto(archived(35).path);
  await expect(facts).toContainText('Video');
  // Only an itunes:summary: it is the description.
  await page.goto(archived(31).path);
  await expect(page.locator('.stage-desc')).toHaveText(archived(31).summary);

  // No guid, and no episodeType: each is a numbered episode, listed and
  // with its own page.
  await page.goto('/');
  await expect(page.locator('[data-explorer][data-live]')).toBeAttached();
  for (const number of [34, 32]) {
    const { path, title } = archived(number);
    await expect(page.locator(`.xp-card a[href="${path}"]`).first()).toBeAttached();
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page.locator('h1.stage-title')).toHaveText(title);
    await expect(facts).toContainText(`Episode ${number}`);
    await page.goto('/');
  }
});
