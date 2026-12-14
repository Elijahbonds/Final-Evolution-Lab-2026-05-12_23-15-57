// lane/hoops-sound: the court groove's arrangement — each level adds parts, the phone arrangement plays fewer voices, the stings.
import { describe, expect, it } from 'vitest';
import { COURT_STYLES, type MoodLevel } from './courtMood';
import { barNotes, chordDegrees, degreeHz, stingNotes, swungAt16 } from './courtGroove';

const insts = (lv: MoodLevel, bar = 1, lite = false) => new Set(barNotes(COURT_STYLES.venice, lv, bar, lite).map((n) => n.inst));
const count = (lv: MoodLevel, lite = false) => [0, 1, 2, 3].reduce((a, b) => a + barNotes(COURT_STYLES.venice, lv, b, lite).length, 0);

describe('courtGroove', () => {
  it('each level adds to the last: calm has no snare, groove the beat, build the hook and open hat, clutch the pad and riser', () => {
    expect(insts(0).has('snare')).toBe(false);
    expect([...insts(1)].sort()).toEqual(['bass', 'hat', 'keys', 'kick', 'snare']);
    expect(insts(2).has('ohat')).toBe(true); expect(insts(2, 1).has('lead')).toBe(true); expect(insts(2, 0).has('lead')).toBe(false);
    expect(insts(3, 3).has('pad')).toBe(true); expect(insts(3, 3).has('riser')).toBe(true);
    expect(count(0)).toBeLessThan(count(1)); expect(count(1)).toBeLessThan(count(2)); expect(count(2)).toBeLessThan(count(3));
  });
  it('the phone arrangement plays fewer notes at every level and drops the pad and the 16th hats', () => {
    for (const lv of [0, 1, 2, 3] as MoodLevel[]) expect(count(lv, true), `level ${lv}`).toBeLessThan(count(lv));
    expect(insts(3, 3, true).has('pad')).toBe(false);
    expect(barNotes(COURT_STYLES.venice, 3, 0, true).filter((n) => n.inst === 'hat').length).toBe(8);
    expect(barNotes(COURT_STYLES.venice, 3, 0, false).filter((n) => n.inst === 'hat').length).toBe(16);
  });
  it('every note sits inside the bar, has a velocity in 0..1, and the tuned parts carry an audible pitch', () => {
    for (const s of Object.values(COURT_STYLES)) for (const lv of [0, 1, 2, 3] as MoodLevel[]) for (let b = 0; b < 4; b++) {
      for (const n of barNotes(s, lv, b)) {
        expect(n.at16).toBeGreaterThanOrEqual(0); expect(n.at16).toBeLessThan(16);
        expect(n.vel).toBeGreaterThan(0); expect(n.vel).toBeLessThanOrEqual(1);
        if (['bass', 'keys', 'pad', 'lead'].includes(n.inst)) { expect(n.freq!).toBeGreaterThan(30); expect(n.freq!).toBeLessThan(2000); }
      }
    }
  });
  it('the harmony: four bars of chords, a degree step climbs the scale', () => {
    expect(chordDegrees(COURT_STYLES.venice, 4)).toEqual(chordDegrees(COURT_STYLES.venice, 0));
    expect(degreeHz(COURT_STYLES.venice, 7)).toBeCloseTo(110, 5);   // seven degrees up a seven-note scale is the octave
  });
  it('the stings: a win lifts to the major third with a crash, a loss falls to the minor; both are short', () => {
    const win = stingNotes(COURT_STYLES.venice, true), loss = stingNotes(COURT_STYLES.venice, false);
    expect(win.some((n) => n.inst === 'crash')).toBe(true); expect(loss.some((n) => n.inst === 'crash')).toBe(false);
    const ratio = (ns: typeof win) => { const k = ns.filter((n) => n.inst === 'keys').map((n) => n.freq!).sort((a, b) => a - b); return k[1] / k[0]; };
    expect(ratio(win)).toBeCloseTo(Math.pow(2, 4 / 12), 5);
    expect(ratio(loss)).toBeCloseTo(Math.pow(2, 3 / 12), 5);
    for (const n of [...win, ...loss]) expect(n.at16 + n.dur16).toBeLessThanOrEqual(16);
  });
  it('the swing moves only the off-16ths', () => {
    expect(swungAt16(1, 0.2)).toBeCloseTo(1.2); expect(swungAt16(2, 0.2)).toBe(2); expect(swungAt16(0.5, 0.2)).toBe(0.5);
  });
});
