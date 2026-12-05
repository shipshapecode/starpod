import { isUnifiedProcessor, unified } from '@astrojs/markdown-remark';
import type { AstroConfig } from 'astro';

import rehypeTranscriptTimestamps from './lib/rehype-transcript-timestamps.mjs';

/**
 * Makes bracketed timestamps in markdown transcripts clickable for seeking.
 * Astro 7 renders with Sätteri by default, which does not run rehype plugins,
 * so any other processor is swapped for unified. A site's own unified
 * processor is kept, with its plugins and options, and gains the plugin.
 */
export function withTranscriptTimestamps(
  processor: AstroConfig['markdown']['processor']
): AstroConfig['markdown']['processor'] {
  if (!isUnifiedProcessor(processor)) {
    return unified({ rehypePlugins: [rehypeTranscriptTimestamps] });
  }
  if (!processor.options.rehypePlugins.includes(rehypeTranscriptTimestamps)) {
    processor.options.rehypePlugins.push(rehypeTranscriptTimestamps);
  }
  return processor;
}
