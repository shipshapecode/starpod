import {
  array,
  check,
  minLength,
  nonEmpty,
  object,
  optional,
  picklist,
  pipe,
  safeParse,
  string,
  url,
  type GenericSchema
} from 'valibot';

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
   * The host's photo: an http(s) URL, or the filename of a .jpeg, .jpg,
   * .png or .webp file in your site's src/img/people/ (e.g. "your-name.jpg").
   * Leave it out to show the default avatar.
   */
  img?: string;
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
};

const urlField = (name: string) =>
  pipe(string(`${name} must be a string`), url(`${name} must be a valid URL`));

/** The extensions a photo in src/img/people can have. */
const PEOPLE_PHOTO_EXTENSIONS = ['jpeg', 'jpg', 'png', 'webp'] as const;

/**
 * A host's `img`: an http(s) URL, or a bare filename with one of
 * PEOPLE_PHOTO_EXTENSIONS, as src/img/people holds it.
 */
function isHostPhoto(img: string): boolean {
  if (/^https?:\/\//i.test(img)) {
    return URL.canParse(img);
  }
  const extension = /^[^/\\]+\.([a-z]+)$/.exec(img)?.[1];
  return (
    !img.startsWith('.') &&
    (PEOPLE_PHOTO_EXTENSIONS as ReadonlyArray<string>).includes(extension ?? '')
  );
}

const HostSchema: GenericSchema<Host> = object({
  name: pipe(string(), nonEmpty('every host needs a name')),
  bio: string('every host needs a bio (an empty string is fine)'),
  img: optional(
    pipe(
      string('host img must be a string'),
      check(
        isHostPhoto,
        "host img must be an http(s) URL or the filename of a .jpeg, .jpg, .png or .webp file in your site's src/img/people/ (e.g. \"your-name.jpg\", no folders); leave img out to show the default avatar"
      )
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
  links: optional(array(NavLinkSchema, 'links must be an array'))
});

/**
 * Validates a Starpod config, throwing a readable error listing every
 * problem. Runs both from `defineStarpodConfig` (so mistakes surface the
 * moment the config file loads) and inside the integration (so a config
 * that skipped the helper is still checked).
 */
export function validateStarpodConfig(config: StarpodConfig): StarpodConfig {
  const result = safeParse(StarpodConfigSchema, config);
  if (!result.success) {
    const problems = result.issues
      .map((issue) => {
        const path = issue.path?.map((segment) => segment.key).join('.');
        return `  - ${path ? `${path}: ` : ''}${issue.message}`;
      })
      .join('\n');
    throw new Error(
      `[starpod] Invalid Starpod config:\n${problems}\n\nSee https://github.com/Skill-Issue-Studios-LLC/starpod#configuration for the full reference.`
    );
  }
  return result.output;
}

export const defineStarpodConfig = (config: StarpodConfig) =>
  validateStarpodConfig(config);
