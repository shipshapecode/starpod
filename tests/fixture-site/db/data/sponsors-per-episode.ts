import { featured, sponsor, sponsorEpisodeUrl } from '../../feed/episodes';

/**
 * Which sponsors ran on which episode, keyed by episode slug. The split
 * episode links the sponsor through its own URL; the sections episode uses the
 * sponsor's.
 */
export default {
  [featured.sections.slug]: [{ id: sponsor.id }],
  [featured.split.slug]: [{ id: sponsor.id, url: sponsorEpisodeUrl }]
} as Record<string, Array<{ id: string; url?: string }>>;
