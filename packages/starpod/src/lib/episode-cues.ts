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
 * Start downloading the feed transcripts the build will render: those of the
 * episodes with no markdown transcript in the site's content collection.
 */
export async function prefetchFeedTranscripts(
  episodes: Array<Episode>
): Promise<void> {
  let local: Set<string>;
  try {
    local = new Set(
      (await getCollection('transcripts')).map((entry) => entry.id)
    );
  } catch {
    local = new Set();
  }
  prefetchTranscripts(
    episodes.filter(
      ({ episodeNumber }) =>
        !episodeNumber || episodeNumber === 'Bonus' || !local.has(episodeNumber)
    )
  );
}
