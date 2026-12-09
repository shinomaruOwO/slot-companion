import { readdirSync, mkdirSync, rmSync } from 'node:fs';
import { join, basename } from 'node:path';
import { spawnSync } from 'node:child_process';
import { buildSync } from 'esbuild';

const rootDir = process.cwd();
const testsDir = join(rootDir, 'tests');
const outDir = join(rootDir, 'node_modules', '.tmp', 'tests');

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const testFiles = readdirSync(testsDir)
  .filter((f) => f.endsWith('.test.ts'))
  .sort();

if (testFiles.length === 0) {
  console.error('No *.test.ts files found in tests/');
  process.exit(1);
}

const builtFiles = [];
for (const file of testFiles) {
  const entry = join(testsDir, file);
  const outfile = join(outDir, `${basename(file, '.ts')}.mjs`);
  buildSync({
    entryPoints: [entry],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile,
    logLevel: 'silent',
  });
  builtFiles.push(outfile);
}

const res = spawnSync(process.execPath, ['--test', ...builtFiles], {
  stdio: 'inherit',
});

process.exit(res.status ?? 1);
