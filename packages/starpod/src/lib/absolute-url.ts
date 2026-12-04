/**
 * Resolves a URL against the site, for tags read off the page by crawlers
 * (Open Graph, Twitter cards, JSON-LD), which ignore relative URLs. Without a
 * configured `site` there is no origin to resolve against, so it stays as is.
 */
export function absoluteUrl(url: string, site: URL | undefined): string {
  return site ? new URL(url, site).href : url;
}
