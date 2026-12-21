import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { SKATE_TRICKS, SNOW_TRICKS, SURF_TRICKS, basePts, type BoardDiscipline, type BoardTrick } from './BoardTricks';
import { nextRung, upgradeFor, upgradesOf } from './boardTrickUps';
import { REPEAT_DECAY } from './ComboChain';
import { BoardStyle, STYLE, STYLE_MAX_MULT, bookSize, familiesOf, styleOn, trickByLabel } from './boardStyle';

const TABLE: Record<BoardDiscipline, readonly BoardTrick[]> = { skate: SKATE_TRICKS, snow: SNOW_TRICKS, surf: SURF_TRICKS };
const airs = (d: BoardDiscipline): BoardTrick[] => TABLE[d].filter((t) => t.kind === 'air');
/** A run's points as the boards pay them: each landing's base × the chain's repeat decay × what the style makes of it. */
const play = (d: BoardDiscipline, labels: string[], s = new BoardStyle(d)): number => {
  const reps = new Map<string, number>();
  return labels.reduce((sum, l) => {
    const rep = reps.get(l) ?? 0; reps.set(l, rep + 1);
    const base = Math.round(basePts(trickByLabel(d, l)!) * REPEAT_DECAY[Math.min(rep, REPEAT_DECAY.length - 1)]);
    return sum + (base > 0 ? Math.round(base * s.land(l, 'clean').mult) : 0);
  }, 0);
};

describe('board style', () => {
  beforeEach(() => { setFeelUser(true); setFeelSession(null); });
  afterEach(() => resetFeelForTests());

  it('phase 1, the baseline: every board has more tricks than before this pass', () => {
    // before boards-fun the books held 34 (skate), 30 (snow) and 12 (surf); this pass added 9, 8 and 3
    expect(bookSize('skate')).toBe(34 + 9);
    expect(bookSize('snow')).toBe(30 + 8);
    expect(bookSize('surf')).toBe(12 + 3);
    for (const d of ['skate', 'snow', 'surf'] as const) for (const t of [...TABLE[d], ...upgradesOf(d)]) expect(trickByLabel(d, t.label)?.id, t.label).toBe(t.id);
  });

  it('phase 2, the trick book: a first landing pays more and reads NEW, once', () => {
    const s = new BoardStyle('skate');
    const a = s.land('KICKFLIP', 'clean'), b = s.land('KICKFLIP', 'clean');
    expect(a.isNew).toBe(true); expect(a.tags).toContain('NEW'); expect(a.mult).toBeCloseTo(1 + STYLE.firstBonus, 6);
    expect(b.isNew).toBe(false); expect(b.mult).toBe(1);
    expect(s.found).toBe(1); expect(s.total).toBe(bookSize('skate'));
  });

  it('phase 3, the meter: clean new tricks fill it, a repeat barely, a bail empties it, standing about fades it', () => {
    const s = new BoardStyle('snow');
    s.land('METHOD', 'clean'); const one = s.special01;
    expect(one).toBeGreaterThan(0.08); expect(one).toBeLessThan(0.25);
    s.land('METHOD', 'clean'); expect(s.special01 - one).toBeCloseTo(one * STYLE.fillRepeat, 6);
    s.tick(STYLE.idleSec); const held = s.special01;
    s.tick(2); expect(s.special01).toBeCloseTo(held - 2 * STYLE.fadePerSec, 6);
    s.bail(); expect(s.special01).toBe(0);
  });

  it('phase 4, lit: a normal varied run lights it in 6 to 10 tricks; lit pays more, burns down, and a bail puts it out', () => {
    for (const d of ['skate', 'snow'] as const) {
      const s = new BoardStyle(d); let n = 0;
      for (const t of airs(d)) { n++; if (s.land(t.label, 'clean').litNow) break; }
      expect(s.lit, d).toBe(true); expect(n, d).toBeGreaterThanOrEqual(6); expect(n, d).toBeLessThanOrEqual(10);
      expect(s.specials).toBe(1);
      const again = s.land(airs(d)[0].label, 'clean');
      expect(again.tags).toContain('SPECIAL'); expect(again.mult).toBeGreaterThanOrEqual(STYLE.specialMult);
      s.tick(STYLE.specialSec + STYLE.specialExtendSec + 0.1); expect(s.lit).toBe(false); expect(s.special01).toBe(0);
    }
    const s = new BoardStyle('snow'); for (const t of airs('snow')) if (s.land(t.label, 'clean').litNow) break;
    s.bail(); expect(s.lit).toBe(false);
  });

  it('phase 5, SPECIAL tricks: the top rungs open only while lit', () => {
    const under = [...SKATE_TRICKS, ...upgradesOf('skate')].find((t) => t.id === 'spin720')!;
    const s = new BoardStyle('skate');
    expect(upgradeFor(under, 0.4, under.dir, under.btn, 9, 9, s.lit)).toBeNull();
    for (const t of airs('skate')) if (s.land(t.label, 'clean').litNow) break;
    expect(upgradeFor(under, 0.4, under.dir, under.btn, 9, 9, s.lit)?.trick.label).toBe('900 INDY');
  });

  it('phase 6, the mixed line: each new family in the chain pays the next landings more, to a cap, and a bank starts it over', () => {
    const s = new BoardStyle('skate');
    s.land('KICKFLIP', 'clean');                                  // flip
    expect(s.land('KICKFLIP', 'clean').mult).toBe(1);
    s.land('INDY', 'clean');                                      // + grab
    expect(s.land('KICKFLIP', 'clean').mult).toBeCloseTo(1 + STYLE.familyStep, 6);
    s.land('BACKSIDE 180', 'clean'); s.touch('rail'); s.touch('ground');
    const top = s.land('KICKFLIP', 'clean');
    expect(top.mult).toBeCloseTo(1 + STYLE.familyMax, 6); expect(top.tags).toContain('MIXED +30%');
    s.chainEnd(); expect(s.land('KICKFLIP', 'clean').mult).toBe(1);
    expect(familiesOf(trickByLabel('snow', '540 MELON')!)).toEqual(['spin', 'grab']);
  });

  it('phase 7, more ways up: the ladders this pass added exist and climb', () => {
    for (const [d, id] of [['skate', 'japan'], ['snow', 'japan_snow']] as const) expect(nextRung(TABLE[d].find((t) => t.id === id)!), id).not.toBeNull();
    for (const l of ['720 SHUV-IT', 'JAPAN 360', 'POWER METHOD']) expect(trickByLabel('skate', l), l).not.toBeNull();
    for (const l of ['BACKSIDE 1080', '1080 MELON', 'JAPAN 720', 'RODEO 900']) expect(trickByLabel('snow', l), l).not.toBeNull();
    for (const l of ['STALEFISH 180', 'ALLEY-OOP 540', '720 AIR']) expect(trickByLabel('surf', l), l).not.toBeNull();
  });

  it('phase 9, the ceiling: no landing is ever multiplied past STYLE_MAX_MULT', () => {
    expect(STYLE_MAX_MULT).toBeCloseTo(1.5 * 1.5 * 1.3, 6);
    for (const d of ['skate', 'snow', 'surf'] as const) {
      const s = new BoardStyle(d); s.touch('rail'); s.touch('ground');
      for (let lap = 0; lap < 3; lap++) for (const t of [...airs(d), ...upgradesOf(d)]) expect(s.land(t.label, 'clean').mult, t.id).toBeLessThanOrEqual(STYLE_MAX_MULT + 1e-9);
    }
  });

  it('phase 10, the gauntlet: eight different tricks beat the best trick thrown eight times, on every board', () => {
    for (const d of ['skate', 'snow', 'surf'] as const) {
      const all = [...airs(d), ...upgradesOf(d).filter((t) => !t.special)].sort((a, b) => basePts(b) - basePts(a));
      const best = all[0], varied = all.slice(0, 8);
      const same = play(d, Array.from({ length: varied.length }, () => best.label)), mixed = play(d, varied.map((t) => t.label));
      expect(mixed / same, d).toBeGreaterThan(2);
    }
  });

  it('the knob turns all of it off: every multiplier 1, no meter, no tag', () => {
    setFeelOverride('boards.styleV1', 0);
    expect(styleOn()).toBe(false);
    const s = new BoardStyle('skate');
    for (const t of airs('skate')) { const r = s.land(t.label, 'clean'); expect(r.mult).toBe(1); expect(r.tags).toEqual([]); }
    s.tick(1); s.touch('rail');
    expect(s.special01).toBe(0); expect(s.lit).toBe(false); expect(s.hud).toEqual({ special: 0, specialLit: false });
  });
});
