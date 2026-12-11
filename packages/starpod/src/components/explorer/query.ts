/**
 * The explorer's state, and the URL hash it lives in. Pure functions, shared
 * by the browser controller and the tests.
 *
 * The hash is a contract other pages link into:
 * `/#q=<text>&kind=video|audio&guest=<person id>&year=<yyyy>&sort=newest|oldest|longest|shortest&view=grid|list`,
 * plus `progress=1` for episodes the visitor has started. Defaults are left
 * out of the URL. It is the hash, not the query, because Astro's router
 * treats a change of hash alone as a move within the page (no fetch, no
 * swap, and Back and Forward step through it), and any change of query as
 * another page.
 */

import { RESUME_MIN_SECONDS } from '../media/position';

export const SORTS = ['newest', 'oldest', 'longest', 'shortest'] as const;
export type Sort = (typeof SORTS)[number];

export interface ExplorerState {
  q: string;
  kind: '' | 'video' | 'audio';
  guest: string;
  year: string;
  progress: boolean;
  sort: Sort;
  view: 'grid' | 'list';
}

export const DEFAULT_STATE: ExplorerState = {
  q: '',
  kind: '',
  guest: '',
  year: '',
  progress: false,
  sort: 'newest',
  view: 'grid'
};

const KEYS = new Set([
  'q',
  'kind',
  'guest',
  'year',
  'progress',
  'sort',
  'view'
]);

/**
 * The whole archive, once filters have been cleared on the page. The router
 * takes a URL with no hash for another page, so clearing leaves this one.
 */
export const ALL = '#all';

/**
 * Is this hash the explorer's, rather than an in-page link (`#main`) that
 * leaves the state where it is?
 */
export function isStateHash(hash: string): boolean {
  if (hash === '' || hash === ALL) {
    return true;
  }
  const keys = [...new URLSearchParams(hash.slice(1)).keys()];
  return keys.length > 0 && keys.every((key) => KEYS.has(key));
}

export function parseState(hash: string): ExplorerState {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const kind = params.get('kind');
  const sort = params.get('sort') as Sort | null;
  const year = params.get('year') ?? '';
  return {
    q: params.get('q')?.trim() ?? '',
    kind: kind === 'video' || kind === 'audio' ? kind : '',
    guest: params.get('guest') ?? '',
    year: /^\d{4}$/.test(year) ? year : '',
    progress: params.get('progress') === '1',
    sort: sort && SORTS.includes(sort) ? sort : 'newest',
    view: params.get('view') === 'list' ? 'list' : 'grid'
  };
}

/** The hash for a state, `''` when everything is at its default. */
export function toHash(state: ExplorerState): string {
  const params = new URLSearchParams();
  if (state.q) {
    params.set('q', state.q);
  }
  if (state.kind) {
    params.set('kind', state.kind);
  }
  if (state.guest) {
    params.set('guest', state.guest);
  }
  if (state.year) {
    params.set('year', state.year);
  }
  if (state.progress) {
    params.set('progress', '1');
  }
  if (state.sort !== 'newest') {
    params.set('sort', state.sort);
  }
  if (state.view !== 'grid') {
    params.set('view', state.view);
  }
  const hash = params.toString();
  return hash ? `#${hash}` : '';
}

/** Is anything narrowing the archive? (Sort and view only rearrange it.) */
export function isFiltered(state: ExplorerState): boolean {
  return Boolean(
    state.q || state.kind || state.guest || state.year || state.progress
  );
}

/** What the explorer knows about one episode card. */
export interface ExplorerEntry {
  /** Feed order: 0 is the newest. */
  index: number;
  duration: number;
  people: Array<string>;
  /** Seconds the visitor has listened, from the media engine's resume store. */
  position: number;
  /** Title, description and people, for search, with their case kept:
   * `matchesWords` splits "EmberConf" at its capital. */
  text: string;
  video: boolean;
  year: string;
}

export function matches(entry: ExplorerEntry, state: ExplorerState): boolean {
  if (state.kind && entry.video !== (state.kind === 'video')) {
    return false;
  }
  if (state.year && entry.year !== state.year) {
    return false;
  }
  if (state.guest && !entry.people.includes(state.guest)) {
    return false;
  }
  if (state.progress && !inProgress(entry)) {
    return false;
  }
  return matchesWords(entry.text, state.q);
}

/**
 * Does the text hold every word of the query, in any order and any case?
 * Each word must start a word of the text: "ember" finds "Ember" and
 * "EmberConf", not "remember". The text is split into words the way
 * Pagefind indexes show notes (see `searchWords`), and the query is
 * cleaned the way Pagefind cleans a search (see `queryTerms`), so the
 * palette's instant results and its show-notes results agree. A number is
 * a word like any other, so "12" finds 12 and 120 to 129, but not 112.
 * Unlike Pagefind, nothing is stemmed ("episodes" does not find "episode"),
 * and a word nothing starts with finds nothing, where Pagefind falls back
 * to the longest indexed word the term starts with.
 * The explorer and the search palette both search this way.
 */
export function matchesWords(text: string, query: string): boolean {
  const terms = queryTerms(query);
  if (!terms.length) {
    return true;
  }
  const words = searchWords(text);
  return terms.every((term) => words.some((word) => word.startsWith(term)));
}

const WHITESPACE = /\s+/u;
// What a word keeps: letters, digits and, as Pagefind's default
// include_characters, the connector punctuation `_` and its kin.
const ALPHANUMERIC = /[\p{Alphabetic}\p{N}]/u;
const WORD_CHARACTER = /[\p{Alphabetic}\p{N}\p{Pc}]/u;
const NOT_ALPHANUMERIC = /[^\p{Alphabetic}\p{N}]/u;
const NOT_WORD_CHARACTERS = /[^\p{Alphabetic}\p{N}\p{Pc}]/gu;
const ASCII_PUNCTUATION = /[!-/:-@[-`{-~]/;
const ASCII_PUNCTUATIONS = /[!-/:-@[-`{-~]/g;
const QUERY_PUNCTUATION = /[\p{Pd}\p{Pe}\p{Pf}\p{Pi}\p{Po}\p{Ps}]/gu;
const COMBINING_MARK = /(?![\u3099\u309A])\p{M}/gu;

/** "Café" → "Cafe", as Pagefind folds both what it indexes and what is
 * searched. */
function foldDiacritics(text: string): string {
  return text.normalize('NFD').replace(COMBINING_MARK, '').normalize('NFC');
}

const isUpper = (c: string | undefined) =>
  c !== undefined && c !== c.toLowerCase() && c === c.toUpperCase();
const isLower = (c: string | undefined) =>
  c !== undefined && c !== c.toUpperCase() && c === c.toLowerCase();
const isDigit = (c: string | undefined) =>
  c !== undefined && c >= '0' && c <= '9';

/**
 * Does a new part start at `cur`, given the characters around it? The
 * default boundaries of the `convert_case` crate Pagefind splits compound
 * words with: lower → Upper ("emberConf"), an acronym ending ("XMLHttp"),
 * and letter ↔ digit ("vue3", "3d").
 */
function caseBoundary(
  prev: string | undefined,
  cur: string,
  next: string | undefined
): boolean {
  const letter = (c: string | undefined) => isUpper(c) || isLower(c);
  return (
    (isLower(prev) && isUpper(cur)) ||
    (isUpper(prev) && isUpper(cur) && isLower(next)) ||
    (letter(prev) && isDigit(cur)) ||
    (isDigit(prev) && letter(cur))
  );
}

/** One whitespace-separated word's compound parts, as Pagefind's
 * `get_discrete_words` finds them: ASCII punctuation becomes a space, then
 * the case and digit boundaries split what is left. */
function compoundParts(raw: string): string[] {
  const parts: string[] = [];
  for (const chunk of raw.replace(ASCII_PUNCTUATIONS, ' ').split(' ')) {
    const chars = [...chunk];
    let part = '';
    chars.forEach((c, i) => {
      if (part && caseBoundary(chars[i - 1], c, chars[i + 1])) {
        parts.push(part);
        part = '';
      }
      part += c;
    });
    if (part) {
      parts.push(part);
    }
  }
  return parts;
}

/** Pagefind indexes a compound part of two or more bytes of UTF-8. */
const longEnough = (part: string) =>
  part.length > 1 || part.charCodeAt(0) > 0x7f;

const wordsCache = new Map<string, string[]>();

/**
 * The words Pagefind 1.6 would index for a text, before stemming: each
 * whitespace-separated word with everything but letters, digits and `_`
 * dropped ("Next.js" → "nextjs", "don't" → "dont"), and, for a word with
 * punctuation or a capital after its first letter, its parts of two or
 * more characters too ("Next.js" → "next", "js"; "EmberConf" → "ember",
 * "conf"; "vue3" → "vue"). All lowercased, diacritics folded. Remembered
 * per text, so the palette does not split every episode on every keystroke.
 */
export function searchWords(text: string): string[] {
  const cached = wordsCache.get(text);
  if (cached) {
    return cached;
  }
  const words = new Set<string>();
  for (const raw of text.split(WHITESPACE)) {
    const whole = foldDiacritics(
      raw.replace(NOT_WORD_CHARACTERS, '').toLowerCase()
    );
    if (whole) {
      words.add(whole);
    }
    const compound =
      NOT_ALPHANUMERIC.test(raw) || [...raw].slice(1).some(isUpper);
    if (!whole || !compound) {
      continue;
    }
    for (const part of compoundParts(raw)) {
      if (longEnough(part)) {
        words.add(foldDiacritics(part.toLowerCase()));
      }
    }
  }
  const result = [...words];
  if (wordsCache.size > 5000) {
    wordsCache.clear();
  }
  wordsCache.set(text, result);
  return result;
}

/**
 * A query's terms, cleaned as Pagefind cleans a search: punctuation is
 * dropped rather than turned into a space ("next.js" → "nextjs", "c#" →
 * "c", "full-stack" → "fullstack"), and each term is lowercased with its
 * diacritics folded. Pagefind keeps symbols such as "+" and, finding no
 * indexed word that starts "c++", falls back to "c"; no indexed word holds
 * a symbol, so the symbols are dropped here too ("c++" → "c").
 */
export function queryTerms(query: string): string[] {
  return query
    .replace(QUERY_PUNCTUATION, '')
    .toLowerCase()
    .split(WHITESPACE)
    .map((term) => foldDiacritics(term).replace(NOT_WORD_CHARACTERS, ''))
    .filter(Boolean);
}

/**
 * Where each typed term was found in a text, as `[start, end)` ranges: the
 * stretch from a word start (as `searchWords` splits words) over as many
 * characters as spell the term, skipping the punctuation Pagefind drops.
 * For showing the visitor what matched.
 */
export function termRanges(
  text: string,
  query: string
): Array<[number, number]> {
  const terms = queryTerms(query);
  if (!terms.length) {
    return [];
  }
  const ranges: Array<[number, number]> = [];
  for (const start of wordStarts(text)) {
    for (const term of terms) {
      const end = spell(text, start, term);
      if (end > start) {
        ranges.push([start, end]);
      }
    }
  }
  return ranges;
}

/** The offsets in `text` where a word or a compound part starts. */
function wordStarts(text: string): number[] {
  const starts: number[] = [];
  let tokenHasLetters = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (WHITESPACE.test(c)) {
      tokenHasLetters = false;
      continue;
    }
    if (!ALPHANUMERIC.test(c)) {
      continue;
    }
    const prev = text[i - 1];
    if (
      !tokenHasLetters ||
      (prev !== undefined && ASCII_PUNCTUATION.test(prev)) ||
      caseBoundary(prev, c, text[i + 1])
    ) {
      starts.push(i);
    }
    tokenHasLetters = true;
  }
  return starts;
}

/** The end of the stretch from `start` that spells `term`, or -1. */
function spell(text: string, start: number, term: string): number {
  let spelled = '';
  for (let i = start; i < text.length; i++) {
    const c = text[i]!;
    if (WHITESPACE.test(c)) {
      return -1;
    }
    if (!WORD_CHARACTER.test(c)) {
      continue;
    }
    spelled += foldDiacritics(c.toLowerCase());
    if (spelled.length >= term.length) {
      return spelled.startsWith(term) ? i + 1 : -1;
    }
    if (!term.startsWith(spelled)) {
      return -1;
    }
  }
  return -1;
}

/** Started, by the engine's own rule: Play would pick up where it was left. */
export function inProgress(entry: ExplorerEntry): boolean {
  return entry.position > RESUME_MIN_SECONDS;
}

export function compare(sort: Sort) {
  return (a: ExplorerEntry, b: ExplorerEntry): number => {
    switch (sort) {
      case 'oldest':
        return b.index - a.index;
      case 'longest':
        return b.duration - a.duration || a.index - b.index;
      case 'shortest':
        return a.duration - b.duration || a.index - b.index;
      default:
        return a.index - b.index;
    }
  };
}
