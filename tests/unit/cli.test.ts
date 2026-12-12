// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, describe, expect, it } from 'vitest';

const CLI = fileURLToPath(
  new URL('../../packages/starpod/cli/index.mjs', import.meta.url)
);
const { version } = JSON.parse(
  readFileSync(
    new URL('../../packages/starpod/package.json', import.meta.url),
    'utf8'
  )
);

const root = mkdtempSync(join(tmpdir(), 'starpod-cli-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

/** Scaffolds a site with `starpod new` and reads back what it wrote. */
function scaffold(name: string, ...flags: Array<string>) {
  const dir = join(root, name);
  execFileSync(
    process.execPath,
    [
      CLI,
      'new',
      dir,
      '--yes',
      '--name',
      'Test Show',
      '--rss',
      'https://example.com/feed.xml',
      ...flags
    ],
    { stdio: 'pipe' }
  );
  const read = (file: string) => readFileSync(join(dir, file), 'utf8');
  const files = (readdirSync(dir, { recursive: true }) as Array<string>).filter(
    (file) => !file.includes('node_modules')
  );
  return { dir, read, files, pkg: JSON.parse(read('package.json')) };
}

describe('starpod new', () => {
  it('keeps a local database and its .env out of git', () => {
    const { read } = scaffold('ignored', '--database');
    const ignored = read('.gitignore').split('\n');
    expect(ignored).toEqual(expect.arrayContaining(['.env', '*.db', '*.db-journal', '*.db-shm', '*.db-wal']));
  });

  it('depends on the starpod that created the site', () => {
    const { pkg } = scaffold('plain');
    expect(pkg.dependencies.starpod).toBe(`^${version}`);
    expect(pkg.dependencies['@starpod/turso']).toBeUndefined();
    expect(pkg.devDependencies['drizzle-kit']).toBeUndefined();
    expect(pkg.pnpm.overrides).toBeUndefined();
  });

  it('writes the 3.0 config, with no database and the cast sources in comments', () => {
    const { read, files } = scaffold('no-database');
    const config = read('starpod.config.ts');
    expect(config).not.toMatch(/database:/);
    expect(config).toContain("// cast: castFile('./cast.json')");
    expect(config).not.toMatch(/^import .*@starpod\/turso/m);
    expect(files).not.toContain('drizzle.config.ts');
    expect(read('astro.config.mjs')).toContain(
      'integrations: [starpod(starpodConfig)]'
    );
  });

  it('with --database, reads guests and sponsors from @starpod/turso', () => {
    const { read, files, pkg } = scaffold('database', '--database');
    expect(pkg.dependencies['@starpod/turso']).toBe('^1.0.0');
    expect(pkg.scripts['db:seed']).toBe('tsx db/seed.ts');

    const config = read('starpod.config.ts');
    expect(config).toContain("import { tursoCast } from '@starpod/turso';");
    expect(config).toMatch(/^ {2}cast: tursoCast\(\)$/m);
    expect(config).not.toMatch(/database:/);

    expect(read('db/seed.ts')).toContain("from '@starpod/turso/db'");
    expect(read('db/seed.ts')).toContain("from '@starpod/turso/schema'");
    expect(read('drizzle.config.ts')).toContain(
      "schema: './node_modules/@starpod/turso/src/schema.ts'"
    );
    const stale = files
      .filter((file) => /\.(ts|mjs|json|md)$/.test(file))
      .filter((file) => /starpod\/db\b|database: true/.test(read(file)));
    expect(stale).toEqual([]);
  });
});
