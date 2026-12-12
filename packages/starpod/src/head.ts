/**
 * Extra tags for every page's `<head>`, as Starlight's `head` option takes
 * them: a tag name, its attributes, and its content. Starpod writes the
 * page's title, description, canonical link and social cards itself, so
 * these are added after them, never in their place.
 */
import {
  array,
  boolean,
  check,
  type InferOutput,
  object,
  optional,
  picklist,
  pipe,
  record,
  string,
  undefined_,
  union
} from 'valibot';

export const HEAD_TAGS = ['link', 'meta', 'noscript', 'script', 'style'] as const;

const HeadEntrySchema = object({
  tag: picklist(HEAD_TAGS, `a head tag is one of: ${HEAD_TAGS.join(', ')}`),
  attrs: optional(record(string(), union([string(), boolean(), undefined_()]))),
  content: optional(string())
});

export type HeadEntry = InferOutput<typeof HeadEntrySchema>;

// The tags Starpod writes on every page (layouts/Layout.astro). A second
// one from `head` would give the page two values that disagree.
const OWN_META_NAMES = new Set([
  'apple-itunes-app',
  'description',
  'generator',
  'theme-color',
  'viewport'
]);
const OWN_LINK_RELS = new Set(['apple-touch-icon', 'canonical', 'icon', 'manifest', 'sitemap']);

/**
 * What's wrong with an otherwise valid entry, if anything: an attribute set
 * twice in different cases (the browser keeps the first), or a tag Starpod
 * writes itself.
 */
function conflict({ tag, attrs = {} }: HeadEntry): string | undefined {
  // Only the attributes that reach the page. Astro always leaves out an
  // undefined one; `false` it leaves out only on boolean attributes such as
  // `defer`, and writes as "false" on others, so those count.
  const written = Object.entries(attrs).filter(([, value]) => value !== undefined);
  const names = written.map(([name]) => name.toLowerCase());
  const twice = names.find((name, index) => names.indexOf(name) !== index);
  if (twice) {
    return `sets ${twice} more than once, in different cases`;
  }
  // HTML attribute names, and the values compared here, ignore case.
  const attributes = new Map(
    written.map(([name, value]) => [
      name.toLowerCase(),
      typeof value === 'string' ? value.trim().toLowerCase() : value
    ])
  );
  const value = (name: string) => {
    const found = attributes.get(name);
    return typeof found === 'string' ? found : '';
  };
  const own = (markup: string) => `Starpod writes ${markup} itself, from your show's details`;
  if (tag === 'meta') {
    const name = value('name');
    const property = value('property');
    if (attributes.has('charset')) {
      return own('<meta charset>');
    }
    if (OWN_META_NAMES.has(name) || name.startsWith('twitter:')) {
      return own(`<meta name="${name}">`);
    }
    if (property.startsWith('og:')) {
      return own(`<meta property="${property}">`);
    }
  }
  if (tag === 'link') {
    // `rel` is a list of relations separated by spaces.
    const rel = value('rel')
      .split(/\s+/)
      .find((relation) => OWN_LINK_RELS.has(relation));
    if (rel) {
      return own(`<link rel="${rel}">`);
    }
  }
  return undefined;
}

/**
 * The `head` option's schema, part of the config's: each entry checked on
 * its own, so one that is malformed doesn't hide another's problem.
 */
export const HeadSchema = optional(
  array(
    pipe(
      HeadEntrySchema,
      check(
        (entry) => !conflict(entry),
        (issue) => conflict(issue.input as HeadEntry) ?? ''
      )
    ),
    'must be an array of tags'
  )
);
