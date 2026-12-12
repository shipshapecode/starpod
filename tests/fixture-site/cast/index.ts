/**
 * The fixture show's cast, written to cast.json by `pnpm feed:write` and
 * read by the site through `castFile('./cast.json')`. Appearances are keyed
 * by feed id (the guid, else the audio URL), as a hosted site's cast file
 * keys them; sponsorships by slug, as a database's rows are, so the e2e
 * suite sees both kinds of key matched.
 */
import type { Cast } from 'starpod/cast';

import { AUDIO, episodes } from '../feed/episodes';
import people from './people';
import peoplePerEpisode from './people-per-episode';
import sponsors from './sponsors';
import sponsorsPerEpisode from './sponsors-per-episode';

/** An episode's feed id, as the site reads it from the feed. */
function feedId(slug: string) {
  const episode = episodes.find((one) => one.slug === slug);
  if (!episode) {
    throw new Error(
      `The fixture cast names an episode the feed lacks: ${slug}`
    );
  }
  return episode.written?.guid === 'missing'
    ? (episode.enclosure?.url ?? AUDIO)
    : episode.guid;
}

export const cast: Cast = {
  people: people.map(({ id, name, img }) => ({ id, name, img: img ?? null })),
  appearances: Object.entries(peoplePerEpisode).flatMap(([slug, cast]) =>
    cast.map(({ id, isHost }) => ({
      episode: feedId(slug),
      personId: id,
      isHost: Boolean(isHost)
    }))
  ),
  sponsors: sponsors.map(({ id, name, url, img }) => ({ id, name, url, img })),
  sponsorships: Object.entries(sponsorsPerEpisode).flatMap(([slug, list]) =>
    list.map(({ id, url }) => ({
      episode: slug,
      sponsorId: id,
      url: url ?? null
    }))
  )
};

export default cast;
