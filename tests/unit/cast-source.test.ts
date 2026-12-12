import { describe, expect, it, vi } from 'vitest';
import type { Cast } from 'starpod/cast';
import type { Episode } from 'starpod/src/lib/rss';

// Whatever the source, every page reads people and sponsors through
// people.ts and sponsors.ts. A cast names an episode by its feed id (as a
// cast file does) or by its slug (as the Turso database does).
const cast: Cast = {
  people: [
    { id: 'robbie', name: 'Robbie Wagner', img: 'robbie.jpg' },
    { id: 'adam', name: 'Adam Argyle', img: null },
    { id: 'jane', name: 'Jane Guest', img: null }
  ],
  appearances: [
    { episode: 'guid-1', personId: 'robbie', isHost: true },
    { episode: 'guid-1', personId: 'adam', isHost: true },
    { episode: 'guid-1', personId: 'jane', isHost: false },
    { episode: 'guid-gone', personId: 'jane', isHost: false },
    { episode: 'guid-1', personId: 'nobody', isHost: false },
    // By slug.
    { episode: 'four', personId: 'jane', isHost: false }
  ],
  sponsors: [
    { id: 'acme', name: 'Acme', url: 'https://acme.test', img: null },
    { id: 'bolt', name: 'Bolt', url: 'https://bolt.test', img: 'bolt.png' }
  ],
  sponsorships: [
    // An empty link is no link: the sponsor's own is used.
    { episode: 'guid-1', sponsorId: 'acme', url: '' },
    { episode: 'guid-2', sponsorId: 'acme', url: null },
    { episode: 'two', sponsorId: 'bolt', url: 'https://bolt.test/?ep=two' },
    { episode: 'guid-gone', sponsorId: 'bolt' }
  ]
};

vi.mock('virtual:starpod/config', () => ({
  default: {
    hosts: [
      { name: 'Robbie Wagner', bio: '', img: 'robbie.jpg' },
      { name: 'Adam Argyle', bio: '', img: 'adam.jpg' }
    ]
  }
}));

vi.mock('virtual:starpod/cast', () => ({
  name: 'test',
  keys: undefined,
  default: async () => cast
}));

vi.mock('starpod/src/lib/rss', () => ({
  getAllEpisodes: async () => [
    // In the cast.
    {
      id: 'guid-1',
      episodeSlug: 'one',
      people: [{ name: 'Someone Else', role: 'guest' }]
    },
    // Not in the cast's appearances; the feed names its people.
    {
      id: 'guid-2',
      episodeSlug: 'two',
      people: [
        { name: 'Robbie Wagner', role: 'host' },
        { name: 'Feed Guest', role: 'guest' }
      ]
    },
    // Named nowhere.
    { id: 'guid-3', episodeSlug: 'three' },
    // In the cast by slug. Its feed id is the slug of none.
    { id: 'https://cdn.test/four.mp3', episodeSlug: 'four' },
    // A slug that is another episode's feed id: the feed id wins.
    { id: 'guid-5', episodeSlug: 'guid-1' }
  ]
}));

const { peopleBySlug } = await import('starpod/src/lib/people');
const { episodeSponsors } = await import('starpod/src/lib/sponsors');
const { slugFinder } = await import('starpod/src/lib/cast-source');

describe('a cast source', () => {
  it('names an episode it lists, and the feed’s tags give way to it', async () => {
    expect((await peopleBySlug()).get('one')).toEqual([
      { id: 'robbie', name: 'Robbie Wagner', img: 'robbie.jpg', isHost: true },
      { id: 'adam', name: 'Adam Argyle', img: null, isHost: true },
      { id: 'jane', name: 'Jane Guest', img: null, isHost: false }
    ]);
  });

  it('finds an episode by slug when no feed id matches', async () => {
    expect((await peopleBySlug()).get('four')).toEqual([
      { id: 'jane', name: 'Jane Guest', img: null, isHost: false }
    ]);
  });

  it('tries feed ids before slugs', async () => {
    // guid-1's people go to the episode with that feed id, not that slug,
    // which has the hosts.
    expect((await peopleBySlug()).get('guid-1')?.map(({ id }) => id)).toEqual([
      'robbie',
      'adam'
    ]);
  });

  it('leaves an episode it does not list to the feed, matching names to its people', async () => {
    expect((await peopleBySlug()).get('two')).toEqual([
      { id: 'robbie', name: 'Robbie Wagner', img: 'robbie.jpg', isHost: true },
      { id: 'feed-guest', name: 'Feed Guest', img: null, isHost: false }
    ]);
  });

  it('gives an episode named nowhere the show’s hosts, as the people they match', async () => {
    // Adam's record has no photo, so the config's fills in.
    expect((await peopleBySlug()).get('three')).toEqual([
      { id: 'robbie', name: 'Robbie Wagner', img: 'robbie.jpg', isHost: true },
      { id: 'adam', name: 'Adam Argyle', img: 'adam.jpg', isHost: true }
    ]);
  });

  it('skips appearances on episodes the feed no longer has, and of unknown people', async () => {
    const all = [...(await peopleBySlug()).values()].flat();
    expect(all.some((person) => person.id === 'nobody')).toBe(false);
    expect((await peopleBySlug()).size).toBe(5);
  });

  it('gives each episode its sponsors, with the episode’s own link, counting only episodes the feed has', async () => {
    const { bySlug, presented } = await episodeSponsors();
    expect(bySlug.get('one')).toEqual([
      { id: 'acme', name: 'Acme', url: 'https://acme.test', img: null }
    ]);
    expect(bySlug.get('two')).toEqual([
      { id: 'acme', name: 'Acme', url: 'https://acme.test', img: null },
      {
        id: 'bolt',
        name: 'Bolt',
        url: 'https://bolt.test/?ep=two',
        img: 'bolt.png'
      }
    ]);
    expect(bySlug.has('three')).toBe(false);
    expect(presented).toEqual(
      new Map([
        ['acme', 2],
        ['bolt', 1]
      ])
    );
  });
});

describe('a cast source that returns something else', () => {
  it('fails the build, naming the source and the problem', async () => {
    vi.resetModules();
    vi.doMock('virtual:starpod/cast', () => ({
      name: 'broken',
      keys: undefined,
      default: async () => ({ ...cast, people: [{ id: 'x', name: 'X' }] })
    }));
    const { getCast } = await import('starpod/src/lib/cast-source');
    await expect(getCast()).rejects.toThrow(
      /The broken cast source returned a malformed cast:\n {2}- people\.0\.img: /
    );
    vi.doUnmock('virtual:starpod/cast');
  });
});

describe('a cast naming one episode by feed id and by slug', () => {
  it('lists each person and sponsor on it once, with the first own link in cast order', async () => {
    vi.resetModules();
    vi.doMock('virtual:starpod/cast', () => ({
      name: 'twice',
      keys: undefined,
      default: async (): Promise<Cast> => ({
        ...cast,
        appearances: [
          { episode: 'guid-1', personId: 'jane', isHost: false },
          { episode: 'one', personId: 'jane', isHost: true },
          { episode: 'one', personId: 'robbie', isHost: true }
        ],
        sponsorships: [
          { episode: 'guid-1', sponsorId: 'acme' },
          { episode: 'one', sponsorId: 'acme', url: 'https://acme.test/?ep=1' },
          { episode: 'guid-1', sponsorId: 'acme', url: 'https://acme.test/x' },
          { episode: 'two', sponsorId: 'bolt', url: 'https://bolt.test/?ep=2' },
          { episode: 'guid-2', sponsorId: 'bolt', url: 'https://bolt.test/x' }
        ]
      })
    }));
    const { peopleBySlug } = await import('starpod/src/lib/people');
    const { episodeSponsors } = await import('starpod/src/lib/sponsors');
    expect((await peopleBySlug()).get('one')).toEqual([
      { id: 'jane', name: 'Jane Guest', img: null, isHost: false },
      { id: 'robbie', name: 'Robbie Wagner', img: 'robbie.jpg', isHost: true }
    ]);
    const { bySlug, presented } = await episodeSponsors();
    expect(bySlug.get('one')).toEqual([
      { id: 'acme', name: 'Acme', url: 'https://acme.test/?ep=1', img: null }
    ]);
    expect(bySlug.get('two')?.map(({ url }) => url)).toEqual([
      'https://bolt.test/?ep=2'
    ]);
    expect(presented).toEqual(
      new Map([
        ['acme', 1],
        ['bolt', 1]
      ])
    );
    vi.doUnmock('virtual:starpod/cast');
  });
});

describe('a cast source that returns null', () => {
  it('fails the build rather than building without a cast', async () => {
    vi.resetModules();
    vi.doMock('virtual:starpod/cast', () => ({
      name: 'empty-handed',
      keys: undefined,
      default: async () => null
    }));
    const { getCast } = await import('starpod/src/lib/cast-source');
    await expect(getCast()).rejects.toThrow(
      /The empty-handed cast source returned a malformed cast/
    );
    vi.doUnmock('virtual:starpod/cast');
  });
});

describe('no cast source', () => {
  it('leaves people to the feed and the hosts, and gives no sponsors', async () => {
    vi.resetModules();
    vi.doUnmock('virtual:starpod/cast');
    const { peopleBySlug } = await import('starpod/src/lib/people');
    const { episodeSponsors } = await import('starpod/src/lib/sponsors');
    const people = await peopleBySlug();
    expect(people.get('one')).toEqual([
      { id: 'someone-else', name: 'Someone Else', img: null, isHost: false }
    ]);
    expect(people.get('three')?.map(({ id }) => id)).toEqual([
      'robbie-wagner',
      'adam-argyle'
    ]);
    expect((await episodeSponsors()).bySlug.size).toBe(0);
  });
});

describe('slugFinder', () => {
  const episodes = [
    { id: 'two', episodeSlug: 'one' },
    { id: 'guid-2', episodeSlug: 'two' }
  ] as Array<Episode>;

  it('tries a key as a feed id first', () => {
    expect(slugFinder(episodes, false)('two')).toBe('one');
  });

  it("reads every key as a slug for a source that says so, so a feed id can't claim another episode's rows", () => {
    expect(slugFinder(episodes, true)('two')).toBe('two');
  });
});
