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

/** The `head` option, checked, with every problem in one readable error. */
export function validateHead(head: unknown): Array<HeadEntry> {
  const result = safeParse(optional(array(HeadEntrySchema), []), head);
  if (!result.success) {
    const problems = result.issues
      .map((issue) => {
        const path = issue.path?.map((segment) => segment.key).join('.');
        return `  - head${path ? `.${path}` : ''}: ${issue.message}`;
      })
      .join('\n');
    throw new Error(`[starpod] Invalid head option:\n${problems}`);
  }
  return result.output;
}
