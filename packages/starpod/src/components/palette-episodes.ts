import type { Episode } from '../lib/rss';

/** What the search palette matches on and shows of an episode. */
export type PaletteEpisode = Pick<
  Episode,
  | 'id'
  | 'title'
  | 'description'
  | 'episodeNumber'
  | 'episodeSlug'
  | 'episodeThumbnail'
> & {
  /** The names of its hosts and guests. */
  people: Array<string>;
};

let loading: Promise<PaletteEpisode[]> | undefined;

/** The palette's episodes, fetched once for the visit when first wanted. */
export function loadPaletteEpisodes(): Promise<PaletteEpisode[]> {
  loading ??= fetch('/api/palette.json')
    .then((res) => {
      if (!res.ok) {
        throw new Error(`palette.json: ${res.status}`);
      }
      return res.json() as Promise<PaletteEpisode[]>;
    })
    .catch((error: unknown) => {
      loading = undefined;
      throw error;
    });
  return loading;
}
