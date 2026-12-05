import {
  caseyArchive,
  episodes,
  featured,
  guests,
  hosts
} from '../../feed/episodes';

type Cast = Array<{ id: string; isHost?: boolean }>;

const both: Cast = [
  { id: hosts.ada.id, isHost: true },
  { id: hosts.grace.id, isHost: true }
];
const rotation = [guests.sam, guests.robin];

/**
 * Who appears on which episode, keyed by episode slug. Episodes the
 * database doesn't list take their people from the feed, or have none.
 */
export default {
  [featured.sections.slug]: [
    ...both,
    { id: guests.casey.id },
    { id: guests.devon.id }
  ],
  [featured.split.slug]: both,
  [featured.firstTimer.slug]: [
    { id: hosts.ada.id, isHost: true },
    { id: guests.jordan.id, isHost: true },
    { id: guests.priya.id }
  ],
  [featured.longTranscript.slug]: [...both, { id: guests.tess.id }],
  [featured.ethics.slug]: [...both, { id: guests.casey.id }],
  [caseyArchive.slug]: [...both, { id: guests.casey.id }],
  // Every fifth episode of the back catalogue has a guest from the rotation.
  ...Object.fromEntries(
    episodes
      .filter(({ guid }) => guid.startsWith('fixture-archive-'))
      .filter(({ slug }, i) => i % 5 === 0 && slug !== caseyArchive.slug)
      .map(({ slug }, i) => [slug, [...both, { id: rotation[i % 2]!.id }]])
  )
} satisfies Record<string, Cast>;
