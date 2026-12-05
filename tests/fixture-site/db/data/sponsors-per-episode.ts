import { featured, sponsor } from '../../feed/episodes';

/**
 * Which sponsors ran on which episode, keyed by episode slug.
 */
export default {
  [featured.sections.slug]: [{ id: sponsor.id }],
  [featured.split.slug]: [{ id: sponsor.id }]
} as Record<string, Array<{ id: string }>>;
