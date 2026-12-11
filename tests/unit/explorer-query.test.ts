import { describe, expect, it } from 'vitest';
import {
  compare,
  DEFAULT_STATE,
  isFiltered,
  isStateHash,
  matches,
  matchesWords,
  parseState,
  queryTerms,
  searchWords,
  termRanges,
  toHash,
  type ExplorerEntry
} from 'starpod/src/components/explorer/query';

const entry = (overrides: Partial<ExplorerEntry> = {}): ExplorerEntry => ({
  index: 0,
  duration: 3600,
  people: ['robbiethewagner', 'argyleink'],
  position: 0,
  text: 'css container queries with chris coyier',
  video: true,
  year: '2024',
  ...overrides
});

describe('explorer query', () => {
  it('reads every documented parameter', () => {
    expect(
      parseState(
        '#q=%20css%20&kind=audio&guest=chriscoyier&year=2023&progress=1&sort=longest&view=list'
      )
    ).toEqual({
      q: 'css',
      kind: 'audio',
      guest: 'chriscoyier',
      year: '2023',
      progress: true,
      sort: 'longest',
      view: 'list'
    });
  });

  it('falls back to defaults for missing or unknown values', () => {
    expect(parseState('#kind=vinyl&sort=random&view=table&year=next')).toEqual(
      DEFAULT_STATE
    );
  });

  it('leaves defaults out of the URL', () => {
    expect(toHash(DEFAULT_STATE)).toBe('');
    expect(toHash({ ...DEFAULT_STATE, kind: 'video', view: 'list' })).toBe(
      '#kind=video&view=list'
    );
  });

  it("tells its own hashes from the page's anchors", () => {
    expect(isStateHash('')).toBe(true);
    expect(isStateHash('#all')).toBe(true);
    expect(isStateHash('#guest=argyleink&sort=oldest')).toBe(true);
    expect(isStateHash('#main')).toBe(false);
    expect(isStateHash('#guest=argyleink&utm=x')).toBe(false);
  });

  it('round-trips through the URL', () => {
    const state = parseState('#q=ai&guest=argyleink&sort=oldest');
    expect(parseState(toHash(state))).toEqual(state);
  });

  it('knows sort and view only rearrange', () => {
    expect(isFiltered({ ...DEFAULT_STATE, sort: 'oldest', view: 'list' })).toBe(
      false
    );
    expect(isFiltered({ ...DEFAULT_STATE, year: '2024' })).toBe(true);
  });

  it('matches every word of a search, in any order', () => {
    expect(matches(entry(), { ...DEFAULT_STATE, q: 'Coyier CSS' })).toBe(true);
    expect(matches(entry(), { ...DEFAULT_STATE, q: 'css grid' })).toBe(false);
  });

  it('matches text holding every word, in any order and any case', () => {
    const text = 'Svelte and React, with Chris Coyier';
    expect(matchesWords(text, 'react svelte')).toBe(true);
    expect(matchesWords(text, 'COYIER chris')).toBe(true);
    expect(matchesWords(text, '  svelte   react ')).toBe(true);
    expect(matchesWords(text, 'svelte vue')).toBe(false);
    expect(matchesWords(text, '')).toBe(true);
  });

  it('matches only at word starts', () => {
    const text = 'Ember at EmberConf, remember the member in December';
    expect(matchesWords('Ember', 'ember')).toBe(true);
    expect(matchesWords('EmberConf', 'ember')).toBe(true);
    expect(matchesWords('EmberConf', 'conf')).toBe(true);
    expect(matchesWords('remember', 'ember')).toBe(false);
    expect(matchesWords('member', 'ember')).toBe(false);
    expect(matchesWords('December', 'ember')).toBe(false);
    expect(matchesWords(text, 'rem')).toBe(true);
    expect(matchesWords(text, 'mber')).toBe(false);
  });

  it('splits words with punctuation the way Pagefind does', () => {
    for (const query of ['next', 'js', 'next.js', 'Next.js', 'nextjs']) {
      expect(matchesWords('Built with Next.js today', query)).toBe(true);
    }
    expect(matchesWords('Writing C# at work', 'c#')).toBe(true);
    expect(matchesWords('Writing C# at work', 'c')).toBe(true);
    for (const query of ['vue', 'vue3']) {
      expect(matchesWords('Moving to vue3', query)).toBe(true);
    }
    for (const query of ['full', 'stack', 'full-stack', 'fullstack']) {
      expect(matchesWords('A full-stack developer', query)).toBe(true);
    }
    for (const query of ['dont', "don't", 'don’t']) {
      expect(matchesWords("Please don't panic", query)).toBe(true);
    }
    expect(matchesWords('XMLHttpRequest', 'http')).toBe(true);
    expect(matchesWords('XMLHttpRequest', 'request')).toBe(true);
    expect(matchesWords('XMLHttpRequest', 'ttp')).toBe(false);
  });

  it('finds numbers by their start', () => {
    const numbers = (query: string) =>
      [12, 112, 120, 125, 129, 130].filter((n) =>
        matchesWords(`Episode ${n}`, query)
      );
    expect(numbers('12')).toEqual([12, 120, 125, 129]);
    expect(matchesWords('#112: Deep dive', '112')).toBe(true);
  });

  it('matches every word, in any order and any case', () => {
    const text = 'Svelte and React, with Chris Coyier';
    expect(matchesWords(text, 'coy SVEL re')).toBe(true);
    expect(matchesWords(text, 'react angular')).toBe(false);
  });

  it('folds diacritics on both sides', () => {
    expect(matchesWords('Café culture', 'cafe')).toBe(true);
    expect(matchesWords('Cafe culture', 'café')).toBe(true);
    expect(matchesWords('Señor Developer', 'senor')).toBe(true);
  });

  it('lists the words Pagefind would index, unstemmed', () => {
    expect(searchWords("Next.js, EmberConf & vue3 don't")).toEqual(
      expect.arrayContaining([
        'nextjs',
        'next',
        'js',
        'emberconf',
        'ember',
        'conf',
        'vue3',
        'dont',
        'don'
      ])
    );
    // A word of letters and digits alone is not split ("vue" finds "vue3"
    // as its start); a one-character part is left out, as Pagefind does.
    expect(searchWords('vue3')).toEqual(['vue3']);
    expect(searchWords('Vue3.5')).toEqual(['vue35', 'vue']);
    expect(searchWords('C#')).toEqual(['c']);
    // Pagefind keeps `_` in a word, and splits at it for the parts.
    expect(searchWords('is_python_build')).toEqual([
      'is_python_build',
      'is',
      'python',
      'build'
    ]);
  });

  it('cleans a query the way Pagefind does', () => {
    expect(queryTerms('  Next.js   C# full-stack C++ Café ')).toEqual([
      'nextjs',
      'c',
      'fullstack',
      'c',
      'cafe'
    ]);
    expect(queryTerms(' ... ++ ')).toEqual([]);
    expect(matchesWords('C++ memory management', 'C++')).toBe(true);
  });

  it('finds where each typed term starts a word', () => {
    const text = 'Ember and EmberConf, remember Next.js';
    const found = (query: string) =>
      termRanges(text, query).map(([start, end]) => text.slice(start, end));
    expect(found('ember')).toEqual(['Ember', 'Ember']);
    expect(found('conf')).toEqual(['Conf']);
    expect(found('nextjs')).toEqual(['Next.js']);
    expect(found('js next')).toEqual(['Next', 'js']);
    expect(found('')).toEqual([]);
  });

  it('filters by kind, year, person and progress', () => {
    expect(matches(entry(), { ...DEFAULT_STATE, kind: 'audio' })).toBe(false);
    expect(
      matches(entry({ video: false }), { ...DEFAULT_STATE, kind: 'audio' })
    ).toBe(true);
    expect(matches(entry(), { ...DEFAULT_STATE, year: '2025' })).toBe(false);
    expect(matches(entry(), { ...DEFAULT_STATE, guest: 'argyleink' })).toBe(
      true
    );
    expect(matches(entry(), { ...DEFAULT_STATE, guest: 'chriscoyier' })).toBe(
      false
    );
    expect(
      matches(entry({ position: 12 }), { ...DEFAULT_STATE, progress: true })
    ).toBe(false);
    expect(
      matches(entry({ position: 600 }), { ...DEFAULT_STATE, progress: true })
    ).toBe(true);
  });

  it("counts an episode in progress by the engine's resume rule: past 30s", () => {
    const progress = { ...DEFAULT_STATE, progress: true };
    expect(matches(entry({ position: 30 }), progress)).toBe(false);
    expect(matches(entry({ position: 30.5 }), progress)).toBe(true);
  });

  it('sorts newest, oldest, longest and shortest', () => {
    const a = entry({ index: 0, duration: 1800 });
    const b = entry({ index: 1, duration: 5400 });
    const c = entry({ index: 2, duration: 3600 });
    const order = (sort: Parameters<typeof compare>[0]) =>
      [c, a, b].sort(compare(sort)).map((e) => e.index);
    expect(order('newest')).toEqual([0, 1, 2]);
    expect(order('oldest')).toEqual([2, 1, 0]);
    expect(order('longest')).toEqual([1, 2, 0]);
    expect(order('shortest')).toEqual([0, 2, 1]);
  });
});
