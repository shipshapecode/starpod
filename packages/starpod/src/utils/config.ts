import {
  array,
  custom,
  instance,
  minLength,
  nonEmpty,
  object,
  optional,
  picklist,
  pipe,
  record,
  safeParse,
  string,
  union,
  url,
  type GenericSchema
} from 'valibot';

import type { CastSource, JsonValue } from '../cast';
import { HeadSchema, type HeadEntry } from '../head';

export type Host = {
  /**
   * The name of the host
   */
  name: string;
  /**
   * A bio about the host to display
   */
  bio: string;
  /**
   * A url to an image to use for the host
   */
  img: string;
  /**
   * A url to the host's GitHub
   */
  github?: string;
  /**
   * A url to the host's Twitter
   */
  twitter?: string;
  /**
   * A url to the host's website
   */
  website?: string;
};

/** Icons a nav link can show beside its label. */
export const NAV_LINK_ICONS = ['external', 'heart', 'link', 'sponsor', 'store'] as const;
export type NavLinkIcon = (typeof NAV_LINK_ICONS)[number];

export type NavLink = {
  /**
   * Link text, e.g. "Store".
   */
  label: string;
  /**
   * Destination: an external URL or a local path like "/sponsor" for a
   * custom page you added to your site's src/pages/.
   */
  href: string;
  /**
   * The icon beside the label. Defaults to `external` (an outward arrow) for
   * URLs and `link` for local pages.
   */
  icon?: NavLinkIcon;
};

/** Built-in components a site may replace through `components`. */
export const OVERRIDABLE_COMPONENTS = [
  'Breadcrumbs',
  'EpisodeList',
  'Hosts',
  'InfoCard',
  'LargePlatforms',
  'NotFoundContent',
  'Platforms',
  'ShowArtwork'
] as const;
export type OverridableComponent = (typeof OVERRIDABLE_COMPONENTS)[number];

/**
 * Everything the `starpod()` integration takes, in one object: the show
 * (blurb through links), where its guests and sponsors come from (cast),
 * and the site (components, customCss, head).
 */
export type StarpodConfig = {
  /**
   * A very short tagline for your show. Generally, no more than one sentence. Less is more here.
   */
  blurb: string;
  /**
   * A somewhat longer description of what your show is about. This should still ideally be fairly short, and should usually be 2-4 sentences.
   */
  description: string;
  /**
   * A list of your show's hosts and their info.
   */
  hosts: Array<Host>;
  /**
   * Links to the platforms your show is available on.
   */
  platforms: {
    apple?: string;
    appleIdNumber?: string;
    overcast?: string;
    pocketCasts?: string;
    spotify?: string;
    youtube?: string;
  };
  /**
   * The url to the RSS feed where your podcast is hosted.
   */
  rssFeed: string;
  /**
   * Extra navigation links shown after About and Contact — e.g. a merch
   * store, or custom pages your site adds (like a sponsor page).
   */
  links?: Array<NavLink>;
  /**
   * Where each episode's guests and sponsors come from: a cast source, e.g.
   * `castFile('./cast.json')` from `starpod/cast`, or `tursoCast()` from
   * `@starpod/turso`. Without one, episodes take their people from the
   * feed's `<podcast:person>` tags, else the hosts above, and have no
   * sponsors.
   */
  cast?: CastSource;
  /**
   * Replace built-in components with your own, e.g.
   * `{ Hosts: './src/components/MyHosts.astro' }`. Paths are resolved from
   * the project root.
   */
  components?: Partial<Record<OverridableComponent, string>>;
  /**
   * Extra stylesheets loaded after the built-in styles, e.g.
   * `['./src/styles/theme.css']`. Paths are resolved from the project root.
   */
  customCss?: Array<string>;
  /**
   * Extra tags for every page's `<head>`, after Starpod's own, e.g.
   * `[{ tag: 'meta', attrs: { name: 'robots', content: 'noindex' } }]`.
   * A tag is `link`, `meta`, `noscript`, `script` or `style`; Starpod writes
   * the title, description and social cards itself.
   */
  head?: Array<HeadEntry>;
};

/**
 * The show's own details: what `virtual:starpod/config` exports by default.
 * The integration serves the site options as named exports instead.
 */
export type StarpodShow = Omit<StarpodConfig, 'cast' | 'components' | 'customCss' | 'head'>;

const CAST_MESSAGE =
  "cast must be a cast source: castFile('./cast.json') from 'starpod/cast', or tursoCast() from '@starpod/turso'";

/** Options Starpod 3.0 removed, and what replaced them. */
const REMOVED: Record<string, string> = {
  database:
    "database was removed in Starpod 3.0; for the Turso database, set cast: tursoCast() from '@starpod/turso'"
};

const urlField = (name: string) =>
  pipe(string(`${name} must be a string`), url(`${name} must be a valid URL`));

const HostSchema: GenericSchema<Host> = object({
  name: pipe(string(), nonEmpty('every host needs a name')),
  bio: string('every host needs a bio (an empty string is fine)'),
  img: pipe(
    string(),
    nonEmpty(
      "every host needs an img — a filename inside your site's src/img/people/"
    )
  ),
  github: optional(urlField('host github')),
  twitter: optional(urlField('host twitter')),
  website: optional(urlField('host website'))
});

const NavLinkSchema: GenericSchema<NavLink> = object({
  label: pipe(string(), nonEmpty('every link needs a label')),
  href: pipe(string(), nonEmpty('every link needs an href')),
  icon: optional(
    picklist(NAV_LINK_ICONS, `link icon must be one of: ${NAV_LINK_ICONS.join(', ')}`)
  )
});

const StarpodConfigSchema: GenericSchema<StarpodConfig> = object({
  blurb: pipe(
    string('blurb must be a string'),
    nonEmpty('blurb is required — a one-line tagline for your show')
  ),
  description: pipe(
    string('description must be a string'),
    nonEmpty('description is required — a few sentences about your show')
  ),
  hosts: pipe(
    array(HostSchema, 'hosts must be an array'),
    minLength(1, 'add at least one host')
  ),
  platforms: object(
    {
      apple: optional(urlField('platforms.apple')),
      appleIdNumber: optional(string()),
      overcast: optional(urlField('platforms.overcast')),
      pocketCasts: optional(urlField('platforms.pocketCasts')),
      spotify: optional(urlField('platforms.spotify')),
      youtube: optional(urlField('platforms.youtube'))
    },
    'platforms is required (an empty object is fine)'
  ),
  rssFeed: urlField('rssFeed'),
  links: optional(array(NavLinkSchema, 'links must be an array')),
  cast: optional(
    object(
      {
        name: string('cast.name must be a string'),
        entrypoint: union(
          [string(), instance(URL)],
          'cast.entrypoint must be a module specifier or a URL'
        ),
        options: optional(
          custom<JsonValue>(isJson, 'cast.options must be JSON (it is written into the build)')
        ),
        keys: optional(picklist(['slug'], "cast.keys is 'slug', or left out"))
      },
      CAST_MESSAGE
    )
  ),
  components: optional(
    record(
      picklist(
        OVERRIDABLE_COMPONENTS,
        `components can replace: ${OVERRIDABLE_COMPONENTS.join(', ')}`
      ),
      // A value may be undefined, so `{ Hosts: enabled ? './x.astro' : undefined }`
      // keeps the built-in component.
      optional(string('a component override must be the path to a component'))
    )
  ),
  customCss: optional(
    array(string('every customCss entry must be a path'), 'customCss must be an array of paths')
  ),
  head: HeadSchema
});

/** Whether a value survives JSON.stringify unchanged. */
function isJson(value: unknown): boolean {
  if (value === null || ['string', 'boolean'].includes(typeof value)) {
    return true;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value);
  }
  if (Array.isArray(value)) {
    return value.every(isJson);
  }
  return (
    typeof value === 'object' &&
    Object.getPrototypeOf(value) === Object.prototype &&
    Object.values(value as object).every(isJson)
  );
}

/**
 * Validates a Starpod config, throwing a readable error listing every
 * problem. Runs both from `defineStarpodConfig` (so mistakes surface the
 * moment the config file loads) and inside the integration (so a config
 * that skipped the helper is still checked).
 */
export function validateStarpodConfig(config: StarpodConfig): StarpodConfig {
  const result = safeParse(StarpodConfigSchema, config);
  const removed = Object.keys(REMOVED).filter(
    (key) => config && typeof config === 'object' && key in config
  );
  if (!result.success || removed.length) {
    const problems = [
      ...removed.map((key) => `  - ${key}: ${REMOVED[key]}`),
      ...(result.issues ?? []).map((issue) => {
        const path = issue.path?.map((segment) => segment.key).join('.');
        return `  - ${path ? `${path}: ` : ''}${issue.message}`;
      })
    ].join('\n');
    throw new Error(
      `[starpod] Invalid Starpod config:\n${problems}\n\nSee https://github.com/Skill-Issue-Studios-LLC/starpod#configuration for the full reference.`
    );
  }
  return result.output;
}

export const defineStarpodConfig = (config: StarpodConfig) =>
  validateStarpodConfig(config);
