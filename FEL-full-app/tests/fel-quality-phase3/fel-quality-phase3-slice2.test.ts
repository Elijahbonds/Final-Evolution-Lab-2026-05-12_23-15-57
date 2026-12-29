import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';

const ROOT = resolve(__dirname, '../..');
const BRANDS = /\b(kh2|kingdom hearts|naruto|storm|dbz|dragon ball|street fighter|tekken|elden ring|sekiro|dmc|devil may cry|god of war|fortnite)\b/i;

describe('FEL Quality Phase 3 Slice 2 invariants', () => {
  it('registers all 6 switches in Combat · bars and supers at def 0 (the KO light burst 1: owner, 2026-12-29) with safe labels and zero brand names', () => {
    const ids = ['combat.bars', 'combat.react', 'combat.lockHud', 'combat.energy', 'combat.cutins', 'combat.koBurst'];
    for (const id of ids) {
      const k = FEEL_KNOB_BY_ID.get(id);
      expect(k, `missing knob ${id}`).toBeDefined();
      expect(k!.def, id).toBe(id === 'combat.koBurst' ? 1 : 0);
      expect(k!.group).toBe('Combat · bars and supers');
      expect(k!.label).not.toMatch(/['<>&]/);
      expect(k!.label).not.toMatch(BRANDS);
      expect(k!.hint).not.toMatch(BRANDS);
    }
  });

  it('keeps all non-view.ts files in lib/babylon/adventure/combat/ free of @babylonjs/core imports', () => {
    const pureFiles = ['barsTuning.ts', 'drive.ts', 'tiers.ts', 'cutin.ts', 'reactFx.ts', 'lockHud.ts', 'koBurst.ts'];
    for (const f of pureFiles) {
      const txt = readFileSync(resolve(ROOT, 'lib/babylon/adventure/combat', f), 'utf8');
      expect(txt, `${f} must not import @babylonjs/core`).not.toContain('@babylonjs/core');
      expect(txt, `${f} must not contain brand names`).not.toMatch(BRANDS);
    }
  });

  it('keeps AdventureRadial multi-touch pointerId guard behind combatEnergyOn()', () => {
    const txt = readFileSync(resolve(ROOT, 'components/adventure/AdventureRadial.tsx'), 'utf8');
    expect(txt).toContain('combatEnergyOn() && pointer.current !== e.pointerId');
  });
});
