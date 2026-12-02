import { expect, test } from '@playwright/test';

for (const [form, viewport] of [
  ['portrait', { width: 412, height: 839 }],
  ['landscape', { width: 839, height: 412 }]
] as const) {
  test(`orig ${form}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'webkit');
    test.setTimeout(900000);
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
      wrap(window, 'scroll');
      wrap(HTMLElement.prototype, 'focus');
      addEventListener('scroll', () => {
        const vv = window.visualViewport;
        w.__calls.push(`${t()} scroll y=${Math.round(scrollY)} vv=${vv && Math.round(vv.offsetTop)}/${vv && Math.round(vv.pageTop)}`);
      }, { passive: true });
      let last = '';
      const box = (sel: string) => {
        const el = document.querySelector(sel);
        if (!el) return '-';
        const r = el.getBoundingClientRect();
        return `${Math.round(r.top + scrollY)}+${Math.round(r.height)}`;
      };
      const tick = () => {
        const bar = document.querySelector('.ep-bar')?.getBoundingClientRect();
        const parts = ['.stage, .ep-stage, main > :first-child', '.ep-bar', '#notes', '#people', '#sponsors', '#transcript', '#more'].map(box).join(' ');
        const line = `y=${Math.round(scrollY)} h=${document.documentElement.scrollHeight} barB=${bar && Math.round(bar.bottom)} | ${parts}`;
        if (line !== last) {
          last = line;
          w.__calls.push(`${t()} frame ${line}`);
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      new MutationObserver((ms) => {
        for (const m of ms) {
          const el = m.target as Element;
          if (el.closest?.('#notes, #people, #sponsors, .ep-bar') || (m.type === 'childList' && el.tagName === 'ASTRO-ISLAND')) {
            w.__calls.push(`${t()} mut ${m.type} ${m.attributeName ?? ''} <${el.tagName?.toLowerCase()} ${(el.className || '').toString().slice(0, 30)}>`);
          }
        }
      }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'data-docked', 'ssr', 'data-truncated'] });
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
        const t0 = Date.now();
        let late = 'STILL-OFF';
        const seen: number[] = [];
        while (Date.now() - t0 < 30000) {
          const before = await underBar(href);
          await page.waitForTimeout(400);
          const after = await underBar(href);
          seen.push(after);
          if (after === before && Math.abs(after - 16) <= 1) {
            late = `LATE-OK after ${((Date.now() - t0) / 1000).toFixed(1)}s more`;
            break;
          }
        }
        const calls = [`${late} seen=${seen.join(',')}`, ...(await page.evaluate(() => (window as any).__calls).catch(() => ['(no calls)']))];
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
    for (const href of [...hrefs].reverse()) {
      await nav.locator(`a[href="${href}"]`).click();
      await settled(href);
    }
    await page.locator('.transcript-section .ep-more').click();
    for (const href of ['#more', '#notes', '#more']) {
      await nav.locator(`a[href="${href}"]`).click();
      await settled(href);
    }
    }
    expect(fails, `SUMMARY ${form} ${fails}/${runs} failed\n${traces.join('\n')}`).toBe(0);
  });
}
