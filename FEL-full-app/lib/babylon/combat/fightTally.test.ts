// lane/fight-perf: the fight tally (combat/fightTally.ts) and what the five fighting modes hand the Performance Grade. The live getters
// in the modes spread `fightTallyStats` beside the end stats' own shape; this holds that shape grading in every fight recipe, and the
// modes' wiring (the import, the count at the resolved blow, the registration under the session key, the drop in dispose) by source.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { countBlow, fightTally, fightTallyStats, resetFightTally } from './fightTally';
import { gradeRun } from '@/lib/performance-grade';
import { liveRun } from '@/components/games/perf-grade/grade-chip';
import type { StatBag } from '@/lib/performance-grade/types';

describe('the fight tally', () => {
  it('counts my landed blows, the blows I took, my guard and my parries; a super counts only when it connects', () => {
    const t = fightTally(1000);
    countBlow(t, true, 'hit'); countBlow(t, true, 'hit', true); countBlow(t, true, 'whiff', true); countBlow(t, true, 'blocked', true);
    countBlow(t, false, 'hit'); countBlow(t, false, 'blocked'); countBlow(t, false, 'blocked'); countBlow(t, false, 'parried');
    countBlow(t, false, 'guardBreak'); countBlow(t, true, 'parried'); countBlow(t, false, 'stepped'); countBlow(t, false, 'hit', true);
    expect(fightTallyStats(t, 4000)).toEqual({ perfLanded: 2, perfTaken: 2, perfBlocked: 2, perfParried: 1, perfSpecials: 1, perfSec: 3 });
    resetFightTally(t, 5000);
    expect(fightTallyStats(t, 5000)).toEqual({ perfLanded: 0, perfTaken: 0, perfBlocked: 0, perfParried: 0, perfSpecials: 0, perfSec: 0 });
  });
});

// What each mode's live getter returns mid-fight (the same keys, in the same shape, as the mode files build them).
const t = fightTally(0);
for (let i = 0; i < 14; i++) countBlow(t, true, 'hit', i % 6 === 0);
for (let i = 0; i < 5; i++) countBlow(t, false, 'hit');
for (let i = 0; i < 4; i++) countBlow(t, false, 'blocked');
countBlow(t, false, 'parried');
const perf = fightTallyStats(t, 90_000);
const LIVE: Record<string, StatBag> = {
  karateVersus: { rounds: 3, foeWins: 1, perfectDodges: 1, routes: 2, ...perf, perfScore: 2, perfOpp: 1 },
  mixedcombat: { rounds: 3, foeWins: 1, ringOutWins: 1, ...perf, perfScore: 2, perfOpp: 1 },
  duel: { foeWins: 1, wins: 2, drawnRounds: 0, ringOuts: 1, guardImpacts: 2, ...perf, perfScore: 2, perfOpp: 1 },
  showdown: { foeRounds: 1, drawnRounds: 0, ...perf, perfScore: 160, perfOpp: 100 },
  karateEndless: { wave: 6, kos: 20, bestFlow: 18, ...perf, perfTaken: 9, perfBlocked: 6, perfReads: 2, perfScore: 2300, perfOpp: 0 },
};

describe('the fighting modes grade from their live tally', () => {
  for (const [mode, s] of Object.entries(LIVE)) {
    it(`${mode}: every part the brief names is read (hits, guard, specials)`, () => {
      const g = gradeRun(mode, s, liveRun(s));
      expect(g).not.toBeNull();
      const ids = g!.components.map((c) => c.id);
      expect(ids).toContain(mode === 'karateEndless' ? 'flow' : 'hits');
      expect(ids).toContain('guard');
      expect(ids).toContain('specials');
      expect(g!.score).toBeGreaterThan(50);
    });
    it(`${mode}: without the tally (an older build) the grade reads exactly the parts it read before`, () => {
      const bare = Object.fromEntries(Object.entries(s).filter(([k]) => !k.startsWith('perf')));
      const g = gradeRun(mode, bare, { score: 0, won: true, duration: 120 });
      // (Karate VS read its routes as specials before; every other fight had no specials or guard part without the tally)
      if (g && mode !== 'karateVersus') expect(g.components.map((c) => c.id).filter((id) => id === 'specials' || (mode === 'karateEndless' && id === 'guard'))).toEqual([]);
    });
  }
});

describe('the wiring in the fighting modes (by source)', () => {
  const FILES: Record<string, string> = {
    karateVersus: 'KarateVSMode', mixedcombat: 'MixedCombatMode', duel: 'DuelMode', showdown: 'ShowdownMode', karateEndless: 'KarateEndlessMode',
  };
  for (const [mode, file] of Object.entries(FILES)) {
    it(`${file} registers its tally as '${mode}' and drops it in dispose`, () => {
      const src = readFileSync(`lib/babylon/modes/${file}.ts`, 'utf8');
      expect(src).toContain(`perfLiveSource('${mode}'`);
      expect(src).toContain('perfDrop?.(); perfDrop = null;   // lane/fight-perf');
      expect(src).toContain('resetFightTally(perfT, now())');
    });
  }
  it('the four duels count every resolved blow once, the horde its own landed blows', () => {
    for (const file of ['KarateVSMode', 'MixedCombatMode', 'DuelMode', 'ShowdownMode']) {
      const src = readFileSync(`lib/babylon/modes/${file}.ts`, 'utf8');
      expect(src.match(/countBlow\(perfT, mine, outcome/g)?.length).toBe(1);
    }
    expect(readFileSync('lib/babylon/modes/KarateEndlessMode.ts', 'utf8')).toContain('perfT.landed++');
  });
  it('each fight host shows the live chip under its own session key', () => {
    const HOSTS: Record<string, string> = { 'karate-vs': 'karateVersus', mixedcombat: 'mixedcombat', duel: 'duel', showdown: 'showdown', karate: 'karateEndless' };
    for (const [host, mode] of Object.entries(HOSTS)) expect(readFileSync(`components/games/${host}-babylon.tsx`, 'utf8')).toContain(`<PerfGradeChip mode="${mode}" />`);
  });
});
