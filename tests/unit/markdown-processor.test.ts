import { describe, expect, it } from 'vitest';

import rehypeTranscriptTimestamps from 'starpod/src/lib/rehype-transcript-timestamps.mjs';
import { withTranscriptTimestamps } from 'starpod/src/markdown-processor';

type Processor = Parameters<typeof withTranscriptTimestamps>[0];

const remarkToc = () => () => {};
const rehypeOther = () => () => {};

// The shape `unified()` from @astrojs/markdown-remark returns, which a site
// passes as `markdown.processor`.
function sitesUnified(options: Record<string, unknown>) {
  return {
    name: 'unified',
    options: { remarkPlugins: [], rehypePlugins: [], ...options },
    createRenderer: async () => ({})
  } as unknown as Processor;
}

describe('withTranscriptTimestamps', () => {
  it("keeps a site's unified processor, its plugins and options, and adds the timestamps", () => {
    const site = sitesUnified({
      remarkPlugins: [remarkToc],
      rehypePlugins: [rehypeOther],
      smartypants: false
    });

    const processor = withTranscriptTimestamps(site);

    expect(processor).toBe(site);
    expect(processor.options).toMatchObject({
      remarkPlugins: [remarkToc],
      rehypePlugins: [rehypeOther, rehypeTranscriptTimestamps],
      smartypants: false
    });
  });

  it('adds the timestamps only once', () => {
    const site = sitesUnified({ rehypePlugins: [rehypeTranscriptTimestamps] });

    withTranscriptTimestamps(withTranscriptTimestamps(site));

    expect(site.options).toMatchObject({
      rehypePlugins: [rehypeTranscriptTimestamps]
    });
  });

  it('swaps a processor that runs no rehype plugins for unified', () => {
    const satteri = {
      name: 'satteri',
      options: {},
      createRenderer: async () => ({})
    } as unknown as Processor;

    const processor = withTranscriptTimestamps(satteri);

    expect(processor.name).toBe('unified');
    expect(processor.options).toMatchObject({
      rehypePlugins: [rehypeTranscriptTimestamps]
    });
  });
});
