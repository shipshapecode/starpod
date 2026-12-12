import { describe, expect, it } from 'vitest';

import {
  defineStarpodConfig,
  validateStarpodConfig,
  type StarpodConfig
} from 'starpod/src/utils/config';

const validConfig: StarpodConfig = {
  blurb: 'A test show.',
  description: 'A show for testing Starpod.',
  hosts: [{ name: 'Test Host', bio: 'Bio.', img: 'test-host.jpg' }],
  platforms: {},
  rssFeed: 'https://example.com/feed.xml'
};

describe('defineStarpodConfig', () => {
  it('returns a valid config unchanged', () => {
    expect(defineStarpodConfig(validConfig)).toEqual(validConfig);
  });

  it('accepts optional links and platform urls', () => {
    const config = defineStarpodConfig({
      ...validConfig,
      platforms: { spotify: 'https://open.spotify.com/show/abc' },
      links: [{ label: 'Store', href: 'https://example.com/store' }]
    });
    expect(config.links).toHaveLength(1);
  });

  it('accepts a known nav link icon and rejects an unknown one', () => {
    expect(
      defineStarpodConfig({
        ...validConfig,
        links: [{ label: 'Sponsor', href: '/sponsor', icon: 'sponsor' }]
      }).links?.[0].icon
    ).toBe('sponsor');
    expect(() =>
      validateStarpodConfig({
        ...validConfig,
        // @ts-expect-error: not one of the built-in icons
        links: [{ label: 'Odd', href: '/odd', icon: 'rocket' }]
      })
    ).toThrow(/link icon must be one of/);
  });

  it('rejects a non-URL rssFeed and names the field', () => {
    expect(() =>
      validateStarpodConfig({ ...validConfig, rssFeed: 'not a url' })
    ).toThrow(/rssFeed must be a valid URL/);
  });

  it('rejects an empty hosts array', () => {
    expect(() =>
      validateStarpodConfig({ ...validConfig, hosts: [] })
    ).toThrow(/at least one host/);
  });

  it('rejects a missing blurb with the field path', () => {
    const { blurb: _blurb, ...withoutBlurb } = validConfig;
    expect(() =>
      validateStarpodConfig(withoutBlurb as StarpodConfig)
    ).toThrow(/blurb/);
  });

  it('reports every problem at once', () => {
    const broken = {
      ...validConfig,
      rssFeed: 'nope',
      hosts: []
    } as StarpodConfig;
    let message = '';
    try {
      validateStarpodConfig(broken);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/rssFeed/);
    expect(message).toMatch(/at least one host/);
  });

  describe('a host img', () => {
    const withImg = (img?: string) => ({
      ...validConfig,
      hosts: [{ name: 'X', bio: '', ...(img === undefined ? {} : { img }) }]
    });

    it('is optional: the default avatar covers a missing photo', () => {
      expect(() => validateStarpodConfig(withImg())).not.toThrow();
    });

    it.each([
      'x.jpg',
      'x.jpeg',
      'x.png',
      'x.webp',
      'robbie.the.wagner.jpg',
      'https://example.public.blob.vercel-storage.com/hosts/x.png',
      'http://example.com/photo?id=7'
    ])('accepts %s', (img) => {
      expect(() => validateStarpodConfig(withImg(img))).not.toThrow();
    });

    it.each([
      ['an empty string', ''],
      ['a path with folders', 'people/x.jpg'],
      ['a relative path', './x.jpg'],
      ['a site path', '/src/img/people/x.jpg'],
      ['a Windows path', 'people\\x.jpg'],
      ['an unsupported extension', 'x.gif'],
      ['an uppercase extension the folder glob would miss', 'x.JPG'],
      ['no extension', 'x'],
      ['a hidden file', '.jpg'],
      ['another scheme', 'ftp://example.com/x.jpg'],
      ['a broken URL', 'https://']
    ])('rejects %s with a helpful message', (_, img) => {
      expect(() => validateStarpodConfig(withImg(img))).toThrow(
        /hosts\.0\.img: host img must be an http\(s\) URL or the filename of a \.jpeg, \.jpg, \.png or \.webp file in your site's src\/img\/people\//
      );
    });
  });
});
