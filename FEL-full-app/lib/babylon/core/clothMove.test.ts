import { readFileSync } from 'node:fs';
import { Bone, MeshBuilder, NullEngine, PBRMaterial, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import { CLOTH_MOVE_ON, CLOTH_SLEEVE, ClothSwayPlugin, clothMoveOn, lag3, middles, mountClothSway, sleeveBand, stepLag3, unitsPerMetre } from './clothSway';
import { foldsOn } from './clothFolds';
import { parseGarmentSet } from './kitGarmentSet';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';

const set = (who: string, tier: string) => { const b = readFileSync(`public/models/kits/sets/fel-kit-${who}.tailored${tier}.glb`); return parseGarmentSet(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); };
describe('the hems and sleeves of the sewn clothes trail the body (clothSway, art.clothMove)', () => {
  it('ships on (the owner, 2026-12-29), but never in the two dunk contests, Karate Endless or the Physics Arena, whatever the switch says', () => {
    expect(CLOTH_MOVE_ON).toBe(1); const held = ['dunk', 'dunkduel', 'karate', 'physics_arena', 'physics_arena_3v3'];
    for (const v of [null, 1]) { if (v !== null) { setFeelUser(true); setFeelSession(null); setFeelOverride('art.clothMove', v); } for (const m of held) expect(clothMoveOn(m), m).toBe(false); for (const m of ['onevone', 'threevthree', 'karate-vs', 'city', null]) expect(clothMoveOn(m), String(m)).toBe(true); }
    resetFeelForTests();
    // the whole mount, on one shirt of the tailor: nothing is put on its cloth in a held mode
    for (const m of [...held, 'onevone']) { const scene = new Scene(new NullEngine()); scene.metadata = { felModeId: m }; const hips = new TransformNode('Hips', scene), sk = new Skeleton('s', 's', scene), bone = new Bone('Hips', sk); bone.linkTransformNode(hips);
      const top = MeshBuilder.CreateBox('Kit_tops_top_lab', {}, scene); top.material = new PBRMaterial('jersey.top_lab', scene); top.metadata = { felTailored: { cloth: 'tee', side: 1 } }; const h = mountClothSway(scene, sk, [top]); expect(h === null, m).toBe(m !== 'onevone'); h?.dispose(); scene.dispose(); }
  });
  it('a sleeve lags against its arm, never past its limit, swings past once and comes to rest', () => {
    const s = lag3(); for (let i = 0; i < 60; i++) stepLag3(s, [0, 3, 0], 1 / 60);
    expect(s.p[1]).toBeCloseTo(-3 * CLOTH_SLEEVE.gain, 3); expect(s.p[0]).toBe(0);
    for (let i = 0; i < 60; i++) stepLag3(s, [40, 0, 0], 1 / 60); expect(Math.hypot(...s.p)).toBeCloseTo(CLOTH_SLEEVE.max, 3);
    let past = 0; for (let i = 0; i < 90; i++) { stepLag3(s, [0, 0, 0], 1 / 60); past = Math.max(past, s.p[0]); } expect(past).toBeGreaterThan(0); expect(past).toBeLessThan(CLOTH_SLEEVE.max * 0.2); expect(Math.hypot(...s.p)).toBeLessThan(1e-4);
    for (let i = 0; i < 20; i++) stepLag3(s, [500, -300, 200], 0.1); expect(Math.hypot(...s.p)).toBeLessThanOrEqual(CLOTH_SLEEVE.max * 1.5 + 1e-9);   // a body put somewhere else, a hitch
  });
  for (const who of ['male', 'female']) for (const tier of ['', '.mobile']) it(`knows a metre from the threads, and which shirt has sleeves: ${who}${tier}`, () => {
    for (const g of set(who, tier)) {
      const unit = unitsPerMetre(g.positions, g.uv!, g.indices, g.tailored!.side); const true_ = g.slot === 'shorts' ? 5.92 : who === 'male' ? 2.98 : 2.22; expect(Math.abs(unit / true_ - 1)).toBeLessThan(0.05);   // what the body files' own bind matrices say (scripts/avatar/tailor/arms.py packed)
      if (g.slot !== 'tops') continue;
      const reach = g.positions.reduce((a, v, i) => (i % 3 === 0 ? Math.max(a, Math.abs(v)) : a), 0), band = sleeveBand(reach, unit);
      if (g.tailored!.cloth === 'jersey') expect(band).toBeNull(); else { expect(band!.start / unit).toBeGreaterThan(CLOTH_SLEEVE.shoulder); expect(band!.start + band!.width).toBeCloseTo(reach); }
    }
  });
  it('swings away from the middle of the trunk, a leg or an arm, so a lining goes with its outside', () => {
    expect(middles([-2, 0, 1, 2, 0, 3, 0, 5, 9], 1, false, 99)).toEqual([0, 2, 0, 0]);
    expect(middles([1, 0, 0, 3, 0, 2, -1, 0, 0, -3, 0, 2], 1, true, 99)).toEqual([2, 1, 0, 0]);
    expect(middles([5, 4, 1, 5, 6, 3, -5, 4, 1], 1, false, 4)).toEqual([0, 0, 5, 2]);
  });
  it('shares a material with the folds, and a clone of it does not throw (an unregistered plugin broke 1v1 once)', () => {
    const scene = new Scene(new NullEngine()), mat = new PBRMaterial('jersey.top_lab', scene); foldsOn(mat, 'tee', 1, null); const p = new ClothSwayPlugin(mat); p.sleeveWidth = 0.3; p.isEnabled = true;
    const d: Record<string, unknown> = {}; p.prepareDefines(d); expect(d).toEqual({ FEL_CLOTH_SWAY: true, FEL_CLOTH_SLEEVE: true, FEL_CLOTH_MIDDLE: false });
    expect(mat.clone('b')!.pluginManager?.getPlugin('FELClothSway')).toBeInstanceOf(ClothSwayPlugin);
    p.sleeveWidth = 0; p.prepareDefines(d); expect(d.FEL_CLOTH_SLEEVE).toBe(false);
  });
});
