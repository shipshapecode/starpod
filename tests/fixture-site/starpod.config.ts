import { castFile } from 'starpod/cast';
import { defineStarpodConfig } from 'starpod/config';

import { hosts, ORIGINS, show } from './feed/episodes';

export default defineStarpodConfig({
  blurb: 'A made-up show for testing Starpod.',
  description: show.description,
  hosts: [
    {
      name: hosts.ada.name,
      bio: 'Hosts the fixture show.',
      img: 'ada-host.jpg',
      github: 'https://github.com/example',
      twitter: 'https://x.com/example',
      website: 'https://example.com/ada'
    },
    {
      name: hosts.grace.name,
      bio: 'Also hosts the fixture show.',
      img: 'grace-byte.jpg',
      github: 'https://github.com/example',
      website: 'https://example.com/grace'
    }
  ],
  platforms: {
    apple: 'https://podcasts.apple.com/us/podcast/the-fixture-show/id0000000000',
    appleIdNumber: '0000000000',
    overcast: 'https://overcast.fm/itunes0000000000',
    pocketCasts: 'https://pca.st/fixture',
    spotify: 'https://open.spotify.com/show/fixture',
    youtube: 'https://www.youtube.com/@fixture'
  },
  // Never fetched: the build answers the fixture's URLs itself (feed/msw.mjs).
  rssFeed: `${ORIGINS.feed}/show.xml`,
  links: [{ label: 'Store', href: 'https://example.com/store', icon: 'store' }],
  cast: castFile('./cast.json'),
  head: [
    { tag: 'meta', attrs: { name: 'fixture-head', content: 'from the head option' } },
    { tag: 'script', content: "document.documentElement.dataset.fixtureHead = 'ran';" }
  ]
});
