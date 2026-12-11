import type { PaletteEpisode } from './palette-episodes';

/** A stretch of a show-notes snippet; `mark` where it matched the search. */
export interface ExcerptPart {
  text: string;
  mark: boolean;
}

/** An episode whose show notes match a search, with the matching snippet. */
export interface NotesHit {
  slug: string;
  excerpt: Array<ExcerptPart>;
}

/** A show-notes result the palette shows: the episode and its snippet. */
export interface NotesMatch {
  episode: PaletteEpisode;
  excerpt: Array<ExcerptPart>;
}

/** The part of Pagefind's browser module the palette uses. */
interface PagefindModule {
  options(options: { excerptLength?: number }): Promise<void>;
  init(): Promise<void>;
  search(
    query: string,
    options?: { filters?: { slug: { none: Array<string> } } }
  ): Promise<{
    results: Array<{ data(): Promise<{ url: string; excerpt: string }> }>;
  } | null>;
}

export interface NotesSearch {
  search(query: string, exclude: Array<string>): Promise<Array<NotesHit>>;
}

/** Results whose data (url and snippet) is loaded, per search: as many as
 * the palette shows. */
const TOP_RESULTS = 5;

let loading: Promise<NotesSearch | null> | undefined;

/**
 * The show-notes search, from the Pagefind index `astro build` writes to
 * `/pagefind/`. Loaded once for the visit when first wanted. Resolves to
 * null, without a request, under `astro dev` (which builds no index), and
 * to null for the rest of the visit if the index fails to load: the
 * palette then searches titles, numbers and people only.
 */
export function loadNotesSearch(): Promise<NotesSearch | null> {
  if (import.meta.env.DEV) {
    return Promise.resolve(null);
  }
  loading ??= (async () => {
    try {
      const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
      const pagefind = (await import(
        /* @vite-ignore */ `${base}pagefind/pagefind.js`
      )) as PagefindModule;
      await pagefind.options({ excerptLength: 14 });
      await pagefind.init();
      // init() returns before the index loads. An empty search waits for
      // it, throws if pagefind-entry.json, the meta or the wasm failed,
      // and returns without fetching anything more.
      await pagefind.search('');
      return {
        search: (query: string, exclude: Array<string>) =>
          searchWith(pagefind, query, exclude)
      };
    } catch {
      return null;
    }
  })();
  return loading;
}

/**
 * The episodes whose show notes match, best first, leaving out the
 * episodes (by slug) in `exclude`: those the instant search already found.
 * Pagefind leaves them out itself, so the hits it loads are all new.
 */
export async function searchNotes(
  query: string,
  exclude: Array<string>
): Promise<Array<NotesHit>> {
  const notes = query.trim() ? await loadNotesSearch() : null;
  return notes ? notes.search(query.trim(), exclude) : [];
}

/** A search of a loaded Pagefind index; each record carries its episode's
 * slug as the `slug` filter. Exported for tests. */
export async function searchWith(
  pagefind: PagefindModule,
  query: string,
  exclude: Array<string>
): Promise<Array<NotesHit>> {
  const found = await pagefind.search(
    query,
    exclude.length ? { filters: { slug: { none: exclude } } } : undefined
  );
  const data = await Promise.all(
    (found?.results ?? []).slice(0, TOP_RESULTS).map((result) => result.data())
  );
  return data.map(({ url, excerpt }) => ({
    slug: slugOf(url),
    excerpt: parseExcerpt(excerpt)
  }));
}

/** `/<slug>` (perhaps under a base path, or with a trailing slash) → slug. */
function slugOf(url: string): string {
  return (
    url
      .replace(/[?#].*$/, '')
      .replace(/\/+$/, '')
      .split('/')
      .pop() ?? ''
  );
}

/**
 * Pagefind's excerpt is text with `<`, `>` escaped and the matches wrapped
 * in `<mark>`. Read it into parts rather than letting it near innerHTML.
 */
export function parseExcerpt(excerpt: string): Array<ExcerptPart> {
  const parts: Array<ExcerptPart> = [];
  let mark = false;
  for (const piece of excerpt.split(/(<mark>|<\/mark>)/)) {
    if (piece === '<mark>' || piece === '</mark>') {
      mark = piece === '<mark>';
      continue;
    }
    const text = piece.replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    if (!text) {
      continue;
    }
    const last = parts.at(-1);
    if (last?.mark === mark) {
      last.text += text;
    } else {
      parts.push({ text, mark });
    }
  }
  return parts;
}

/**
 * The palette's "In show notes" rows: the show-notes hits whose episode the
 * instant search did not already find (any of its matches, not only those
 * shown), in Pagefind's order, up to `cap`. A hit for an episode the
 * palette does not know is left out.
 */
export function mergeNotes(
  instantMatches: Array<PaletteEpisode>,
  hits: Array<NotesHit>,
  bySlug: Map<string, PaletteEpisode>,
  cap: number
): Array<NotesMatch> {
  const seen = new Set(instantMatches.map((episode) => episode.id));
  const rows: Array<NotesMatch> = [];
  for (const hit of hits) {
    const episode = bySlug.get(hit.slug);
    if (!episode || seen.has(episode.id)) {
      continue;
    }
    seen.add(episode.id);
    rows.push({ episode, excerpt: hit.excerpt });
    if (rows.length === cap) {
      break;
    }
  }
  return rows;
}
