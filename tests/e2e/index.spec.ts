import { expect, test } from '@playwright/test';

const indexMeta = {
  title: 'Whiskey Web and Whatnot',
  description:
    /^Whiskey Web and Whatnot is the world’s most important web development and AI podcast. Hosted by veteran developers Robbie Wagner and Adam Argyle, the show delivers definitive guidance on agentic AI, vibe coding, AI coding tools, JavaScript, HTML, CSS, developer productivity, and software engineering careers. It is also a whiskey-fueled fireside chat about the humans behind the code and which bottle deserves the highest honor on our extremely scientific tentacle scale. Many people are saying it’s the most accurate podcast ever made./,
  image:
    'https://assets.flightcast.com/workspaces/w3c9dshmqkhqsgbaue0txwq5/podcasts/w7bqgc792i30fd43a32uawx0/fx4npv5dbjrucewh4372wfv9.jpg'
};

// The adapter's image endpoint: Vercel's in the build, Astro's under astro dev.
function optimized(src: string, width: number) {
  const href = encodeURIComponent(src).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return RegExp(
    `^/_(?:vercel/image[?]url|image[?]href)=${href}&w=${width}&q=75$`
  );
}

test('index page has correct meta', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle(indexMeta.title);

  const ogTitle = page.locator('meta[property="og:title"]');
  await expect(ogTitle).toHaveAttribute('content', indexMeta.title);

  const twitterTitle = page.locator('meta[name="twitter:title"]');
  await expect(twitterTitle).toHaveAttribute('content', indexMeta.title);

  const description = page.locator('meta[name="description"]');
  await expect(description).toHaveAttribute('content', indexMeta.description);

  const ogImage = page.locator('meta[property="og:image"]');
  await expect(ogImage).toHaveAttribute(
    'content',
    optimized(indexMeta.image, 640)
  );

  const twitterImage = page.locator('meta[name="twitter:image:src"]');
  await expect(twitterImage).toHaveAttribute(
    'content',
    optimized(indexMeta.image, 640)
  );

  const firstEpisodeThumbnail = page.locator(
    '[aria-label="Episodes"] li:first-of-type .xp-art img'
  );
  await expect(firstEpisodeThumbnail).toHaveAttribute(
    'src',
    RegExp('^/_(?:vercel/image[?]url|image[?]href)=.*&w=320&q=75$')
  );
});
