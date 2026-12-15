// lane/variety-presentation (2026-12-08): the NPC builds, pieces and shoes — deterministic, varied across a team, inside the ranges that
// keep the sleeves on the skin and the reach frozen, and never the player's.
import { describe, expect, it } from 'vitest';
import {
  BUILDS, BUILD_JITTER, HANDS_FEET_JITTER, LIMB_GIRTH_MAX, SHOE_NEUTRALS, VARIETY_MODES,
  buildFor, extraPieceFor, extraToneFor, npcShapeFor, shoesFor, tierAllows,
} from './npcVariety';
import { GIRTH_RANGE, PROPORTION_RANGES } from '../../creator/look/doc';
import { effectiveShape } from '../../creator/look/shape';
import { ACCESSORY_IDS, RETIRED_ACCESSORIES } from './accessories';

const keys = (n: number, p = '#22d3ee@') => Array.from({ length: n }, (_, i) => `${p}${(i * 1.7 - 4).toFixed(1)},${(i % 3).toFixed(1)}`);

describe('npcVariety: builds', () => {
  it('the same key always deals the same build and shape', () => {
    for (const k of keys(20)) {
      expect(buildFor(k)).toBe(buildFor(k));
      expect(npcShapeFor(k)).toEqual(npcShapeFor(k));
    }
  });

  it('a court of bodies is not one body: the 3v3\'s five spots and 40 keys spread across the builds', () => {
    // the 3v3's own five roster seeds (ThreeVThreeMode spawnBody: `${tint}@x,z`)
    const five = ['#22d3ee@-4.8,5.8', '#22d3ee@4.8,5.8', '#ff2d78@-4.5,-0.8', '#ff2d78@0.0,-1.9', '#ff2d78@4.5,-3.0'];
    const shapes = five.map((k) => JSON.stringify(npcShapeFor(k)));
    expect(new Set(shapes).size).toBe(5);   // five different bodies (jitter alone separates two of one build)
    const names = new Set(keys(40).map((k) => buildFor(k).name));
    expect(names.size).toBeGreaterThanOrEqual(5);
  });

  it('every bulk is inside the Creator\'s range; the limbs stay under the sleeves\' ease', () => {
    for (const k of keys(80)) {
      const s = npcShapeFor(k);
      for (const [seg, v] of Object.entries(s.girth)) {
        expect(v, `${k} ${seg}`).toBeGreaterThanOrEqual(GIRTH_RANGE[0]);
        expect(v, `${k} ${seg}`).toBeLessThanOrEqual(GIRTH_RANGE[1]);
        if (['upperArms', 'forearms', 'thighs', 'calves'].includes(seg)) expect(v, `${k} ${seg}`).toBeLessThanOrEqual(LIMB_GIRTH_MAX);
      }
      expect(s.girth.head).toBeUndefined();   // the head is never bulked (the face rig, the brows, the hair fit it)
      for (const hf of ['hands', 'feet'] as const) {
        expect(Math.abs(s.body[hf]! - 1)).toBeLessThanOrEqual(HANDS_FEET_JITTER + 1e-9);
        expect(s.body[hf]!).toBeGreaterThanOrEqual(PROPORTION_RANGES[hf][0]);
      }
      expect(s.body.head).toBeUndefined(); expect(s.body.neck).toBeUndefined();   // no bone the face or a hit reads is moved
    }
    expect(LIMB_GIRTH_MAX).toBeLessThanOrEqual(1.08);
    expect(BUILD_JITTER).toBeLessThan(0.05);
  });

  it('a body with a chain keeps its chest as modelled (the chain hangs at a fixed offset)', () => {
    let bigger = 0;
    for (const k of keys(80)) {
      const free = npcShapeFor(k).girth.chest!, chained = npcShapeFor(k, ['chain']).girth.chest!;
      expect(chained).toBeLessThanOrEqual(1);
      if (free > 1) bigger++;
    }
    expect(bigger).toBeGreaterThan(0);   // the control: some chests ARE bigger without a chain
  });

  it('REACH-FREEZE: on the 1v1 / 3v3 / Dunk / 3-Point courts the frame keys (height, shoulders) are exactly 1; casual places vary them', () => {
    const tall = keys(80).map((k) => npcShapeFor(k)).find((s) => s.body.legs !== 1)!;
    expect(tall).toBeTruthy();
    for (const modeId of ['onevone', 'threevthree', 'dunk', 'threepoint']) {
      const e = effectiveShape({ body: tall.body, girth: tall.girth }, { modeId });
      expect([e.body.legs, e.body.torso, e.body.shoulders], modeId).toEqual([1, 1, 1]);
      expect(e.girth.chest).toBe(tall.girth.chest);   // bulk moves no bone: it applies on every court
    }
    expect(effectiveShape({ body: tall.body, girth: tall.girth }, { modeId: 'venice' }).body.legs).toBe(tall.body.legs);
    expect(effectiveShape({ body: tall.body, girth: tall.girth }, { modeId: 'venice', ranked: true }).body.legs).toBe(1);
  });

  it('the builds are dealt by weight and every build is reachable', () => {
    const tally = new Map<string, number>();
    for (let i = 0; i < 2000; i++) { const n = buildFor(`k${i}`).name; tally.set(n, (tally.get(n) ?? 0) + 1); }
    for (const b of BUILDS) expect(tally.get(b.name) ?? 0, b.name).toBeGreaterThan(0);
    expect(tally.get('athletic')!).toBeGreaterThan(tally.get('heavy')!);
  });
});

describe('npcVariety: the extra piece and the shoes', () => {
  it('never a piece the body already wears, never two head bands, never a knee sleeve with a leg sleeve; only known pieces', () => {
    let dealt = 0;
    for (const k of keys(200)) {
      for (const worn of [[], ['headband'], ['armsleeve', 'legsleeve'], ['armband'], ['wideband']] as const) {
        const x = extraPieceFor(k, worn);
        if (!x) continue;
        dealt++;
        expect(worn as readonly string[]).not.toContain(x);
        expect(ACCESSORY_IDS).toContain(x);
        expect(RETIRED_ACCESSORIES).not.toContain(x);
        if (x === 'wideband') expect(worn as readonly string[]).not.toContain('headband');
        if (x === 'kneesleeve') expect(worn as readonly string[]).not.toContain('legsleeve');
      }
    }
    expect(dealt).toBeGreaterThan(100);   // the control: pieces ARE dealt
    expect(extraPieceFor('k1', [])).toBe(extraPieceFor('k1', []));
  });

  it('a piece is white, black or the accent; shoes one of the neutrals or the fit\'s, and a team does not share one pair', () => {
    for (const k of keys(30)) {
      expect(['#ECEBE6', '#141518', '#123456']).toContain(extraToneFor(k, '#123456'));
      expect([...SHOE_NEUTRALS, '#ABCDEF']).toContain(shoesFor(k, '#ABCDEF'));
    }
    const team = ['#22d3ee@-4.8,5.8', '#22d3ee@4.8,5.8', '#ff2d78@-4.5,-0.8', '#ff2d78@0.0,-1.9', '#ff2d78@4.5,-3.0'];
    expect(new Set(team.map((k) => shoesFor(k, '#F2EEE6'))).size).toBeGreaterThan(1);
  });

  it('tiers: 0 off everywhere, 1 desktop and TV, 2 and phones', () => {
    expect([tierAllows(0, 'desktop'), tierAllows(0, 'mobile')]).toEqual([false, false]);
    expect([tierAllows(1, 'desktop'), tierAllows(1, 'high'), tierAllows(1, 'mobile')]).toEqual([true, true, false]);
    expect([tierAllows(2, 'desktop'), tierAllows(2, 'mobile')]).toEqual([true, true]);
  });

  it('only the basketball courts take it', () => {
    expect(VARIETY_MODES.has('threevthree') && VARIETY_MODES.has('onevone')).toBe(true);
    expect(VARIETY_MODES.has('karate')).toBe(false);
  });
});
