declare module 'virtual:starpod/config' {
  /** The show's details; the site options are the named exports below. */
  const config: import('./utils/config').StarpodShow;
  export default config;
  /** Whether the guests/sponsors database was enabled via integration options. */
  export const database: boolean;
  /** The cast file named by the `cast` option, parsed; null without one. */
  export const castFile: import('./cast-file').CastFile | null;
  /** Whether the site builds with the Vercel adapter. */
  export const vercel: boolean;
  /** Extra tags for every page's `<head>`, from the `head` option. */
  export const head: Array<import('./head').HeadEntry>;
}

declare module 'virtual:starpod/user-css' {
  const noop: Record<string, never>;
  export default noop;
}

declare module 'virtual:starpod/components/*' {
  const Component: (props: Record<string, unknown>) => unknown;
  export default Component;
}
