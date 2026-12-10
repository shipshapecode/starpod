import { describe, expect, it } from 'vitest';
import {
  loadNotesSearch,
  mergeNotes,
  parseExcerpt,
  searchNotes,
  type NotesHit
} from 'starpod/src/components/notes-search';
import type { PaletteEpisode } from 'starpod/src/components/palette-episodes';

const episode = (n: number): PaletteEpisode => ({
  id: `episode-${n}`,
  title: `Episode ${n}`,
  description: '',
  episodeNumber: String(n),
  episodeSlug: `slug-${n}`,
  episodeThumbnail: '',
  people: []
});
const episodes = [1, 2, 3, 4, 5, 6, 7, 8].map(episode);
const bySlug = new Map(episodes.map((e) => [e.episodeSlug, e]));
const hit = (slug: string, text = slug): NotesHit => ({
  slug,
  excerpt: [{ text, mark: false }]
});

describe('mergeNotes', () => {
  it('keeps the hits the instant search did not find, in order', () => {
    const rows = mergeNotes(
      [episodes[1]!],
      [hit('slug-3'), hit('slug-2'), hit('slug-1')],
      bySlug,
      5
    );
    expect(rows.map((row) => row.episode.id)).toEqual([
      'episode-3',
      'episode-1'
    ]);
    expect(rows[0]!.excerpt).toEqual([{ text: 'slug-3', mark: false }]);
  });

  it('drops hits for episodes it does not know, and repeats', () => {
    const rows = mergeNotes(
      [],
      [hit('gone'), hit('slug-4'), hit('slug-4')],
      bySlug,
      5
    );
    expect(rows.map((row) => row.episode.id)).toEqual(['episode-4']);
  });

  it('dedupes against every instant match, not only those shown', () => {
    // Nine instant matches; the palette shows eight of them.
    const instant = [...episodes, episode(9)];
    expect(mergeNotes(instant, [hit('slug-8')], bySlug, 5)).toEqual([]);
  });

  it('caps the rows', () => {
    const rows = mergeNotes(
      [],
      episodes.map((e) => hit(e.episodeSlug)),
      bySlug,
      5
    );
    expect(rows).toHaveLength(5);
  });
});

describe('parseExcerpt', () => {
  it('reads the marks as parts, and decodes what Pagefind escaped', () => {
    expect(
      parseExcerpt('We talk <mark>Ember</mark> &lt;3 and <mark>Ember</mark>')
    ).toEqual([
      { text: 'We talk ', mark: false },
      { text: 'Ember', mark: true },
      { text: ' <3 and ', mark: false },
      { text: 'Ember', mark: true }
    ]);
  });

  it('never yields markup', () => {
    expect(parseExcerpt('&lt;script&gt;x&lt;/script&gt;')).toEqual([
      { text: '<script>x</script>', mark: false }
    ]);
    expect(parseExcerpt('')).toEqual([]);
  });
});

describe('loadNotesSearch', () => {
  it('has no index to load under astro dev, and makes no request', async () => {
    expect(import.meta.env.DEV).toBe(true);
    expect(await loadNotesSearch()).toBeNull();
    expect(await searchNotes('ember')).toEqual([]);
  });
});
