import { describe, expect, it, vi } from 'vitest';
import {
  loadNotesSearch,
  mergeNotes,
  parseExcerpt,
  searchNotes,
  searchWith,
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
    expect(await searchNotes('ember', [])).toEqual([]);
  });
});

describe('searchWith', () => {
  const pagefindWith = (count: number) => {
    const data = vi.fn((n: number) =>
      Promise.resolve({
        url: `/slug-${n}/`,
        excerpt: `<mark>Ember</mark> ${n}`
      })
    );
    const search = vi.fn(() =>
      Promise.resolve({
        results: Array.from({ length: count }, (_, i) => ({
          data: () => data(i + 1)
        }))
      })
    );
    return {
      data,
      search,
      pagefind: { options: vi.fn(), init: vi.fn(), filters: vi.fn(), search }
    };
  };

  it('has Pagefind leave out the excluded slugs', async () => {
    const { pagefind, search } = pagefindWith(2);
    const hits = await searchWith(pagefind, 'ember', ['slug-7', 'slug-8']);
    expect(search).toHaveBeenCalledWith('ember', {
      filters: { slug: { none: ['slug-7', 'slug-8'] } }
    });
    expect(hits).toEqual([
      {
        slug: 'slug-1',
        excerpt: [
          { text: 'Ember', mark: true },
          { text: ' 1', mark: false }
        ]
      },
      expect.objectContaining({ slug: 'slug-2' })
    ]);
  });

  it('filters nothing with nothing to exclude', async () => {
    const { pagefind, search } = pagefindWith(1);
    await searchWith(pagefind, 'ember', []);
    expect(search).toHaveBeenCalledWith('ember', undefined);
  });

  it('loads data for the first five results only', async () => {
    const { pagefind, data } = pagefindWith(12);
    const hits = await searchWith(pagefind, 'ember', []);
    expect(data).toHaveBeenCalledTimes(5);
    expect(hits.map((hit) => hit.slug)).toEqual([
      'slug-1',
      'slug-2',
      'slug-3',
      'slug-4',
      'slug-5'
    ]);
  });
});
