import type { APIRoute } from 'astro';
import { htmlToText } from 'html-to-text';
import { peopleBySlug } from '../../lib/people';
import { getAllEpisodes } from '../../lib/rss';

export const prerender = true;

/** One episode as the show-notes search indexes it. */
export interface SearchRecord {
  url: string;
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
    title: episode.title,
    content: [
      episode.title,
      ...(cast.get(episode.episodeSlug)?.map((person) => person.name) ?? []),
      htmlToText(episode.content, {
        wordwrap: false,
        selectors: [
          { selector: 'a', options: { ignoreHref: true } },
          { selector: 'img', format: 'skip' },
          // Keep headings' own case, so "EmberConf" still splits at its
          // capital and snippets read as written.
          ...['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((selector) => ({
            selector,
            options: { uppercase: false }
          }))
        ]
      })
    ].join('\n')
  }));

  return new Response(JSON.stringify(records), {
    headers: { 'Content-Type': 'application/json' }
  });
};
