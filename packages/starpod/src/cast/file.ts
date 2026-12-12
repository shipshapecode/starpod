/**
 * `castFile()`'s entrypoint: reads the cast from a JSON file. A missing or
 * malformed file fails the build rather than dropping everyone's people.
 */
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parse } from 'valibot';

import { CastSchema, type CastLoader } from './index';

const loadCastFile: CastLoader<{ path: string }> = async (
  { path },
  { root }
) => {
  // A file path, not a URL: `#` and `?` are part of the name.
  const file = resolve(fileURLToPath(root), path);
  try {
    return parse(CastSchema, JSON.parse(await readFile(file, 'utf8')));
  } catch (error) {
    throw new Error(`[starpod] The cast file ${file} could not be read.`, {
      cause: error
    });
  }
};

export default loadCastFile;
