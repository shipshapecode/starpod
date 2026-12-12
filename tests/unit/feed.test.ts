import { describe, expect, it } from 'vitest';

import { parseFeed } from 'starpod/src/lib/feed';

const feed = (items: string, doctype = '') =>
  `<?xml version="1.0"?>${doctype}<rss><channel><title>Show</title>${items}</channel></rss>`;

describe('parseFeed', () => {
  it('decodes each character reference once', () => {
    const [item] = parseFeed(
      feed('<item><title>A &amp;lt;b&amp;gt; &#8217; &#x1F600; &rsquo;</title></item>')
    ).items;

    expect(item.title).toBe('A &lt;b&gt; ’ 😀 ’');
  });

  it('leaves CDATA as written', () => {
    const [item] = parseFeed(feed('<item><title><![CDATA[Raw &lt; stays]]></title></item>')).items;

    expect(item.title).toBe('Raw &lt; stays');
  });

  it('reads show notes of any length', () => {
    const notes = '&lt;p&gt;Rock &amp; roll&lt;/p&gt;'.repeat(50_000);
    const [item] = parseFeed(feed(`<item><description>${notes}</description></item>`)).items;

    expect(item.description).toBe('<p>Rock & roll</p>'.repeat(50_000));
  });

  it('decodes attributes, so enclosure URLs keep their query', () => {
    const [item] = parseFeed(
      feed('<item><enclosure url="https://x.test/a.mp3?a=1&amp;b=2" type="audio/mpeg"/></item>')
    ).items;

    expect(item.enclosures).toEqual([{ url: 'https://x.test/a.mp3?a=1&b=2', type: 'audio/mpeg' }]);
  });

  it("doesn't expand a feed's own nested entities without limit", () => {
    const doctype =
      '<!DOCTYPE rss [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;&a;&a;"><!ENTITY c "&b;&b;&b;&b;&b;&b;&b;&b;&b;&b;">]>';
    const bomb = '&c;'.repeat(200);

    let title = '';
    try {
      title = parseFeed(feed(`<item><title>${bomb}</title></item>`, doctype)).items[0].title;
    } catch {
      // Refusing the feed is as good as not expanding it.
    }

    expect(title.length).toBeLessThan(20_000);
  });
});
