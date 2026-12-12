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

  it('refuses a page that is not a feed', () => {
    expect(() => parseFeed('<html><body>Bad gateway</body></html>')).toThrow(/no RSS/);
  });

  it('takes a feed with no episodes', () => {
    expect(parseFeed(feed('')).items).toEqual([]);
  });

  it("prefers a Media RSS group's title and description", () => {
    const [item] = parseFeed(
      feed(
        '<item><title>Plain</title><description>Plain notes</description><media:group><media:title>Group</media:title><media:description>Group notes</media:description></media:group></item>'
      )
    ).items;

    expect([item.title, item.description]).toEqual(['Group', 'Group notes']);
  });

  it('falls back to the description when the summary is empty', () => {
    const [item] = parseFeed(
      feed('<item><summary type="text"></summary><description>Full notes</description></item>')
    ).items;

    expect(item.description).toBe('Full notes');
  });

  it('takes a plain summary when there is no description', () => {
    const [item] = parseFeed(feed('<item><summary>Notes</summary></item>')).items;

    expect(item.description).toBe('Notes');
  });

  it("keeps the item's title when the group's is empty", () => {
    const [item] = parseFeed(
      feed('<item><title>Plain</title><media:group><media:title></media:title></media:group></item>')
    ).items;

    expect(item.title).toBe('Plain');
  });

  it('has no description from an empty or attribute-only summary', () => {
    const items = parseFeed(
      feed('<item><summary type="text"/></item><item><summary></summary></item>')
    ).items;

    expect(items.map((item) => item.description)).toEqual([undefined, undefined]);
  });

  it('keeps show notes as text when they read as a number', () => {
    const [item] = parseFeed(
      feed('<item><content:encoded>&#49;</content:encoded><itunes:episode>7</itunes:episode></item>')
    ).items;

    expect([item.content_encoded, item.itunes_episode]).toEqual(['1', 7]);
  });
});
