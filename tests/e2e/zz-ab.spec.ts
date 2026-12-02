import { expect, test } from '@playwright/test';
const page239 = '/239';
for (const variant of ['old', 'new'] as const) {
  for (const [form, viewport] of [
    ['portrait', { width: 412, height: 839 }],
    ['landscape', { width: 839, height: 412 }]
  ] as const) {
    test(`${variant} on a ${form} phone, every section link lands its section just under the bar`, async ({
      page
    }) => {
      // Fifteen landings, each held 400ms: on CI's runners near 30s.
      test.slow();
      await page.setViewportSize(viewport);
      const nav = page.getByRole('navigation', { name: 'Episode sections' });
      const underBar = (href: string) =>
        page.evaluate((href) => {
          const bar = document
            .querySelector('.ep-bar')!
            .getBoundingClientRect();
          const top = document.querySelector(href)!.getBoundingClientRect().top;
          return Math.round(top - bar.bottom);
        }, href);
      // Where it settles: the same for 400ms, so a late re-aim can't pass.
      // Within a pixel of 16: WebKit scrolls by whole pixels and the bar's
      // edge can fall between two, so it lands a rounding either side.
      const settled = async (href: string) => {
        const t0 = Date.now();
        await expect
          .poll(async () => {
            const before = await underBar(href);
            await page.waitForTimeout(400);
            const after = await underBar(href);
            return after === before && Math.abs(after - 16) <= 1
              ? 'under the bar'
              : `${href} at ${after}px`;
          }, variant === 'old' ? {} : { timeout: 15_000 })
          .toBe('under the bar');
        console.log(`LAND ${variant} ${form} ${href} ${Date.now() - t0}`);
      };

      await page.goto(page239);
      const hrefs = await nav
        .getByRole('link')
        .evaluateAll((links) =>
          links.map((link) => link.getAttribute('href')!)
        );
      expect(hrefs.length).toBe(5);

      // First click, each on a fresh page at the top.
      for (const href of hrefs) {
        await page.goto(page239);
        await nav.locator(`a[href="${href}"]`).click();
        await settled(href);
      }

      // Repeated: from section to section, back up the page, the same link
      // twice, and across an open transcript.
      for (const href of [...hrefs].reverse()) {
        await nav.locator(`a[href="${href}"]`).click();
        await settled(href);
      }
      await nav.locator(`a[href="${hrefs[0]}"]`).click();
      await settled(hrefs[0]);
      await page.locator('.transcript-section .ep-more').click();
      for (const href of ['#more', '#notes', '#more']) {
        await nav.locator(`a[href="${href}"]`).click();
        await settled(href);
      }
    });
}
}
