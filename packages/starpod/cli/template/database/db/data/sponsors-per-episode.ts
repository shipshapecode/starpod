/**
 * Which sponsors ran on which episode, keyed by episode slug. Give a `url` to
 * link that episode somewhere other than the sponsor's own `url`, such as a
 * per-episode tracking link.
 */
export default {
  // 'my-first-episode-slug': [{ id: 'acme' }],
  // 'my-second-episode-slug': [{ id: 'acme', url: 'https://acme.com/?ep=2' }]
} as Record<string, Array<{ id: string; url?: string }>>;
