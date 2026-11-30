import type { APIRoute } from 'astro';
import type { PaletteEpisode } from '../../components/palette-episodes';
import { getAllEpisodes } from '../../lib/rss';

export const prerender = true;

export const GET: APIRoute = async () => {
  const episodes: PaletteEpisode[] = (await getAllEpisodes()).map(
    ({
      id,
      title,
      description,
      episodeNumber,
      episodeSlug,
      episodeThumbnail
    }) => ({
      id,
      title,
      description,
      episodeNumber,
      episodeSlug,
      episodeThumbnail
    })
  );

  return new Response(JSON.stringify(episodes), {
    headers: {
      'Content-Type': 'application/json'
    }
  });
};
