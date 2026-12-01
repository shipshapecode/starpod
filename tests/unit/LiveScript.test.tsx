import { act, render } from '@testing-library/preact';
import { options } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const lines = [
  { s: 0, t: 'Line zero', n: 'Host' },
  { s: 10, t: 'Line one', n: 'Guest' },
  { s: 20, t: 'Line two', n: 'Host' },
  { s: 30, t: 'Line three', n: 'Guest' }
];

vi.mock('starpod/src/components/media/cue-cache', async (original) => ({
  ...(await original<typeof import('starpod/src/components/media/cue-cache')>()),
  loadCues: vi.fn(() => Promise.resolve(lines))
}));

import LiveScript from 'starpod/src/components/media/LiveScript';
import { currentEpisode, currentTime } from 'starpod/src/components/state';

const episode = (slug: string) => ({
  id: slug,
  slug,
  title: `Episode ${slug}`,
  audio: { src: `${slug}.mp3`, type: 'audio/mpeg' },
  episodeNumber: '1'
});

const liveLine = (container: Element) =>
  container.querySelector('.script-line[data-d="0"] .script-text')?.textContent;

async function mount(slug: string) {
  const view = render(<LiveScript episode={episode(slug)} />);
  await act(async () => {});
  return view;
}

/** Counts LiveScript renders through Preact's public diff hook. */
function countRenders() {
  const before = options.diffed;
  let count = 0;
  options.diffed = (vnode) => {
    if (vnode.type === LiveScript) {
      count++;
    }
    before?.(vnode);
  };
  return {
    get count() {
      return count;
    },
    stop: () => {
      options.diffed = before;
    }
  };
}

describe('LiveScript', () => {
  beforeEach(() => {
    currentEpisode.value = null;
    currentTime.value = 0;
  });
  afterEach(() => {
    currentEpisode.value = null;
  });

  it('follows the clock through the lines of the episode playing', async () => {
    currentEpisode.value = episode('a');
    const { container } = await mount('a');
    expect(container.querySelector('.script')).toHaveAttribute('data-state', 'live');
    expect(liveLine(container)).toBe('Line zero');

    act(() => {
      currentTime.value = 12;
    });
    expect(liveLine(container)).toBe('Line one');

    // A line about to start is already live a moment early.
    act(() => {
      currentTime.value = 29.8;
    });
    expect(liveLine(container)).toBe('Line three');
  });

  it('holds its opening preview while another episode plays', async () => {
    currentEpisode.value = episode('a');
    const { container } = await mount('b');
    const script = container.querySelector('.script')!;
    expect(script).toHaveAttribute('data-state', 'preview');

    act(() => {
      currentTime.value = 25;
    });
    expect(script).toHaveAttribute('data-state', 'preview');
    expect(liveLine(container)).toBe('Line zero');
  });

  it('renders only when the live line changes, and never for another episode’s clock', async () => {
    currentEpisode.value = episode('a');
    await mount('a');
    await mount('b');
    const renders = countRenders();
    try {
      for (let t = 0; t < 10; t += 0.25) {
        act(() => {
          currentTime.value = t;
        });
      }
      // Crossing 9.75s (10s with the lookahead) moves the live line once.
      expect(renders.count).toBe(1);
    } finally {
      renders.stop();
    }
  });
});
