import { cpSync, mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repo = realpathSync(dirname(fileURLToPath(import.meta.url)));
const protectedPaths = ['.git', '.agents', '.codex', '.aws', '.makefun', 'vendor', 'game', 'screenshots',
  'LICENSE', 'main.ts', 'serve.ts', 'README.md', 'BUILD-NOTES.md', 'shots.json'].map(name => join(repo, name));

function contains(parent: string, child: string): boolean {
  const path = relative(parent, child);
  return path === '' || (!isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep));
}

function canonicalPath(path: string): string {
  try {
    return realpathSync(path);
  } catch (error) {
    const parent = dirname(path);
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT' || parent === path) throw error;
    return join(canonicalPath(parent), relative(parent, path));
  }
}

function checkOutput(path: string): void {
  if (contains(path, repo) || protectedPaths.some(entry => contains(entry, path) || contains(path, entry))) {
    throw new Error(`Refusing to clear a protected output path: ${path}`);
  }
}

try {
  const requested = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');
  checkOutput(requested);
  const output = canonicalPath(requested);
  checkOutput(output);
  mkdirSync(output, { recursive: true });
  for (const name of ['game', 'screenshots', 'dossier.json']) {
    rmSync(join(output, name), { recursive: true, force: true });
  }
  for (const name of ['game', 'screenshots']) cpSync(join(repo, name), join(output, name), { recursive: true });
  writeFileSync(join(output, 'dossier.json'), buildDossier(output, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
  }));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
