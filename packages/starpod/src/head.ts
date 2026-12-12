/**
 * Extra tags for every page's `<head>`, as Starlight's `head` option takes
 * them: a tag name, its attributes, and its content. Starpod writes the
 * page's title, description, canonical link and social cards itself, so
 * these are added after them, never in their place.
 */
import {
  array,
  boolean,
  type InferOutput,
  object,
  optional,
  picklist,
  record,
  safeParse,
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

/** Which of Starpod's own tags an entry would repeat, if any. */
function repeats({ tag, attrs = {} }: HeadEntry): string | undefined {
  const value = (name: string) =>
    typeof attrs[name] === 'string' ? (attrs[name] as string).toLowerCase() : '';
  if (tag === 'meta') {
    const name = value('name');
    const property = value('property');
    if ('charset' in attrs) {
      return '<meta charset>';
    }
    if (OWN_META_NAMES.has(name) || name.startsWith('twitter:')) {
      return `<meta name="${name}">`;
    }
    if (property.startsWith('og:')) {
      return `<meta property="${property}">`;
    }
  }
  if (tag === 'link' && OWN_LINK_RELS.has(value('rel'))) {
    return `<link rel="${value('rel')}">`;
  }
  return undefined;
}

/** The `head` option, checked, with every problem in one readable error. */
export function validateHead(head: unknown): Array<HeadEntry> {
  const result = safeParse(optional(array(HeadEntrySchema), []), head);
  const problems = result.success
    ? result.output.flatMap((entry, index) => {
        const own = repeats(entry);
        return own
          ? [`  - head.${index}: Starpod writes ${own} itself, from your show's details`]
          : [];
      })
    : result.issues.map((issue) => {
        const path = issue.path?.map((segment) => segment.key).join('.');
        return `  - head${path ? `.${path}` : ''}: ${issue.message}`;
      });
  if (!result.success || problems.length) {
    throw new Error(`[starpod] Invalid head option:\n${problems.join('\n')}`);
  }
  return result.output;
}
