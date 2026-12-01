import { describe, expect, it, vi } from 'vitest';
import { clock, ease, oklch, publish, toneSource } from 'starpod/src/components/media/publish';

function fakeMedia(duration: number) {
  const media = document.createElement('video');
  Object.defineProperty(media, 'duration', { value: duration, configurable: true });
  let time = 0;
  let paused = false;
  Object.defineProperty(media, 'currentTime', { get: () => time, configurable: true });
  Object.defineProperty(media, 'paused', { get: () => paused, configurable: true });
  return {
    media,
    at(seconds: number) {
      time = seconds;
      media.dispatchEvent(new Event('timeupdate'));
    },
    pause() {
      paused = true;
      media.dispatchEvent(new Event('pause'));
    }
  };
}

function bind() {
  const writes: Record<string, string | number> = {};
  const stop = clock.start({
    target: document.createElement('div'),
    config: {} as never,
    write: (name, value) => (writes[name] = value)
  });
  return { writes, stop };
}

describe('the media clock', () => {
  it('binds before there is media, then follows it exactly, paused included', () => {
    const early = bind();
    expect(early.writes).toEqual({});

    const { media, at, pause } = fakeMedia(4000);
    publish(media);
    at(4);
    expect(early.writes.progress).toBe(0.001);
    expect(early.writes['current-time']).toBe(4);
    expect(early.writes.duration).toBe(4000);
    expect(early.writes.paused).toBe(0);
    pause();
    expect(early.writes.paused).toBe(1);

    const late = bind();
    expect(late.writes.progress).toBe(0.001);

    late.stop();
    at(1000);
    expect(late.writes.progress).toBe(0.001);
    expect(early.writes.progress).toBe(0.25);
  });
});

describe('the picture colour', () => {
  it('drifts halfway to each new sample in coarse steps, so noise writes nothing', () => {
    const first = ease(undefined, [200, 40, 100]);
    expect(first).toEqual([208, 48, 96]);
    expect(ease(first, [0, 40, 100])).toEqual([112, 48, 96]);
    expect(ease(first, [201, 41, 99])).toEqual(first);
  });
});

describe('the picture colour as oklch()', () => {
  it('matches the reference OKLab values for white, black and the primaries', () => {
    expect(oklch([255, 255, 255])).toBe('oklch(1 0 0)');
    expect(oklch([0, 0, 0])).toBe('oklch(0 0 0)');
    expect(oklch([255, 0, 0])).toBe('oklch(0.628 0.2577 29.23)');
    expect(oklch([0, 255, 0])).toBe('oklch(0.8664 0.2948 142.5)');
    expect(oklch([0, 0, 255])).toBe('oklch(0.452 0.3132 264.05)');
  });

  it('clamps a channel stepped past 255 the way CSS clamps rgb()', () => {
    expect(oklch([256, 256, 256])).toBe(oklch([255, 255, 255]));
  });
});

describe('the picture colour sampler', () => {
  it('runs only while the media plays', () => {
    const set = vi.spyOn(window, 'setInterval');
    const clear = vi.spyOn(window, 'clearInterval');
    const media = document.createElement('video');
    let paused = true;
    Object.defineProperty(media, 'paused', { get: () => paused });
    const stop = toneSource(media).start({
      target: document.createElement('i'),
      config: {} as never,
      write: () => {}
    });
    expect(set).not.toHaveBeenCalled();

    paused = false;
    media.dispatchEvent(new Event('play'));
    expect(set).toHaveBeenCalledTimes(1);
    const timer = set.mock.results[0].value;

    paused = true;
    media.dispatchEvent(new Event('pause'));
    expect(clear).toHaveBeenCalledWith(timer);

    stop?.();
    media.dispatchEvent(new Event('play'));
    expect(set).toHaveBeenCalledTimes(1);
    set.mockRestore();
    clear.mockRestore();
  });
});
