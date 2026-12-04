import { getCollection, getEntry } from 'astro:content';

import { getRssCues, parseMarkdownCues, type TranscriptCue } from './cues';
import type { Episode } from './rss';
import { prefetchTranscripts } from './transcript';

/**
 * Timed lines for an episode: a markdown transcript in the site's content
 * collection wins (it names speakers), then the feed's transcript. Server-only.
 */
export async function getEpisodeCues(
  episode: Episode
): Promise<Array<TranscriptCue> | null> {
  if (episode.episodeNumber && episode.episodeNumber !== 'Bonus') {
    let entry;
    try {
      entry = await getEntry('transcripts', episode.episodeNumber);
    } catch {
      entry = undefined;
    }
    if (entry?.body) {
      const cues = parseMarkdownCues(entry.body);
      if (cues.length) {
        return cues;
      }
    }
  }
  return getRssCues(episode);
}

/**
 * Start downloading the feed transcripts the build will read: those of the
 * episodes whose timed lines `getEpisodeCues` can't take from a markdown
 * transcript. Server-only.
 */
export async function prefetchFeedTranscripts(
  episodes: Array<Episode>
): Promise<void> {
  let timed: Set<string>;
  try {
    const entries = await getCollection('transcripts');
    timed = new Set(
      entries
        .filter((entry) => entry.body && parseMarkdownCues(entry.body).length)
        .map((entry) => entry.id)
    );
  } catch {
    timed = new Set();
  }
  prefetchTranscripts(
    episodes.filter(
      ({ episodeNumber }) =>
        !episodeNumber || episodeNumber === 'Bonus' || !timed.has(episodeNumber)
    )
  );
}
