// lane/fight-perf (owner 2026-12-17): the fights' phone switches. Off = exactly as before; on = each fight held to its mobileBudget.json
// row on the phone tier only. The rows themselves are never raised.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const knobs = new Map<string, number>();
vi.mock('@/lib/feel-panel/feel', () => ({ feel: (id: string, def: number) => knobs.get(id) ?? def }));

import { FIGHT_PHONE_CEILING, FIGHT_PHONE_STEADY_CAP, PARTICLE_BUDGET, PHONE_BURST_FLOOR, burstFloor, fitBurst, oneHitCeiling, particleBudget, phoneModeCeiling, phoneSteadyCap } from '../visual/ParticleBudget';
import { COMBAT_BARS2, COMBAT_ULTIMATES, combatBars2On, combatUltimatesOn } from './supers';
import { FIGHT_FAR_M, FIGHT_PHONE_TRIM, fightPhoneFar, fightPhoneSet, hordePhoneBodies, hordePhoneCrowd, fightPhonePlain, outOfView } from './fightPhone';

const md = (felTier: string, felModeId: string) => ({ metadata: { felTier, felModeId } });
const FIGHTS = ['showdown', 'duel', 'mixedcombat'] as const;
afterEach(() => knobs.clear());

describe('the fights particle ceilings (perf.fightPhoneFx)', () => {
  it('each ceiling is at or under its row, and the rows are the ones the owner set (not raised)', () => {
    const t = JSON.parse(readFileSync(join(__dirname, '..', 'config', 'mobileBudget.json'), 'utf8')) as { modes: Record<string, { budget: { particles: number } }> };
    expect([t.modes.showdown.budget.particles, t.modes.duel.budget.particles, t.modes.mixedcombat.budget.particles]).toEqual([23, 35, 0]);
    for (const m of FIGHTS) expect(FIGHT_PHONE_CEILING[m], m).toBeLessThanOrEqual(t.modes[m].budget.particles);
    // the steady streams' pins fit under each ceiling with room for a hit (the one-hit rule reserves them at capacity)
    for (const m of FIGHTS) {
      const pins = FIGHT_PHONE_STEADY_CAP[m];
      const reserved = (pins.petals ?? 0) + 2 * (pins.motes ?? 0);   // the dojo's petals, both fighters' auras
      expect(reserved, m).toBeLessThanOrEqual(FIGHT_PHONE_CEILING[m]);
    }
  });

  it('off (0, shipped on since measured): every fight keeps the tier budget, as before', () => {
    knobs.set('perf.fightPhoneFx', 0);
    for (const m of FIGHTS) {
      expect(phoneModeCeiling(md('mobile', m)), m).toBeNull();
      expect(particleBudget(md('mobile', m) as never), m).toBe(PARTICLE_BUDGET.mobile);
      expect(oneHitCeiling(md('mobile', m) as never), m).toBe(false);
      expect(phoneSteadyCap(md('mobile', m) as never, 'petals', 24), m).toBe(24);
    }
  });

  it('on: the ceilings, the pins and the one-hit rule on a phone; desktop and high untouched', () => {
    knobs.set('perf.fightPhoneFx', 1);
    for (const m of FIGHTS) {
      expect(particleBudget(md('mobile', m) as never), m).toBe(FIGHT_PHONE_CEILING[m]);
      expect(oneHitCeiling(md('mobile', m) as never), m).toBe(true);
      for (const t of ['desktop', 'high']) {
        expect(phoneModeCeiling(md(t, m)), `${m} ${t}`).toBeNull();
        expect(particleBudget(md(t, m) as never), `${m} ${t}`).toBe(PARTICLE_BUDGET[t as 'desktop' | 'high']);
      }
    }
    expect(phoneSteadyCap(md('mobile', 'showdown') as never, 'petals', 24)).toBe(0);
    expect(phoneSteadyCap(md('mobile', 'showdown') as never, 'motes', 40)).toBe(0);
    expect(phoneSteadyCap(md('mobile', 'duel') as never, 'motes', 40)).toBe(3);
    expect(phoneSteadyCap(md('mobile', 'mixedcombat') as never, 'motes', 40)).toBe(0);
    // CONTROL: the shipped ceilings (karate, Karate VS) are what they were
    expect(particleBudget(md('mobile', 'karate-vs') as never)).toBe(5);
    expect(oneHitCeiling(md('mobile', 'karate') as never)).toBe(false);
  });

  it('a row of 0 (Mixed Combat on a phone) has no burst floor: every burst fits to 0', () => {
    knobs.set('perf.fightPhoneFx', 1);
    const mc = md('mobile', 'mixedcombat');
    expect(burstFloor(mc as never)).toBe(0);
    expect(fitBurst(24, 0, particleBudget(mc as never), 1, burstFloor(mc as never))).toBe(0);
    expect(burstFloor(md('mobile', 'duel') as never)).toBe(PHONE_BURST_FLOOR);   // CONTROL: a ceiling above 0 keeps its floor of two
  });
});

describe('the set and the horde switches', () => {
  it('read the phone tier only', () => {
    knobs.set('perf.fightPhoneSet', 1); knobs.set('perf.hordePhoneBodies', 1); knobs.set('perf.fightPhonePlain', 1); knobs.set('perf.hordePhoneCrowd', 1); knobs.set('perf.fightPhoneFar', 1);
    for (const f of [fightPhoneSet, hordePhoneBodies, fightPhonePlain, hordePhoneCrowd, fightPhoneFar]) {
      expect(f(md('mobile', 'karate')), f.name).toBe(true);
      expect(f(md('desktop', 'karate')), f.name).toBe(false);
      expect(f(md('high', 'karate')), f.name).toBe(false);
    }
    knobs.clear(); for (const k of ['perf.fightPhoneSet', 'perf.hordePhoneBodies', 'perf.fightPhonePlain', 'perf.hordePhoneCrowd', 'perf.fightPhoneFar']) knobs.set(k, 0);
    for (const f of [fightPhoneSet, hordePhoneBodies, fightPhonePlain, hordePhoneCrowd, fightPhoneFar]) expect(f(md('mobile', 'karate')), f.name).toBe(false);
  });

  it('are wired where they act (source checks: the cage merge, the twin batcher and the fighters as shadow movers, the horde spawn)', () => {
    const src = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');
    expect(src('combat/arenaBuild.ts')).toMatch(/if \(fightPhoneSet\(scene\)\) \{\s*mergeWallSet\(wallPanels/);
    for (const m of ['ShowdownMode', 'DuelMode', 'MixedCombatMode']) {
      const s = src(`modes/${m}.ts`);
      expect(s, m).toMatch(/setBatchDrop = mountFightSetBatcher\(ctx\.scene(, \{ far: false \})?\);/);
      expect(s, m).toContain('setBatchDrop?.(); setBatchDrop = null;');
      expect(s, m).toMatch(/markFightersMovers\(ctx\.scene, \[player\?\.root, rival\?\.root/);
    }
    const horde = src('modes/KarateEndlessMode.ts');
    expect(horde).toContain("...(hordePhoneBodies(ctx.scene) ? { phoneLod: true } : {}),");
    expect(horde).toContain('accessories: !hordePhonePlain(ctx.scene),');
    expect(horde).toContain('mountFightSetBatcher(ctx.scene, { horde: true })');
    // no feel number moved: the horde's phone live cap is still the shipped 10
    expect(src('core/HundredPacing.ts')).toMatch(/HORDE_LIVE_CAP_MOBILE = 10\b/);
  });

  it('the far cut keeps the dojo pavilion, the pines and the banners (all inside FIGHT_FAR_M) and the Duel opts out', () => {
    const src = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');
    const props = src('visual/venuePropSets.ts');
    expect(props).toContain("model: 'dojo', at: [0, 0, -18]");   // 18 m: drawn
    expect(FIGHT_FAR_M).toBeGreaterThan(Math.hypot(0, 18));
    expect(FIGHT_FAR_M).toBeGreaterThan(16);   // the pine ring
    expect(FIGHT_FAR_M).toBeLessThan(30);      // the back tree line (30 m) and wall line (34 m) go
    expect(src('modes/DuelMode.ts')).toContain('mountFightSetBatcher(ctx.scene, { far: false })');
    const batch = src('combat/fightSetBatch.ts');
    expect(batch).toContain('mesh.layerMask = 0');            // hidden from the camera, never disabled (a disabled static re-bakes the shadow map)
    expect(batch).not.toMatch(/mesh\.setEnabled\(false\)/);
    expect(FIGHT_PHONE_TRIM).toEqual(['rock_smallFlatA', 'rock_smallG', 'tree', 'tree_pineRoundA']);   // the apron stones, the two lone side trees
    for (const t of FIGHT_PHONE_TRIM) expect(props).toContain(`model: '${t}'`);
    expect(props).toContain("...ring('nature', 'tree_pineRoundB', 16");   // the pine ring is another model: it stays
  });

  it('the trim names a model exactly: tree does not take the pines', async () => {
    const { farScenery } = await import('./fightSetBatch');
    const mk = (name: string, x: number, z: number) => {
      const m = { name, layerMask: 0x0fffffff, hasThinInstances: true, thinInstanceCount: 1, isEnabled: () => true, _thinInstanceDataStorage: { matrixData: new Float32Array(16) } };
      m._thinInstanceDataStorage.matrixData[12] = x; m._thinInstanceDataStorage.matrixData[14] = z; return m;
    };
    const meshes = [mk('tree', -11, -8), mk('tree_pineRoundB_primitive0', 16, 0), mk('tree_pineRoundA_primitive1', 11, -9), mk('tree_default_primitive0', 0, -30), mk('dojo_primitive0', 0, -18), mk('__felThin_x', 0, -40)];
    expect(farScenery({ meshes } as never, FIGHT_FAR_M, FIGHT_PHONE_TRIM)).toBe(3);
    expect(meshes.map((m) => m.layerMask === 0)).toEqual([true, false, true, true, false, false]);
    expect(farScenery({ meshes } as never, FIGHT_FAR_M, FIGHT_PHONE_TRIM)).toBe(0);   // idempotent
  });
});

describe('the battle royale on a phone: a rival nobody can see is not drawn (outOfView)', () => {
  const left = [{ normal: { x: 1, y: 0, z: 0 }, d: 0 }];   // sees x > 0
  it('in view, or within the room the camera may turn into, is drawn; behind it is not', () => {
    expect([3, -1, -4].map((x) => outOfView(left, { x, y: 0, z: 0 }, 10))).toEqual([false, false, true]);
    expect(outOfView(left, { x: -4, y: 0, z: 0 }, 40)).toBe(false);   // far off, a small turn brings it in
    expect(outOfView([], { x: -99, y: 0, z: 0 }, 1)).toBe(false);
  });
});

describe('a breakable is never scenery to the phone shadow map', () => {   // lane/fight-b: measured 121 draws on a row of 99 as Showdown's gate broke
  it('Showdown marks its gate a mover as it is built', () => {
    const src = readFileSync(join(process.cwd(), 'lib/babylon/modes/ShowdownMode.ts'), 'utf8');
    const at = src.indexOf("CreateBox('shatter_gate'"); expect(at).toBeGreaterThan(0);
    expect(src.slice(at, at + 1200)).toContain('markFightersMovers(ctx.scene, [wallMesh])');
  });
});

describe('the per-mode supers gate (supers.ts COMBAT_SUPERS_BY_MODE)', () => {
  it('ships the bars and the supers in every fight whose phone row held with them; the battle royale waits; the global switches stay 0', () => {
    expect([COMBAT_BARS2, COMBAT_ULTIMATES]).toEqual([0, 0]);
    for (const m of ['duel', 'mixedcombat', 'showdown', 'karate_vs', 'karate', 'adventure'] as const) expect([combatBars2On(m), combatUltimatesOn(m)], m).toEqual([true, true]);   // lane/fight-b: + the last four
    for (const m of ['adventure_br'] as const) expect([combatBars2On(m), combatUltimatesOn(m)], m).toEqual([false, false]);
    expect([combatBars2On(), combatUltimatesOn()]).toEqual([false, false]);   // a reader that names no mode: the global switch alone
  });
  it('a mode knob at 0 hands the mode back to the global switches; the global switches at 1 still turn every mode on', () => {
    knobs.set('combat.supersDuel', 0);
    expect([combatBars2On('duel'), combatUltimatesOn('duel'), combatBars2On('mixedcombat')]).toEqual([false, false, true]);
    knobs.set('combat.bars2', 1); knobs.set('combat.ultimates', 1);
    expect([combatBars2On('duel'), combatUltimatesOn('showdown'), combatBars2On()]).toEqual([true, true, true]);
  });
  it('the Duel and Mixed Combat pass their mode to every reader (the mode file and its page)', () => {
    const src = (f: string) => readFileSync(join(process.cwd(), f), 'utf8');
    expect(src('lib/babylon/modes/DuelMode.ts')).toMatch(/combatUltimatesOn\('duel'\)/);
    expect(src('lib/babylon/modes/MixedCombatMode.ts')).toMatch(/combatUltimatesOn\('mixedcombat'\)/);
    expect(src('components/games/duel-babylon.tsx')).toMatch(/combatBars2On\('duel'\)/);
    expect(src('components/games/mixedcombat-babylon.tsx')).toMatch(/combatBars2On\('mixedcombat'\)/);
  });
});
