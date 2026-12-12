// @vitest-environment node
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { describe, expect, it } from 'vitest';

import { castFile, type Cast } from 'starpod/cast';
import loadCastFile from 'starpod/src/cast/file';

const cast: Cast = {
  people: [{ id: 'jane', name: 'Jane Guest', img: null }],
  appearances: [{ episode: 'guid-1', personId: 'jane', isHost: false }],
  sponsors: [
    { id: 'acme', name: 'Acme', url: 'https://acme.test', img: 'acme.svg' }
  ],
  sponsorships: [
    { episode: 'guid-1', sponsorId: 'acme' },
    { episode: 'two', sponsorId: 'acme', url: 'https://acme.test/?ep=two' }
  ]
};

/** A project root holding `files`. */
function project(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'starpod-cast-file-'));
  for (const [name, text] of Object.entries(files)) {
    writeFileSync(join(dir, name), text);
  }
  return pathToFileURL(`${dir}/`);
}

describe('castFile()', () => {
  it('names the built-in loader, with the path as its option', () => {
    const source = castFile('./cast.json');
    expect(source.name).toBe('cast file');
    expect(fileURLToPath(source.entrypoint as URL)).toMatch(
      /src[\\/]cast[\\/]file\.ts$/
    );
    expect(source.options).toEqual({ path: './cast.json' });
  });

  it('reads the file from the project root', async () => {
    const root = project({ 'cast.json': JSON.stringify(cast) });
    expect(await loadCastFile({ path: './cast.json' }, { root })).toEqual(cast);
  });

  it('reads a path as a file path, keeping `#` and `?` in the name', async () => {
    const root = project({ 'cast #1?.json': JSON.stringify(cast) });
    expect(await loadCastFile({ path: './cast #1?.json' }, { root })).toEqual(
      cast
    );
  });

  it('fails the build on a malformed file, naming it', async () => {
    const root = project({
      'cast.json': JSON.stringify({ ...cast, sponsors: [{ id: 'acme' }] })
    });
    await expect(
      loadCastFile({ path: './cast.json' }, { root })
    ).rejects.toThrow(/The cast file .*cast\.json could not be read/);
  });

  it('fails the build on a missing file', async () => {
    const root = project({});
    await expect(
      loadCastFile({ path: './cast.json' }, { root })
    ).rejects.toThrow(/could not be read/);
  });
});
