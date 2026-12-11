import type { APIRoute } from 'astro';
import { htmlToText } from 'html-to-text';
import { peopleBySlug } from '../../lib/people';
import { getAllEpisodes } from '../../lib/rss';

export const prerender = true;

/** One episode as the show-notes search indexes it. */
export interface SearchRecord {
  url: string;
  /** The episode's slug, its `slug` filter in the index. */
  slug: string;
  title: string;
  content: string;
}

/**
 * The records the build's Pagefind index is made from: each episode's
 * title, people and full show notes as plain text, and nothing else (no
 * transcript, player or navigation). Only built by `astro build`; the
 * integration indexes this file in astro:build:done and then deletes it.
 */
export const GET: APIRoute = async () => {
  const cast = await peopleBySlug();
  const records: SearchRecord[] = (await getAllEpisodes()).map((episode) => ({
    url: `/${episode.episodeSlug}`,
    slug: episode.episodeSlug,
    title: episode.title,
    // The notes first, so a snippet from their opening lines does not run
    // on from the end of the people's names.
    content: [
      htmlToText(episode.content, {
        wordwrap: false,
        selectors: [
          { selector: 'a', options: { ignoreHref: true } },
          { selector: 'img', format: 'skip' },
          // No bullet: a snippet reads as prose. (An empty prefix means the
          // default, " * ".)
          { selector: 'ul', options: { itemPrefix: ' ' } },
          // Keep headings' own case, so "EmberConf" still splits at its
          // capital and snippets read as written.
          ...['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((selector) => ({
            selector,
            options: { uppercase: false }
          }))
        ]
        // Links written out as their address ("Kubernetes: https://…") are
        // noise in a snippet and index "www" and "com".
      }).replace(/(?:https?:\/\/|www\.)\S+/g, ''),
      episode.title,
      ...(cast.get(episode.episodeSlug)?.map((person) => person.name) ?? [])
    ].join('\n')
  }));

  return new Response(JSON.stringify(records), {
    headers: { 'Content-Type': 'application/json' }
  });
};
