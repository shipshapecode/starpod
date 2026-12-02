import { expect, test } from '@playwright/test';

// Which part of the landing trace hides the WebKit mislanding: a page-wide
// rAF loop, or reading scrollY around each scroll call?
const variants = {
  plain: () => {},
  noreveal: () => {
    document.addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.textContent = '.ep-reveal, .ep-grow { animation: none !important; }';
      document.head.append(style);
    });
  }
};
    }
  }
};

for (const variant of Object.keys(variants) as (keyof typeof variants)[]) {
  for (const [form, viewport] of [
    ['portrait', { width: 412, height: 839 }],
    ['landscape', { width: 839, height: 412 }]
  ] as const) {
    test(`${variant} ${form}`, async ({ page }, info) => {
      test.skip(info.project.name !== 'webkit');
      test.slow();
      await page.setViewportSize(viewport);
      await page.addInitScript(variants[variant]);
      const nav = page.getByRole('navigation', { name: 'Episode sections' });
      const underBar = (href: string) =>
        page.evaluate((href) => {
          const bar = document.querySelector('.ep-bar')!.getBoundingClientRect();
          return Math.round(document.querySelector(href)!.getBoundingClientRect().top - bar.bottom);
        }, href);
      const results: string[] = [];
      for (const href of ['#notes', '#people', '#sponsors', '#transcript', '#more']) {
        await page.goto('/239');
        await nav.locator(`a[href="${href}"]`).click();
        let last = NaN;
        let ok = false;
        const t0 = Date.now();
        while (Date.now() - t0 < 15000) {
          const before = await underBar(href);
          await page.waitForTimeout(400);
          last = await underBar(href);
          if (before === last && Math.abs(last - 16) <= 1) {
            ok = true;
            break;
          }
        }
        const detail = ok
          ? ''
          : await page.evaluate((href) => {
              const h = document.querySelector(`${href} h2`);
              return `(y=${Math.round(scrollY)} h2translate=${h && getComputedStyle(h).translate} h2top=${h && Math.round(h.getBoundingClientRect().top)})`;
            }, href);
        results.push(`${href}:${ok ? 'ok' : last + detail}`);
      }
      console.log(`BIS ${variant} ${form} ${results.join(' ')}`);
      expect(results.every((r) => r.endsWith(':ok')), results.join(' ')).toBe(true);
    });
  }
}
