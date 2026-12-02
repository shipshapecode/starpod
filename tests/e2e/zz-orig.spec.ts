import { expect, test } from '@playwright/test';

for (const [form, viewport] of [
  ['portrait', { width: 412, height: 839 }],
  ['landscape', { width: 839, height: 412 }]
] as const) {
  test(`orig ${form}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'webkit');
    test.setTimeout(400000);
    await page.setViewportSize(viewport);
    await page.addInitScript(() => {
      const w = window as any;
      w.__calls = [];
      const t0 = performance.now();
      const t = () => Math.round(performance.now() - t0);
      const wrap = (obj: any, name: string) => {
        const orig = obj[name];
        obj[name] = function (this: any, ...args: any[]) {
          const before = scrollY;
          const r = orig.apply(this, args);
          if (!(this instanceof Element && this.matches('[data-ep-nav]'))) {
            w.__calls.push(`${t()} ${name} ${this instanceof Element ? this.id || this.tagName : 'window'} ${JSON.stringify(args).slice(0, 60)} ${Math.round(before)}->${Math.round(scrollY)}`);
          }
          return r;
        };
      };
      wrap(window, 'scrollBy');
      wrap(window, 'scrollTo');
      wrap(Element.prototype, 'scrollIntoView');
      let lastY = -1;
      const tick = () => {
        if (Math.round(scrollY) !== lastY) {
          lastY = Math.round(scrollY);
          const bar = document.querySelector('.ep-bar')?.getBoundingClientRect();
          w.__calls.push(`${t()} frame y=${lastY} h=${document.documentElement.scrollHeight} barB=${bar && Math.round(bar.bottom)}`);
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      addEventListener('scrollend', () => w.__calls.push(`${t()} scrollend y=${Math.round(scrollY)}`));
      addEventListener('pageshow', (e) => w.__calls.push(`${t()} pageshow persisted=${(e as PageTransitionEvent).persisted}`));
      document.addEventListener('astro:page-load', () => w.__calls.push(`${t()} astro:page-load y=${Math.round(scrollY)}`));
      for (const el of [Element.prototype]) {
        const d = Object.getOwnPropertyDescriptor(el, 'scrollTop')!;
        Object.defineProperty(el, 'scrollTop', {
          get: d.get,
          set(v) {
            if (this === document.documentElement || this === document.body) w.__calls.push(`${t()} scrollTop= ${v}`);
            d.set!.call(this, v);
          }
        });
      }
      w.__calls.push(`0 start state=${JSON.stringify(history.state)} nav=${JSON.stringify((performance.getEntriesByType('navigation')[0] as any)?.type)} restoration=${history.scrollRestoration} url=${location.href}`);
    });
    const nav = page.getByRole('navigation', { name: 'Episode sections' });
    const underBar = (href: string) =>
      page.evaluate((href) => {
        const bar = document.querySelector('.ep-bar')!.getBoundingClientRect();
        const top = document.querySelector(href)!.getBoundingClientRect().top;
        return Math.round(top - bar.bottom);
      }, href);
    let fails = 0;
    const traces: string[] = [];
    let runs = 0;
    const settled = async (href: string) => {
      runs++;
      try {
        await expect
          .poll(async () => {
            const before = await underBar(href);
            await page.waitForTimeout(400);
            const after = await underBar(href);
            return after === before && Math.abs(after - 16) <= 1 ? 'under the bar' : `${href} at ${after}px`;
          })
          .toBe('under the bar');
      } catch (e) {
        const calls = await page.evaluate(() => (window as any).__calls).catch(() => ['(no calls)']);
        fails++;
        traces.push(`FAIL ${form} ${href} ${String(e).match(/Received: .*/)?.[0]}\n${calls.join('\n')}\nEND`);
      }
    };
    for (let round = 0; round < 3; round++) {
    await page.goto('/239');
    const hrefs = await nav.getByRole('link').evaluateAll((links) => links.map((l) => l.getAttribute('href')!));
    for (const href of hrefs) {
      await page.goto('/239');
      await nav.locator(`a[href="${href}"]`).click();
      await settled(href);
    }
    }
    expect(fails, `SUMMARY ${form} ${fails}/${runs} failed\n${traces.join('\n')}`).toBe(0);
  });
}
