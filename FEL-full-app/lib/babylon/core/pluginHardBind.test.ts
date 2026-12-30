import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) && !/\.test\./.test(f) ? [p] : []; });
describe('a material plugin that binds per draw asks the engine for it', () => {
  // Babylon calls hardBindForSubMesh only when the plugin sets registerForExtraEvents. The sway and the folds did not: the first never moved anything, the second drew a weave of pitch 0,
  // and nothing failed (found 2026-12-29 by looking into the running game).
  const files = walk('lib').filter((f) => /^\s*hardBindForSubMesh\s*\(/m.test(readFileSync(f, 'utf8')));
  it('finds them', () => { expect(files.length).toBeGreaterThanOrEqual(7); });
  for (const f of files) it(f, () => { expect(readFileSync(f, 'utf8')).toMatch(/registerForExtraEvents = true/); });
});
