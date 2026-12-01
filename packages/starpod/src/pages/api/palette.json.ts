import type { APIRoute } from 'astro';
import type { PaletteEpisode } from '../../components/palette-episodes';
import { peopleBySlug } from '../../lib/people';
import { getAllEpisodes } from '../../lib/rss';

export const prerender = true;

export const GET: APIRoute = async () => {
  const cast = await peopleBySlug();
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
      episodeThumbnail,
      people: cast.get(episodeSlug)?.map((person) => person.name) ?? []
    })
  );

  return new Response(JSON.stringify(episodes), {
    headers: {
      'Content-Type': 'application/json'
    }
  });
};
