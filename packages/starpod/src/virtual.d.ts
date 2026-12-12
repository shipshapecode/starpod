declare module 'virtual:starpod/config' {
  /** The show's details; the site options are the named exports below. */
  const config: import('./utils/config').StarpodShow;
  export default config;
  /** Whether the site builds with the Vercel adapter. */
  export const vercel: boolean;
  /** Extra tags for every page's `<head>`, from the `head` option. */
  export const head: Array<import('./head').HeadEntry>;
}

declare module 'virtual:starpod/cast' {
  /** The cast source's name, for messages; null without one. */
  export const name: string | null;
  /** 'slug' when the source's episode keys are always slugs. */
  export const keys: 'slug' | undefined;
  /** Runs the cast source's loader; null without a source. Unchecked. */
  const loadCast: () => Promise<unknown>;
  export default loadCast;
}

declare module 'virtual:starpod/user-css' {
  const noop: Record<string, never>;
  export default noop;
}

declare module 'virtual:starpod/components/*' {
  const Component: (props: Record<string, unknown>) => unknown;
  export default Component;
}
