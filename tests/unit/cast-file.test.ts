import { describe, expect, it, vi } from 'vitest';
import type { CastFile } from 'starpod/src/cast-file';

// A site built without the database (as starpod.dev builds them) reads every
// episode's people and sponsors from a cast file. Episodes are keyed there by
// feed id; the site keys its pages by slug.
const castFile: CastFile = {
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
    { episode: 'guid-1', personId: 'nobody', isHost: false }
  ],
  sponsors: [
    { id: 'acme', name: 'Acme', url: 'https://acme.test', img: null },
    { id: 'bolt', name: 'Bolt', url: 'https://bolt.test', img: 'bolt.png' }
  ],
  sponsorships: [
    { episode: 'guid-1', sponsorId: 'acme' },
    { episode: 'guid-2', sponsorId: 'acme' },
    { episode: 'guid-2', sponsorId: 'bolt' },
    { episode: 'guid-gone', sponsorId: 'bolt' }
  ]
};

vi.mock('virtual:starpod/config', () => ({
  default: {
    hosts: [
      { name: 'Robbie Wagner', bio: '', img: 'robbie.jpg' },
      { name: 'Adam Argyle', bio: '', img: 'adam.jpg' }
    ]
  },
  database: false,
  castFile
}));

vi.mock('starpod/src/lib/rss', () => ({
  getAllEpisodes: async () => [
    // In the cast file.
    { id: 'guid-1', episodeSlug: 'one', people: [{ name: 'Someone Else', role: 'guest' }] },
    // Not in the cast file; the feed names its people.
    { id: 'guid-2', episodeSlug: 'two', people: [{ name: 'Robbie Wagner', role: 'host' }, { name: 'Feed Guest', role: 'guest' }] },
    // Named nowhere.
    { id: 'guid-3', episodeSlug: 'three' }
  ]
}));

const { peopleBySlug } = await import('starpod/src/lib/people');
const { episodeSponsors } = await import('starpod/src/lib/sponsors');

describe('the cast file', () => {
  it('names an episode it lists, and the feed’s tags give way to it', async () => {
    expect((await peopleBySlug()).get('one')).toEqual([
      { id: 'robbie', name: 'Robbie Wagner', img: 'robbie.jpg', isHost: true },
      { id: 'adam', name: 'Adam Argyle', img: null, isHost: true },
      { id: 'jane', name: 'Jane Guest', img: null, isHost: false }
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
    expect((await peopleBySlug()).size).toBe(3);
  });

  it('gives each episode its sponsors, counting only episodes the feed has', async () => {
    const { bySlug, presented } = await episodeSponsors();
    expect(bySlug.get('one')?.map((s) => s.id)).toEqual(['acme']);
    expect(bySlug.get('two')?.map((s) => s.id)).toEqual(['acme', 'bolt']);
    expect(bySlug.has('three')).toBe(false);
    expect(presented).toEqual(new Map([['acme', 2], ['bolt', 1]]));
  });
});
