/**
 * `virtual:starpod/cast`'s code: the cast source's loader, run with its
 * options, and its name for messages. Without a source the name is null and
 * the loader gives null, and people come from the feed and the configured
 * hosts.
 */
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { CastSource } from './index';

export function castModule(source: CastSource | undefined, root: URL): string {
  if (!source) {
    return [
      'export const name = null;',
      'export const keys = undefined;',
      'export default async () => null;'
    ].join('\n');
  }
  const { entrypoint } = source;
  const specifier =
    entrypoint instanceof URL
      ? fileURLToPath(entrypoint)
      : entrypoint.startsWith('.')
        ? resolve(fileURLToPath(root), entrypoint)
        : entrypoint;
  // Omitted options reach the loader as undefined, as CastLoader's type says.
  // Others are parsed, not written as a literal, so a "__proto__" key stays
  // data instead of setting the object's prototype.
  const options =
    source.options === undefined
      ? 'undefined'
      : `JSON.parse(${JSON.stringify(JSON.stringify(source.options))})`;
  return [
    `import load from ${JSON.stringify(specifier)};`,
    `export const name = ${JSON.stringify(source.name)};`,
    `export const keys = ${source.keys === undefined ? 'undefined' : JSON.stringify(source.keys)};`,
    `export default () => load(${options}, { root: new URL(${JSON.stringify(root.href)}) });`
  ].join('\n');
}
