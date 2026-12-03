/**
 * Spam screening for the contact form. It needs no configuration, so every
 * Starpod deployment gets it, and it never requires JavaScript, so people
 * without it and agents following the OpenAPI spec still get through.
 */

/** The hidden honeypot input. People never see it; form-filling bots do. */
export const TRAP_FIELD = 'subject';

/** Milliseconds between the form appearing and its submit, sent by the form's script. */
export const ELAPSED_FIELD = 'elapsed_ms';

/** Faster than anyone can fill in a name, an email and a message. */
export const MIN_FILL_MS = 2000;

export const MAX_LINKS = 3;

export interface ContactSubmission {
  name: string;
  message: string;
  /** What landed in the honeypot; empty for people. */
  trap: string;
  /** Absent when no script ran: a person without JavaScript, or an API client. */
  elapsedMs?: number;
}

/**
 * `drop` answers like a delivery so a bot learns nothing. `too_many_links`
 * is a visible error because a person can trip it and fix their message.
 */
export type Verdict = 'deliver' | 'drop' | 'too_many_links';

const LINK = /https?:\/\/|www\./gi;
const LINK_MARKUP = /<a\s|\[url[\]=]/i;

const linkCount = (text: string) => text.match(LINK)?.length ?? 0;

const RULES: ReadonlyArray<
  [
    matches: (s: ContactSubmission) => boolean,
    verdict: Exclude<Verdict, 'deliver'>
  ]
> = [
  // NaN means the field held something no form script writes.
  [(s) => s.elapsedMs !== undefined && !(s.elapsedMs >= MIN_FILL_MS), 'drop'],
  // A filled honeypot with a human pace behind it is autofill, not a bot.
  [(s) => s.trap !== '' && s.elapsedMs === undefined, 'drop'],
  [(s) => linkCount(s.name) > 0 || LINK_MARKUP.test(s.message), 'drop'],
  [(s) => linkCount(s.message) > MAX_LINKS, 'too_many_links']
];

export function screenContact(submission: ContactSubmission): Verdict {
  return RULES.find(([matches]) => matches(submission))?.[1] ?? 'deliver';
}
