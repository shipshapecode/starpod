import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/preact';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';
import SearchDialog from 'starpod/src/components/SearchDialog';
import type { NotesHit } from 'starpod/src/components/notes-search';
import { isSearchOpen } from 'starpod/src/components/state';
import { navigate } from 'astro:transitions/client';

vi.mock('astro:transitions/client', () => ({ navigate: vi.fn() }));

// The show-notes search, answered by hand: each query waits until the test
// lands its hits, so the order answers arrive in is the test's to choose.
const notes = vi.hoisted(() => ({
  ready: true,
  asked: [] as Array<string>,
  excluded: new Map<string, Array<string>>(),
  answers: new Map<string, (hits: Array<NotesHit>) => void>()
}));

vi.mock('starpod/src/components/notes-search', async (importActual) => {
  const actual =
    await importActual<typeof import('starpod/src/components/notes-search')>();
  return {
    ...actual,
    loadNotesSearch: () =>
      Promise.resolve(
        notes.ready ? { search: () => Promise.resolve([]) } : null
      ),
    searchNotes: (query: string, exclude: Array<string>) => {
      notes.asked.push(query);
      notes.excluded.set(query, exclude);
      return new Promise<Array<NotesHit>>((resolve) =>
        notes.answers.set(query, resolve)
      );
    }
  };
});

const episodes = [
  {
    id: 'episode-1',
    title: 'Ember Octane',
    description: 'All about Ember',
    episodeNumber: '1',
    episodeSlug: 'ember-octane',
    episodeThumbnail: '/1.jpg',
    people: []
  },
  {
    id: 'episode-2',
    title: 'Ember Polaris',
    description: 'More Ember',
    episodeNumber: '2',
    episodeSlug: 'ember-polaris',
    episodeThumbnail: '/2.jpg',
    people: []
  },
  {
    id: 'episode-3',
    title: 'Svelte Runes',
    description: 'Signals everywhere',
    episodeNumber: '3',
    episodeSlug: 'svelte-runes',
    episodeThumbnail: '/3.jpg',
    people: []
  },
  {
    id: 'episode-4',
    title: 'React Compiler',
    description: 'Memo no more',
    episodeNumber: '4',
    episodeSlug: 'react-compiler',
    episodeThumbnail: '/4.jpg',
    people: []
  }
];

const snippet = (before: string, mark: string, after = '') => [
  { text: before, mark: false },
  { text: mark, mark: true },
  ...(after ? [{ text: after, mark: false }] : [])
];

/** Land the show notes' answer for a query. */
async function answer(query: string, hits: Array<NotesHit>) {
  await waitFor(() => expect(notes.answers.has(query)).toBe(true));
  await act(async () => {
    notes.answers.get(query)!(hits);
  });
}

const titles = () =>
  screen
    .getAllByRole('option')
    .map((option) => option.querySelector('.sp-title')?.textContent);

async function openAndType(query: string) {
  isSearchOpen.value = true;
  render(<SearchDialog />);
  // Episodes first, so the instant results can answer on the keystroke.
  await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(4));
  const input = screen.getByPlaceholderText('Search episodes...');
  fireEvent.input(input, { target: { value: query } });
  return input;
}

describe('SearchDialog with show notes', () => {
  beforeAll(() => {
    Element.prototype.scrollIntoView ??= () => {};
    HTMLDialogElement.prototype.showModal ??= function (
      this: HTMLDialogElement
    ) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.open = false;
    };
  });

  beforeEach(() => {
    notes.ready = true;
    notes.asked = [];
    notes.answers.clear();
    notes.excluded.clear();
    isSearchOpen.value = false;
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(episodes)
    });
  });

  afterEach(() => {
    isSearchOpen.value = false;
    vi.mocked(navigate).mockClear();
  });

  it('shows instant rows on the keystroke and appends show-notes rows below', async () => {
    await openAndType('ember');

    // The instant rows, before the show notes have answered.
    expect(titles()).toEqual(['Ember Octane', 'Ember Polaris']);
    const instant = screen.getAllByRole('option');
    expect(screen.queryByRole('group', { name: 'In show notes' })).toBeNull();

    await answer('ember', [
      // Already an instant row: not repeated.
      { slug: 'ember-polaris', excerpt: snippet('More ', 'Ember') },
      {
        slug: 'svelte-runes',
        excerpt: snippet('Unlike ', 'Ember', ', runes <3 signals')
      },
      // Not an episode the palette knows.
      { slug: 'gone', excerpt: snippet('', 'Ember') }
    ]);

    await waitFor(() =>
      expect(titles()).toEqual([
        'Ember Octane',
        'Ember Polaris',
        'Svelte Runes'
      ])
    );
    // The instant rows are the same elements, in the same places.
    expect(screen.getAllByRole('option').slice(0, 2)).toEqual(instant);
    const group = screen.getByRole('group', { name: 'In show notes' });
    const [row] = within(group).getAllByRole('option');
    expect(row).toHaveAttribute('href', '/svelte-runes');
    // The snippet stands in for the description, its match marked.
    const snippetLine = row!.querySelector('.sp-snippet')!;
    expect(snippetLine.textContent).toBe('Unlike Ember, runes <3 signals');
    expect(snippetLine.querySelector('mark')?.textContent).toBe('Ember');
    expect(row).not.toHaveTextContent('Signals everywhere');
    // Episodes are named once another group sits beside them.
    expect(screen.getByRole('group', { name: 'Episodes' })).toBeInTheDocument();
    expect(screen.getByText('3 results')).toBeInTheDocument();
  });

  it('asks the show notes to leave out every instant match', async () => {
    await openAndType('ember');
    await waitFor(() => expect(notes.asked).toContain('ember'));
    expect(notes.excluded.get('ember')).toEqual([
      'ember-octane',
      'ember-polaris'
    ]);
  });

  it('ignores a stale answer, and keeps the last one until the new one lands', async () => {
    const input = await openAndType('ember');
    await answer('ember', [
      { slug: 'svelte-runes', excerpt: snippet('', 'Ember') }
    ]);
    await waitFor(() => expect(titles()).toContain('Svelte Runes'));

    fireEvent.input(input, { target: { value: 'ember oct' } });
    await waitFor(() => expect(notes.asked).toContain('ember oct'));
    fireEvent.input(input, { target: { value: 'ember octane' } });
    // In flight: the last answer's rows stay put.
    expect(titles()).toEqual(['Ember Octane', 'Svelte Runes']);

    await answer('ember octane', [
      { slug: 'react-compiler', excerpt: snippet('', 'Ember') }
    ]);
    await waitFor(() =>
      expect(titles()).toEqual(['Ember Octane', 'React Compiler'])
    );
    // An answer for a query since changed is dropped.
    await answer('ember oct', [
      { slug: 'svelte-runes', excerpt: snippet('', 'Ember') }
    ]);
    expect(titles()).toEqual(['Ember Octane', 'React Compiler']);
  });

  it('searches the show notes once the query has been still for 150ms', async () => {
    const input = await openAndType('e');
    vi.useFakeTimers();
    try {
      for (const query of ['em', 'emb', 'ember']) {
        await act(async () => {
          vi.advanceTimersByTime(100);
        });
        fireEvent.input(input, { target: { value: query } });
      }
      // The instant rows answer on the keystroke all the same.
      expect(titles()).toEqual(['Ember Octane', 'Ember Polaris']);
      await act(async () => {
        vi.advanceTimersByTime(149);
      });
      expect(notes.asked).toEqual([]);
      await act(async () => {
        vi.advanceTimersByTime(1);
      });
      expect(notes.asked).toEqual(['ember']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reaches the show-notes rows with the arrow keys', async () => {
    const input = await openAndType('ember');
    await answer('ember', [
      { slug: 'react-compiler', excerpt: snippet('', 'Ember') }
    ]);
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(3));

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    const last = screen.getAllByRole('option')[2]!;
    await waitFor(() => expect(last).toHaveAttribute('aria-selected', 'true'));
    expect(input).toHaveAttribute('aria-activedescendant', last.id);

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(navigate).toHaveBeenCalledWith('/react-compiler');
  });

  it('says "Nothing found" only once the show notes have answered', async () => {
    await openAndType('zzz');
    expect(screen.getByText('Searching...')).toBeInTheDocument();
    await answer('zzz', []);
    expect(await screen.findByText('Nothing found')).toBeInTheDocument();
  });

  it('runs on the instant results alone when there is no show-notes index', async () => {
    notes.ready = false;
    const errors = vi.spyOn(console, 'error');
    const input = await openAndType('ember');
    expect(titles()).toEqual(['Ember Octane', 'Ember Polaris']);

    fireEvent.input(input, { target: { value: 'zzz' } });
    expect(await screen.findByText('Nothing found')).toBeInTheDocument();
    expect(notes.asked).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it('asks nothing of the show notes for an empty query', async () => {
    isSearchOpen.value = true;
    render(<SearchDialog />);
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(4));
    const input = screen.getByPlaceholderText('Search episodes...');
    fireEvent.input(input, { target: { value: '   ' } });
    expect(screen.getAllByRole('option')).toHaveLength(4);
    expect(notes.asked).toEqual([]);
  });
});
