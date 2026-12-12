import { describe, expect, it } from 'vitest';

import { validateStarpodConfig, type StarpodConfig } from 'starpod/src/utils/config';

const show: StarpodConfig = {
  blurb: 'A test show.',
  description: 'A show for testing Starpod.',
  hosts: [{ name: 'Test Host', bio: 'Bio.', img: 'test-host.jpg' }],
  platforms: {},
  rssFeed: 'https://example.com/feed.xml'
};

/** The `head` option, checked as part of the whole config. */
function validateHead(head: unknown) {
  return validateStarpodConfig({ ...show, head } as StarpodConfig).head ?? [];
}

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

  it("refuses tags that would repeat Starpod's own, naming each", () => {
    expect(() =>
      validateHead([
        { tag: 'meta', attrs: { name: 'Description', content: 'Mine' } },
        { tag: 'meta', attrs: { property: 'og:image', content: 'https://x.test/a.png' } },
        { tag: 'meta', attrs: { name: 'twitter:card', content: 'summary' } },
        { tag: 'link', attrs: { rel: 'canonical', href: 'https://x.test' } },
        { tag: 'meta', attrs: { charset: 'utf-8' } }
      ])
    ).toThrow(
      [
        'head.0: Starpod writes <meta name="description">',
        'head.1: Starpod writes <meta property="og:image">',
        'head.2: Starpod writes <meta name="twitter:card">',
        'head.3: Starpod writes <link rel="canonical">',
        'head.4: Starpod writes <meta charset>'
      ]
        .map((line) => `  - ${line} itself, from your show's details`)
        .join('\n')
    );
  });

  it('takes other meta and link tags', () => {
    const head = [
      { tag: 'meta', attrs: { name: 'robots', content: 'noindex' } },
      { tag: 'link', attrs: { rel: 'preconnect', href: 'https://x.test' } }
    ];

    expect(validateHead(head)).toEqual(head);
  });

  it('matches attribute names and values whatever their case, and each rel', () => {
    expect(() =>
      validateHead([
        { tag: 'meta', attrs: { NAME: 'description', content: 'Mine' } },
        { tag: 'link', attrs: { rel: ' canonical ', href: 'https://x.test' } },
        { tag: 'link', attrs: { REL: 'alternate Canonical', href: 'https://x.test' } }
      ])
    ).toThrow(
      [
        'head.0: Starpod writes <meta name="description">',
        'head.1: Starpod writes <link rel="canonical">',
        'head.2: Starpod writes <link rel="canonical">'
      ]
        .map((line) => `  - ${line} itself, from your show's details`)
        .join('\n')
    );
  });

  it('reports a malformed entry and a repeated tag together', () => {
    expect(() =>
      validateHead([
        { tag: 'title' },
        { tag: 'meta', attrs: { name: 'description', content: 'Mine' } }
      ])
    ).toThrow(/head\.0\.tag: a head tag is one of[^\n]*\n  - head\.1: Starpod writes <meta name="description">/);
  });

  it('says so when head is not a list', () => {
    expect(() => validateHead({ tag: 'meta' })).toThrow(/head: must be an array of tags/);
  });

  it('refuses an attribute set twice in different cases', () => {
    expect(() =>
      validateHead([
        { tag: 'meta', attrs: { name: 'description', NAME: 'robots', content: 'Mine' } }
      ])
    ).toThrow('  - head.0: sets name more than once, in different cases');
  });

  it('checks only the attributes that reach the page', () => {
    const head = [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex', charset: undefined } }];

    expect(validateHead(head)).toEqual(head);
  });

  it('counts a false attribute, which Astro writes as "false"', () => {
    expect(() =>
      validateHead([{ tag: 'meta', attrs: { name: 'robots', content: 'noindex', charset: false } }])
    ).toThrow('  - head.0: Starpod writes <meta charset> itself');
  });
});
