import { describe, expect, it } from 'vitest';

import { validateHead } from 'starpod/src/head';

describe('the head option', () => {
  it('is empty when not given', () => {
    expect(validateHead(undefined)).toEqual([]);
  });

  it('takes tags with attributes and content', () => {
    const head = [
      { tag: 'meta', attrs: { name: 'robots', content: 'noindex' } },
      { tag: 'script', attrs: { defer: true }, content: 'window.ready = true;' }
    ];

    expect(validateHead(head)).toEqual(head);
  });

  it('refuses the tags Starpod writes itself, saying which', () => {
    expect(() => validateHead([{ tag: 'title', content: 'Mine' }])).toThrow(
      /head\.0\.tag: a head tag is one of: link, meta, noscript, script, style/
    );
  });

  it('refuses attributes that are not text or true/false', () => {
    expect(() => validateHead([{ tag: 'meta', attrs: { content: 3 } }])).toThrow(
      /head\.0\.attrs\.content/
    );
  });
});
