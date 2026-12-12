// @vitest-environment node
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { describe, expect, it } from 'vitest';

import { castModule } from 'starpod/src/cast/module';
import type { CastSource } from 'starpod/cast';

const root = new URL('file:///site/');

/**
 * `virtual:starpod/cast` for `source`, imported, with a loader that hands
 * back the options it was given.
 */
async function load(source: Omit<CastSource, 'entrypoint'> | undefined) {
  const dir = mkdtempSync(join(tmpdir(), 'starpod-cast-module-'));
  const loader = join(dir, 'loader.mjs');
  writeFileSync(loader, 'export default async (options) => ({ options });');
  const module = join(dir, 'cast.mjs');
  writeFileSync(
    module,
    castModule(source && { ...source, entrypoint: pathToFileURL(loader) }, root)
  );
  return import(/* @vite-ignore */ pathToFileURL(module).href);
}

describe('virtual:starpod/cast', () => {
  it('has a null name and a null loader without a source', async () => {
    const { name, default: loadCast } = await load(undefined);
    expect(name).toBeNull();
    expect(await loadCast()).toBeNull();
  });

  it('passes omitted options as undefined', async () => {
    const { name, default: loadCast } = await load({ name: 'bare' });
    expect(name).toBe('bare');
    const { options } = await loadCast();
    expect(options).toBeUndefined();
  });

  it('passes null and JSON options as given', async () => {
    expect(
      (await (await load({ name: 'n', options: null })).default()).options
    ).toBeNull();
    expect(
      (
        await (
          await load({ name: 'j', options: { path: './a.json', n: [1] } })
        ).default()
      ).options
    ).toEqual({ path: './a.json', n: [1] });
  });

  it('keeps a "__proto__" key in the options as data', async () => {
    const given = JSON.parse('{"__proto__":{"label":"x"},"label":"own"}');
    const { options } = await (await load({ name: 'p', options: given })).default();
    expect(Object.getPrototypeOf(options)).toBe(Object.prototype);
    expect(Object.keys(options)).toEqual(['__proto__', 'label']);
    expect(options.label).toBe('own');
  });

  it('resolves a relative entrypoint from the root as a path, # and all', () => {
    const site = mkdtempSync(join(tmpdir(), 'starpod-cast-root-'));

    const module = castModule(
      { name: 'local', entrypoint: './cast #1.mjs' },
      pathToFileURL(`${site}/`)
    );

    expect(module).toContain(JSON.stringify(join(site, 'cast #1.mjs')));
  });
});
