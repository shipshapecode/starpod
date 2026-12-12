import { describe, expect, it } from 'vitest';

import {
  defineStarpodConfig,
  validateStarpodConfig,
  type StarpodConfig
} from 'starpod/src/utils/config';
import { castFile } from 'starpod/cast';
import starpod from 'starpod/src/index';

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

  it('rejects hosts missing an img with a helpful message', () => {
    expect(() =>
      validateStarpodConfig({
        ...validConfig,
        hosts: [{ name: 'X', bio: '', img: '' }]
      })
    ).toThrow(/src\/img\/people/);
  });

  it('takes the site options in the same object', () => {
    const config = defineStarpodConfig({
      ...validConfig,
      cast: castFile('./cast.json'),
      components: { Hosts: './src/components/MyHosts.astro' },
      customCss: ['./src/styles/theme.css'],
      head: [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex' } }]
    });
    expect(config).toMatchObject({
      cast: { name: 'cast file', options: { path: './cast.json' } },
      components: { Hosts: './src/components/MyHosts.astro' },
      customCss: ['./src/styles/theme.css'],
      head: [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex' } }]
    });
  });

  it('keeps the built-in component for an override left undefined', () => {
    const enabled = false;
    const config = validateStarpodConfig({
      ...validConfig,
      components: { Hosts: enabled ? './src/components/MyHosts.astro' : undefined }
    });
    expect(config.components).toEqual({ Hosts: undefined });
  });

  it('says what replaced database', () => {
    expect(() =>
      validateStarpodConfig({
        ...validConfig,
        // @ts-expect-error: removed in Starpod 3.0
        database: true
      })
    ).toThrow(/  - database: database was removed in Starpod 3\.0; .*cast: tursoCast\(\) from '@starpod\/turso'/);
  });

  it('refuses cast options that are not JSON', () => {
    expect(() =>
      validateStarpodConfig({
        ...validConfig,
        cast: { name: 'mine', entrypoint: './cast.ts', options: { when: new Date() } as never }
      })
    ).toThrow(/  - cast\.options: cast\.options must be JSON/);
  });

  it('names the path of a bad option', () => {
    let message = '';
    try {
      validateStarpodConfig({
        ...validConfig,
        // @ts-expect-error: a path, not a cast source
        cast: './cast.json',
        // @ts-expect-error: not a component Starpod has
        components: { Sidebar: './src/components/Sidebar.astro' },
        // @ts-expect-error: a path, not a list
        customCss: './src/styles/theme.css',
        head: [{ tag: 'meta', attrs: { name: 'description', content: 'Mine' } }]
      });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/  - cast: cast must be a cast source: castFile\('\.\/cast\.json'\)/);
    expect(message).toMatch(/  - components\.Sidebar: components can replace: Breadcrumbs/);
    expect(message).toMatch(/  - customCss: customCss must be an array of paths/);
    expect(message).toMatch(/  - head\.0: Starpod writes <meta name="description">/);
  });
});

describe('starpod()', () => {
  it('refuses a second argument, showing the one-object shape', () => {
    expect(() =>
      // @ts-expect-error: Starpod 2's options argument
      starpod(validConfig, { database: true, head: [] })
    ).toThrow(
      /takes one config object[\s\S]*starpod\(\{\n    \.\.\.starpodConfig,\n    database: …,\n    head: …,\n  \}\)/
    );
  });

  it('still asks for a config when given none', () => {
    expect(() => starpod()).toThrow(/Missing podcast config/);
  });

  it('validates options passed in the one object', () => {
    expect(() =>
      starpod({
        ...validConfig,
        head: [{ tag: 'link', attrs: { rel: 'canonical', href: 'https://x.test' } }]
      })
    ).toThrow(/head\.0: Starpod writes <link rel="canonical">/);
  });
});
