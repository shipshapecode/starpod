import { featured, sponsor, sponsorEpisodeUrl, urlLogoSponsor } from '../../feed/episodes';

/**
 * Which sponsors ran on which episode, keyed by episode slug. The split
 * episode links the sponsor through its own URL; the sections episode uses the
 * sponsor's. The split episode also has a sponsor whose logo is a URL.
 */
export default {
  [featured.sections.slug]: [{ id: sponsor.id }],
  [featured.split.slug]: [
    { id: sponsor.id, url: sponsorEpisodeUrl },
    { id: urlLogoSponsor.id }
  ]
} as Record<string, Array<{ id: string; url?: string }>>;
