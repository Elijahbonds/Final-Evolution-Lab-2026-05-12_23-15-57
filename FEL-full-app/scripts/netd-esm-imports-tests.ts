#!/usr/bin/env -S npx tsx
/**
 * The game server (server/netd) runs as plain Node ESM: `node dist/index.js`.
 * Its tsconfig uses `moduleResolution: bundler`, so `tsc` accepts a relative
 * import with no file ending, but Node then can't find the file and the built
 * server stops at start-up with ERR_MODULE_NOT_FOUND. That is how
 * `import { knownActivity } from './activityLines'` in party.ts got through a
 * green build (2026-12-31).
 *
 * This suite reads every file under server/netd/src and fails on any relative
 * import or export whose path does not end in `.js` (or `.json`).
 */
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(__dirname, '..', 'server', 'netd', 'src');

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|mts)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) out.push(full);
  }
  return out;
}

// `import ... from './x'`, `export ... from './x'`, `import './x'`, `import('./x')`
const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(\.{1,2}\/[^'"]+)\1/g;

export function badImports(source: string): string[] {
  const bad: string[] = [];
  for (const m of source.matchAll(SPEC)) {
    const spec = m[2];
    if (!/\.(js|mjs|json)$/.test(spec)) bad.push(spec);
  }
  return bad;
}

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (ok) console.log(`  ok  ${name}`);
  else {
    failures++;
    console.log(`  FAIL ${name}${detail ? `: ${detail}` : ''}`);
  }
}

console.log('netd ESM imports');

// The detector itself, against known cases.
check('flags an import with no ending', badImports("import { a } from './x';").join() === './x');
check('flags a re-export with no ending', badImports("export * from '../y';").join() === '../y');
check('flags a dynamic import with no ending', badImports("await import('./z')").join() === './z');
check('accepts .js', badImports("import { a } from './x.js';").length === 0);
check('ignores packages', badImports("import { WebSocketServer } from 'ws';").length === 0);

const files = walk(SRC);
check('finds the server source', files.length > 0, SRC);
for (const file of files) {
  const bad = badImports(fs.readFileSync(file, 'utf8'));
  check(path.relative(SRC, file), bad.length === 0, `add .js to ${bad.join(', ')}`);
}

if (failures > 0) {
  console.log(`\n${failures} failed`);
  process.exit(1);
}
console.log(`\nall passed (${files.length} files)`);
