import {
  LONG_TURN,
  TURNS_PER_GROUP
} from '../../lib/rehype-transcript-timestamps.mjs';
import { seekChipAttributes } from '../../lib/seek-chip.mjs';
import type { TranscriptParagraph } from '../../lib/transcript';

type Props = { paragraphs: Array<TranscriptParagraph> };

/**
 * An RSS-sourced transcript as turns, each headed by a seek chip, in the
 * shape the rehype plugin gives markdown ones (long transcripts in groups).
 * Rendered on the server only, as children of `InteractiveTranscript`, whose
 * one delegated handler makes every chip seek.
 */
export default function Transcript({ paragraphs }: Props) {
  const turn = (paragraph: TranscriptParagraph, index: number) => {
    if (paragraph.start === undefined) {
      return <p key={index}>{paragraph.text}</p>;
    }
    const { label, ...chip } = seekChipAttributes(paragraph.start);
    return (
      <p
        class="ep-turn"
        data-long={paragraph.text.length > LONG_TURN ? '' : undefined}
        key={index}
      >
        <span class="ep-turn-head">
          <button {...chip}>{label}</button>
        </span>
        <span class="ep-turn-text">{paragraph.text}</span>
      </p>
    );
  };

  if (paragraphs.length <= TURNS_PER_GROUP) {
    return <>{paragraphs.map(turn)}</>;
  }
  return (
    <>
      {Array.from(
        { length: Math.ceil(paragraphs.length / TURNS_PER_GROUP) },
        (_, group) => group * TURNS_PER_GROUP
      ).map((from) => (
        // Past the first group the preview shows none of it (see
        // rehype-transcript-timestamps): hidden until found or opened.
        <div
          class="ep-turns"
          key={from}
          {...(from ? { hidden: 'until-found' } : {})}
        >
          {paragraphs
            .slice(from, from + TURNS_PER_GROUP)
            .map((paragraph, index) => turn(paragraph, from + index))}
        </div>
      ))}
    </>
  );
}
