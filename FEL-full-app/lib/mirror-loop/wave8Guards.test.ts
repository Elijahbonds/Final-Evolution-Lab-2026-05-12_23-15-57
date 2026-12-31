// quality pass 30 (wave 8): two things this pass must NOT have done, pinned.
//   #47  trainingRewardFor is tested logic wired to NO payout. Wiring it is an economy change and the owner's call.
//   all  the five mirrorLoop switches this pass built behind shipped 0; strainMap and athleteBrain ship 1 since 2026-12-30, and no knob was added for it.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import * as SW from './switches';

const ROOT = join(__dirname, '../..');
function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'generated' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files(p, out);
    else if (/\.(ts|tsx|mts)$/.test(name)) out.push(p);
  }
  return out;
}

describe('#47 the training reward is still wired to no payout', () => {
  it('trainingRewardFor is named only in its own file and its own test: no route, page, component or economy module calls it', () => {
    const users = ['app', 'components', 'lib', 'scripts'].flatMap((d) => files(join(ROOT, d)))
      .filter((f) => readFileSync(f, 'utf8').includes('trainingRewardFor')).map((f) => relative(ROOT, f)).sort();
    expect(users).toEqual(['lib/mirror-loop/planLinks.test.ts', 'lib/mirror-loop/planLinks.ts', 'lib/mirror-loop/wave8Guards.test.ts']);
  });
  it('and the file it lives in still reaches no wallet, credit, XP or database module', () => {
    const src = readFileSync(join(ROOT, 'lib/mirror-loop/planLinks.ts'), 'utf8');
    const imports = [...src.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
    for (const i of imports) expect(i).not.toMatch(/wallet|credit|ledger|xp|economy|rewards|prisma|\/db/i);
  });
});

describe('the switches this pass built behind', () => {
  it('captureGuide ships 0, strainMap and athleteBrain 1 (owner, 2026-12-30: turn those switches on), and the group still has exactly its eight knobs', () => {
    expect([SW.MIRROR_LOOP_CAPTURE_GUIDE, SW.MIRROR_LOOP_STRAIN_MAP, SW.MIRROR_LOOP_ATHLETE_BRAIN]).toEqual([0, 1, 1]);
    expect([SW.captureGuideOn(), SW.strainMapOn(), SW.athleteBrainOn()]).toEqual([false, true, true]);
    const mine = FEEL_KNOBS.filter((k) => k.id.startsWith('mirrorLoop.'));
    expect(mine).toHaveLength(8);
    for (const k of mine) expect(k.def, k.id).toBe(['mirrorLoop.winsFocus', 'mirrorLoop.planLinks', 'mirrorLoop.strainMap', 'mirrorLoop.athleteBrain'].includes(k.id) ? 1 : 0);
  });
});
