import { getEntry } from 'astro:content';
import type { APIRoute } from 'astro';

import { cleanTranscript, generateEpisodeMarkdown } from '../lib/llms';
import { getAllEpisodes, getShowInfo } from '../lib/rss';
import { prefetchFeedTranscripts } from '../lib/episode-cues';
import { getRssTranscriptText } from '../lib/transcript';
import starpodConfig from 'virtual:starpod/config';

export async function getStaticPaths() {
  const allEpisodes = await getAllEpisodes();
  void prefetchFeedTranscripts(allEpisodes);

  return allEpisodes.flatMap((episode) => {
    return [
      {
        params: { episode: episode.episodeNumber },
        props: { episode }
      },
      {
        params: { episode: episode.episodeSlug },
        props: { episode }
      }
    ];
  });
}

export const GET: APIRoute = async ({ props }) => {
  const { episode } = props;
  const show = await getShowInfo();

  // Check for transcript (same logic as [episode].astro)
  let transcriptContent = '';
  if (episode.episodeNumber && episode.episodeNumber !== 'Bonus') {
    const transcript = await getEntry('transcripts', episode.episodeNumber);
    if (transcript?.body) {
      // Clean the transcript by removing timestamps
      transcriptContent = cleanTranscript(transcript.body);
    }
  }

  // Fall back to the RSS feed's `<podcast:transcript>` when no explicit
  // markdown transcript exists for this episode.
  if (!transcriptContent) {
    transcriptContent = (await getRssTranscriptText(episode)) || '';
  }

  const markdown = generateEpisodeMarkdown(
    episode,
    show,
    starpodConfig,
    transcriptContent
  );

  return new Response(markdown, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8'
    }
  });
};
