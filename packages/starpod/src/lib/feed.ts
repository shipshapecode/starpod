/**
 * A podcast feed's XML as plain objects: the show, and each item with the
 * fields Starpod reads, named as `rss-to-json` named them (`itunes:episode`
 * is `itunes_episode`). Nothing is validated here; src/lib/rss.ts does that.
 */
import { XMLParser, type ProcessEntitiesOptions } from 'fast-xml-parser';

// Expansion limits count only the entities a feed declares in its own
// DOCTYPE, which is where an entity bomb comes from. fast-xml-parser counts
// every reference by default, and real feeds exceed that: their show notes
// are HTML written as thousands of `&lt;` and `&amp;`.
const processEntities: ProcessEntitiesOptions & { appliesTo: 'external' } = {
  appliesTo: 'external'
};

const parser = new XMLParser({
  attributeNamePrefix: '',
  // Numeric references (`&#8217;`) as well as named ones, each once.
  htmlEntities: true,
  ignoreAttributes: false,
  processEntities,
  textNodeName: '$text'
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- parsed XML has any shape
type Node = any;

const list = (value: Node): Array<Node> =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

/** An element's text, whether or not it has attributes. */
const text = (value: Node) => value?.$text ?? value;

/** An element's text if it has some: an empty or attribute-only one has none. */
const textIn = (value: Node): string | undefined => {
  const found = text(value);
  return (typeof found === 'string' || typeof found === 'number') && `${found}` !== ''
    ? `${found}`
    : undefined;
};

export function parseFeed(xml: string) {
  const parsed = parser.parse(xml);
  const root = parsed.rss?.channel ?? parsed.feed;
  // An error page served with a 200 is not a feed with no episodes.
  if (root === undefined) {
    throw new Error('[starpod] The feed has no RSS <channel> or Atom <feed>.');
  }
  const channel = list(root)[0] ?? {};

  return {
    title: channel.title ?? '',
    description: channel.description ?? '',
    link: channel.link?.href ?? channel.link,
    image: channel.image?.url ?? channel['itunes:image']?.href ?? '',
    items: list(channel.item ?? channel.entry).map((item: Node) => {
      const date = item.pubDate ?? item.created;
      const group = item['media:group'];
      // A field rss-to-json kept only when it was there and not empty.
      const field = (name: string): Node => item[name] || undefined;
      const notes = field('content:encoded');
      return {
        // A Media RSS group's title and description come first, as they
        // did in rss-to-json; then a summary with attributes, the
        // description, and last a plain summary.
        title: textIn(group?.['media:title']) ?? text(item.title),
        description:
          textIn(group?.['media:description']) ??
          textIn(item.summary?.$text) ??
          item.description ??
          textIn(item.summary),
        published: date ? Date.parse(date) : Date.now(),
        enclosures: [
          ...list(item.enclosure),
          ...list(item['media:thumbnail']),
          ...list(item['media:content'])
        ],
        // Show notes are text even when they read as a number.
        content_encoded: notes === undefined ? undefined : `${text(notes)}`,
        podcast_transcript: field('podcast:transcript'),
        itunes_summary: field('itunes:summary'),
        itunes_duration: field('itunes:duration'),
        itunes_episode: field('itunes:episode'),
        itunes_episodeType: field('itunes:episodeType'),
        itunes_image: field('itunes:image')
      };
    })
  };
}
