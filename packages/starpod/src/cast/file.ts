/**
 * `castFile()`'s entrypoint: reads the cast from a JSON file. A missing or
 * malformed file fails the build rather than dropping everyone's people.
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { parse } from 'valibot';

import { CastSchema, type CastLoader } from './index';

const loadCastFile: CastLoader<{ path: string }> = async (
  { path },
  { root }
) => {
  const file = fileURLToPath(new URL(path, root));
  try {
    return parse(CastSchema, JSON.parse(await readFile(file, 'utf8')));
  } catch (error) {
    throw new Error(`[starpod] The cast file ${file} could not be read.`, {
      cause: error
    });
  }
};

export default loadCastFile;
