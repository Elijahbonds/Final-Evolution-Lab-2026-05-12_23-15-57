// QUALITY PASS 30 (wave 8 loose ends of passes 16 and 17; no new switch, no new knob): the ring drawn in the scene
// (advWin.ringOut), the tally of how the fights ended (advWin.result), and the element weakness of an aura (advWin.shield and
// advSkills.trees together). Headless: the sim on the test arena, the view on a NullEngine scene. Nothing here is a look at a
// screen: how the ring reads on the ground, or whether the weakness is fair, is not claimed by these tests.
import { afterEach, describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Scene, StandardMaterial, Vector3 } from '@babylonjs/core';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { ELEMENT_STRONG, ELEMENT_WEAK, ELEMENTS, elementMultiplier, type AdventureActor } from '../contracts';
import { ADV_SKILL_TREES } from '../skills/switches';
import { createCombatSystem, type CombatSystem } from './index';
import { createArena, makeActor, type Arena } from './testArena';
import { applyHit, makeHitSpec, resetHitSpec, type HitSpec } from './damage';
import { fightStateOf } from './fightState';
import { EMPTY_FIGHT_ENDS, FIGHT_END_CARD_WORDS, FightEndsStore, fightEndRows, fightEndTotal, fightEnds } from './fightEnds';
import { YARD_BOSS_RING, ringsFor } from './rings';
import { RING_LINE, bindCombatView, ringDrawCalls } from './view';
import {
  RING, SHIELD, WIN_RESULT, WIN_RING_OUT, WIN_SHIELD, auraWeakness, winStateOf, type FightResult, type RingDef,
} from './winConditions';

const knobs = (over: Record<string, number>): void => {
  setFeelUser(true); setFeelSession(null);
  for (const [id, v] of Object.entries(over)) expect(setFeelOverride(id, v), id).not.toBeNull();   // null = the knob is not registered
};
afterEach(() => { resetFeelForTests(); fightEnds.reset(); });

const run = (c: CombatSystem) => ({ aiInputs: [c.aiInputs], moveLockOf: c.moveLockOf, takeWarp: c.takeWarp });
const RING5: RingDef = { id: 'test.ring', shape: { kind: 'disc', x: 0, z: 0, r: 5 }, foes: 'all', player: true, restart: { x: 0, y: 0, z: 0 } };
const BOX: RingDef = { id: 'test.box', shape: { kind: 'box', minX: -4, maxX: 4, minZ: 10, maxZ: 16 }, foes: 'all', player: false, restart: { x: 0, y: 2, z: 13 } };

function scene(): Scene {
  const s = new Scene(new NullEngine());
  new FreeCamera('c', new Vector3(0, 2, -6), s);
  return s;
}
function dummy(ar: Arena, id: string, x: number, z: number, o: { hp?: number; aura?: number; element?: AdventureActor['stats']['element'] } = {}): AdventureActor {
  const a = ar.add(makeActor(id, { x, z }, { kind: 'monster', team: -1, hp: o.hp ?? 400, poise: 100_000, facingYaw: Math.PI, element: o.element ?? null }));
  const fs = fightStateOf(a);
  fs.winFoe = true;
  if (o.aura) { fs.shieldMax = o.aura; fs.shield = o.aura; }
  return a;
}
const spec = makeHitSpec();
function hit(ar: Arena, from: AdventureActor | null, to: AdventureActor, o: Partial<HitSpec> = {}) {
  resetHitSpec(spec);
  Object.assign(spec, { base: 10, via: 'test', fromX: from ? from.pos.x : to.pos.x, fromZ: from ? from.pos.z : to.pos.z - 1 }, o);
  return applyHit(ar.bus, ar.tSec, from, to, spec);
}
/** A ring fight on a scene: the player in the middle, a foe just inside the north edge, the view mounted, the arrival protection run out. */
function ringScene(rings: readonly RingDef[], foeZ = 4.5) {
  const sc = scene();
  const ar = createArena(), c = createCombatSystem();
  c.setRings(rings);
  const me = ar.add(makeActor('me', { x: 0, z: 0 }));
  const foe = dummy(ar, 'foe', 0, foeZ);
  const meshesBefore = sc.meshes.length, matsBefore = sc.materials.length;
  const view = bindCombatView({ scene: sc, bus: ar.bus, combat: c, actors: ar.actors, localPlayerId: 'me', burst: () => {} });
  ar.step([c], Math.ceil(RING.spawnSafeSec * 60) + 2, run(c));
  view.sync();
  const bands = () => sc.meshes.filter((m) => m.name.startsWith('adv_ring_'));
  return { sc, ar, c, me, foe, view, bands, meshesBefore, matsBefore };
}
const shove = (ar: Arena, from: AdventureActor, to: AdventureActor) => hit(ar, from, to, { base: 0.001, knockbackM: 3, staggerSec: 0.5 });

describe('wave 8: the ring is drawn (advWin.ringOut)', () => {
  it('the switches this pass reads still ship 0, and it adds no knob of its own', () => {
    expect([WIN_RING_OUT, WIN_RESULT, WIN_SHIELD, ADV_SKILL_TREES]).toEqual([0, 0, 0, 0]);
  });

  it('switch off: a view over an arena with a ring builds exactly the meshes and materials it built before', () => {
    const plain = (() => {
      const sc = scene(); const ar = createArena(), c = createCombatSystem();
      ar.add(makeActor('me', { x: 0, z: 0 }));
      const view = bindCombatView({ scene: sc, bus: ar.bus, combat: c, actors: ar.actors, localPlayerId: 'me', burst: () => {} });
      ar.step([c], 5, run(c)); view.sync();
      const out = { meshes: sc.meshes.map((m) => m.name).sort(), mats: sc.materials.map((m) => m.name).sort() };
      view.dispose(); sc.dispose();
      return out;
    })();
    const s = ringScene([RING5]);
    // (the foe is a sim body: the view draws nothing for it at rest)
    expect(s.sc.meshes.map((m) => m.name).sort()).toEqual(plain.meshes);
    expect(s.sc.materials.map((m) => m.name).sort()).toEqual(plain.mats);
    expect(s.bands()).toHaveLength(0);
    expect(s.sc.getMaterialByName('adv_ring_edge')).toBeNull();
    // and a foe teetering changes nothing either (there is no ring step with the switch off)
    shove(s.ar, s.me, s.foe); s.ar.step([s.c], 8, run(s.c)); s.view.sync();
    expect(s.bands()).toHaveLength(0);
    s.view.dispose();
    expect(s.sc.meshes.length).toBe(s.meshesBefore);
    s.sc.dispose();
  });

  it('switch on, an arena with no ring (every story arena, the Battle Royale): no mesh and no material', () => {
    knobs({ 'advWin.ringOut': 1 });
    const s = ringScene([]);
    expect(s.bands()).toHaveLength(0);
    expect(s.sc.getMaterialByName('adv_ring_edge')).toBeNull();
    expect(ringsFor('w1')).toHaveLength(0);
    expect(ringsFor('hub')).toHaveLength(0);
    s.view.dispose(); s.sc.dispose();
  });

  it('switch on, a ring: ONE flat band on the ring floor, one unlit material with no texture, its outer side on the real edge', () => {
    const offScene = ringScene([RING5]);
    const offMeshes = offScene.sc.meshes.length, offMats = offScene.sc.materials.length;
    offScene.view.dispose();
    const offLeft = offScene.sc.materials.map((m) => m.name).sort();   // what a disposed view leaves today (nothing of the ring's may join it)
    offScene.sc.dispose();
    knobs({ 'advWin.ringOut': 1 });
    const s = ringScene([RING5]);
    const bands = s.bands();
    expect(bands.map((m) => m.name)).toEqual(['adv_ring_test.ring']);
    expect(ringDrawCalls([RING5])).toBe(1);
    const band = bands[0];
    expect(band.isEnabled()).toBe(true);
    expect(band.isPickable).toBe(false);
    expect(band.subMeshes).toHaveLength(1);                       // one draw call
    expect(band.getTotalIndices() / 3).toBe(RING_LINE.segments * 2);
    expect(band.position.y).toBeCloseTo(RING5.restart.y + RING_LINE.liftM, 9);
    // every vertex is flat, and lies between the inner side and the real edge
    const pos = band.getVerticesData('position')!;
    let far = 0, near = Infinity;
    for (let i = 0; i < pos.length; i += 3) {
      expect(pos[i + 1]).toBe(0);
      const d = Math.hypot(pos[i], pos[i + 2]);
      far = Math.max(far, d); near = Math.min(near, d);
    }
    expect(far).toBeCloseTo(5, 6);
    expect(near).toBeCloseTo(5 - RING_LINE.widthM, 6);
    // the material: one, unlit, no texture, and the only thing the ring adds besides its mesh
    const mat = band.material as StandardMaterial;
    expect(mat.name).toBe('adv_ring_edge');
    expect(mat.disableLighting).toBe(true);
    expect(mat.getActiveTextures()).toHaveLength(0);
    expect(mat.emissiveColor.toHexString().toLowerCase()).toBe(RING_LINE.color);
    expect(mat.alpha).toBe(RING_LINE.alpha);
    expect(band.visibility).toBe(RING_LINE.calmVisibility);
    expect(s.sc.meshes.length).toBe(offMeshes + 1);                // all the ring adds to the scene: one mesh
    expect(s.sc.materials.length).toBe(offMats + 1);               // and one material
    expect(s.sc.materials.filter((m) => m.name.startsWith('adv_ring')).length).toBe(1);
    s.view.dispose();
    expect(s.sc.meshes.length).toBe(s.meshesBefore);
    expect(s.sc.materials.map((m) => m.name).sort()).toEqual(offLeft);
    s.sc.dispose();
  });

  it('the yard boss ring and a box ring: one band each, sharing the one material', () => {
    knobs({ 'advWin.ringOut': 1 });
    const s = ringScene([YARD_BOSS_RING, BOX]);
    const bands = s.bands();
    expect(bands.map((m) => m.name).sort()).toEqual(['adv_ring_test.box', 'adv_ring_yard.boss']);
    expect(ringDrawCalls([YARD_BOSS_RING, BOX])).toBe(2);
    expect(new Set(bands.map((m) => m.material)).size).toBe(1);
    const box = bands.find((m) => m.name === 'adv_ring_test.box')!;
    expect(box.position.y).toBeCloseTo(2 + RING_LINE.liftM, 9);
    expect(box.getTotalIndices() / 3).toBe(8);
    const pos = box.getVerticesData('position')!;
    const xs: number[] = [], zs: number[] = [];
    for (let i = 0; i < pos.length; i += 3) { xs.push(pos[i]); zs.push(pos[i + 2]); }
    expect([Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]).toEqual([-4, 4, 10, 16]);
    // the yard ring is the size the data says
    const yard = bands.find((m) => m.name === 'adv_ring_yard.boss')!;
    const yp = yard.getVerticesData('position')!;
    let far = 0;
    for (let i = 0; i < yp.length; i += 3) far = Math.max(far, Math.hypot(yp[i] - 0, yp[i + 2] - 224));
    expect(far).toBeCloseTo(18, 6);
    s.view.dispose(); s.sc.dispose();
  });

  it('a fighter teetering on the edge turns the edge the warning colour, and it goes back when they recover', () => {
    knobs({ 'advWin.ringOut': 1 });
    const s = ringScene([RING5]);
    const band = s.bands()[0], mat = band.material as StandardMaterial;
    const fs = fightStateOf(s.foe);
    shove(s.ar, s.me, s.foe); s.ar.step([s.c], 8, run(s.c)); s.view.sync();
    expect(fs.teeterSec).toBeGreaterThan(0);
    expect(mat.emissiveColor.toHexString().toLowerCase()).toBe(RING_LINE.edgeColor);
    expect(mat.alpha).toBe(RING_LINE.edgeAlpha);
    expect(band.visibility).toBe(1);
    s.ar.step([s.c], 120, run(s.c)); s.view.sync();
    expect(fs.teeterSec).toBe(0);
    expect(mat.emissiveColor.toHexString().toLowerCase()).toBe(RING_LINE.color);
    expect(mat.alpha).toBe(RING_LINE.alpha);
    expect(band.visibility).toBe(RING_LINE.calmVisibility);
    s.view.dispose(); s.sc.dispose();
  });

  it('rings handed over after the view mounted are drawn, and a change of rings replaces the bands without a leak', () => {
    knobs({ 'advWin.ringOut': 1 });
    const s = ringScene([]);
    expect(s.bands()).toHaveLength(0);
    s.c.setRings([RING5]); s.ar.step([s.c], 1, run(s.c)); s.view.sync();
    expect(s.bands().map((m) => m.name)).toEqual(['adv_ring_test.ring']);
    const n = s.sc.meshes.length;
    s.c.setRings([BOX]); s.ar.step([s.c], 1, run(s.c)); s.view.sync();
    expect(s.bands().map((m) => m.name)).toEqual(['adv_ring_test.box']);
    expect(s.sc.meshes.length).toBe(n);
    for (let k = 0; k < 30; k++) s.view.sync();
    expect(s.sc.meshes.length).toBe(n);                            // nothing is rebuilt while the rings stay the same
    s.view.dispose();
    expect(s.sc.meshes.length).toBe(s.meshesBefore);
    s.sc.dispose();
  });
});

describe('wave 8: how the fights ended (advWin.result), for a card', () => {
  const rec = (o: Partial<FightResult>): FightResult => ({ id: 'foe', how: 'restored', by: 'me', at: 1, to: 'win', ...o });
  const side = { playerId: 'me', partnerId: 'pal' };

  it('the store counts the player side\'s ends by how, the player\'s own restarts, and nothing else', () => {
    const st = new FightEndsStore();
    expect(st.getSnapshot()).toBe(EMPTY_FIGHT_ENDS);
    let heard = 0;
    const off = st.subscribe(() => { heard++; });
    st.note(rec({}), side);
    st.note(rec({ how: 'ringOut' }), side);
    st.note(rec({ how: 'postureFinish', by: 'pal' }), side);
    st.note(rec({ how: 'restored', by: 'pal' }), side);
    st.note(rec({ id: 'me', how: 'ringOut', by: 'foe', to: 'restart' }), side);
    expect(st.getSnapshot()).toEqual({ restored: 2, ringOut: 1, postureFinish: 1, restarts: 1 });
    expect(heard).toBe(5);
    // not the player's: another fighter's win, the world's, the player's own fall, a partner's fall, a foe's restart
    const before = st.getSnapshot();
    st.note(rec({ by: 'rival' }), side);
    st.note(rec({ by: null }), side);
    st.note(rec({ id: 'me', by: 'foe' }), side);
    st.note(rec({ id: 'pal', by: 'me' }), side);
    st.note(rec({ id: 'foe', to: 'restart' }), side);
    expect(st.getSnapshot()).toBe(before);
    expect(heard).toBe(5);
    expect(fightEndTotal(st.getSnapshot())).toBe(5);
    st.reset();
    expect(st.getSnapshot()).toBe(EMPTY_FIGHT_ENDS);
    expect(heard).toBe(6);
    st.reset();                                                    // nothing to clear: nothing said
    expect(heard).toBe(6);
    off();
  });

  it('the card rows: only the ends that happened, in a fixed order, in plain words', () => {
    expect(fightEndRows(EMPTY_FIGHT_ENDS)).toEqual([]);
    expect(fightEndRows({ restored: 3, ringOut: 0, postureFinish: 2, restarts: 1 }).map((r) => [r.key, r.words, r.count])).toEqual([
      ['restored', 'Restored', 3],
      ['postureFinish', 'Posture finish', 2],
      ['restarts', 'You were pushed out of the ring and the round started again', 1],
    ]);
    expect(FIGHT_END_CARD_WORDS.ringOut).toBe('Out of the ring');
    // kid-safe words: a foe is restored, never anything else
    for (const w of [...Object.values(FIGHT_END_CARD_WORDS)]) expect(w).not.toMatch(/kill|dead|die|destroy|defeat|slain|beat/i);
  });

  it('switch off: a foe cleared with the view mounted writes no record and the page tally stays the one empty object', () => {
    const s = ringScene([]);
    for (let k = 0; k < 40 && s.foe.stats.hp.cur > 0; k++) hit(s.ar, s.me, s.foe, { base: 100_000 });
    expect(s.foe.stats.hp.cur).toBe(0);
    expect(winStateOf(s.ar.bus).total).toBe(0);
    expect(fightEnds.getSnapshot()).toBe(EMPTY_FIGHT_ENDS);
    s.view.dispose(); s.sc.dispose();
  });

  it('switch on: the view feeds the page tally from the win record, a ring-out and a restored foe each counted once', () => {
    knobs({ 'advWin.result': 1, 'advWin.ringOut': 1 });
    const s = ringScene([RING5]);
    const second = dummy(s.ar, 'second', 1, 1, { hp: 50 });
    shove(s.ar, s.me, s.foe); s.ar.step([s.c], 8, run(s.c));
    shove(s.ar, s.me, s.foe); s.ar.step([s.c], 2, run(s.c));
    expect(s.foe.stats.hp.cur).toBe(0);
    for (let k = 0; k < 40 && second.stats.hp.cur > 0; k++) hit(s.ar, s.me, second, { base: 100_000 });
    expect(second.stats.hp.cur).toBe(0);
    expect(fightEnds.getSnapshot()).toEqual({ restored: 1, ringOut: 1, postureFinish: 0, restarts: 0 });
    // a new mount is a new visit
    s.view.dispose();
    const again = bindCombatView({ scene: s.sc, bus: s.ar.bus, combat: s.c, actors: s.ar.actors, localPlayerId: 'me', burst: () => {} });
    expect(fightEnds.getSnapshot()).toBe(EMPTY_FIGHT_ENDS);
    again.dispose(); s.sc.dispose();
  });
});

describe('wave 8: element weakness feeds the aura (advWin.shield and advSkills.trees together)', () => {
  const BOTH = { 'advWin.shield': 1, 'advSkills.trees': 1 };
  /** The aura one cast of `element` takes from a foe of `foeElement`, as a share of what a cast with no element takes. */
  function auraTaken(o: Partial<HitSpec>, foeElement: AdventureActor['stats']['element']): number {
    const ar = createArena();
    ar.add(makeActor('me', { x: 0, z: 0 }));
    const foe = dummy(ar, 'foe', 0, 3, { hp: 100_000, aura: 10_000, element: foeElement });
    hit(ar, null, foe, { base: 40, source: 'spell', ...o });   // 40: 1.25 and 0.8 of it are whole numbers (a hit is rounded) under the per-hit cap of 80
    expect(foe.stats.hp.cur).toBe(foe.stats.hp.max);              // an aura stands: health does not move
    return 10_000 - fightStateOf(foe).shield;
  }

  it('the relation is the one the fight already had (contracts.ts elementMultiplier): no new table and no new number', () => {
    knobs(BOTH);
    for (const a of ELEMENTS) for (const d of ELEMENTS) {
      expect(auraWeakness('spell', a, d), `${a} on ${d}`).toBe(elementMultiplier(a, d));
      expect(auraWeakness('partner', a, d), `${a} on ${d}`).toBe(elementMultiplier(a, d));
    }
    expect(auraWeakness('spell', 'fire', 'ice')).toBe(ELEMENT_STRONG);
    expect(auraWeakness('spell', 'ice', 'fire')).toBe(ELEMENT_WEAK);
    expect(auraWeakness('spell', null, 'ice')).toBe(1);
    expect(auraWeakness('spell', 'fire', null)).toBe(1);
    // never a strike, the world or the zone
    for (const src of ['strike', 'environment', 'fall', 'zone'] as const) expect(auraWeakness(src, 'fire', 'ice')).toBe(1);
  });

  it('it is exactly 1 unless BOTH switches are on', () => {
    expect(auraWeakness('spell', 'fire', 'ice')).toBe(1);
    knobs({ 'advWin.shield': 1 });
    expect(auraWeakness('spell', 'fire', 'ice')).toBe(1);
    resetFeelForTests();
    knobs({ 'advSkills.trees': 1 });
    expect(auraWeakness('spell', 'fire', 'ice')).toBe(1);
    resetFeelForTests();
    knobs(BOTH);
    expect(auraWeakness('spell', 'fire', 'ice')).toBe(ELEMENT_STRONG);
  });

  it('through the real hit: with advWin.shield alone the aura a cast takes is what it took before this pass', () => {
    knobs({ 'advWin.shield': 1 });
    const none = auraTaken({ element: null }, 'ice');
    // the damage itself already reads the element (damage.ts damageAmount); nothing more is taken from the aura
    expect(auraTaken({ element: 'fire' }, 'ice') / none).toBeCloseTo(ELEMENT_STRONG, 6);
    expect(auraTaken({ element: 'ice' }, 'fire') / none).toBeCloseTo(ELEMENT_WEAK, 6);
  });

  it('through the real hit, both on: a strong cast takes more aura, a weak one less, an unrelated or a strike the same, and the caller\'s own multiplier still applies', () => {
    knobs(BOTH);
    const none = auraTaken({ element: null }, 'ice');
    const strong = auraTaken({ element: 'fire' }, 'ice'), weak = auraTaken({ element: 'ice' }, 'fire');
    expect(strong / none).toBeCloseTo(ELEMENT_STRONG * ELEMENT_STRONG, 6);   // the damage's own element scaling, and the aura's
    expect(weak / none).toBeCloseTo(ELEMENT_WEAK * ELEMENT_WEAK, 6);
    expect(strong).toBeGreaterThan(none);
    expect(weak).toBeLessThan(none);
    expect(auraTaken({ element: 'fire' }, 'earth')).toBe(none);
    // a strike with an element (a fused player's) is not a cast: only the damage's own scaling, as before
    const strikeNone = auraTaken({ source: 'strike', element: null }, 'ice');
    expect(auraTaken({ source: 'strike', element: 'fire' }, 'ice') / strikeNone).toBeCloseTo(ELEMENT_STRONG, 6);
    // the caller's shieldMult multiplies it, and the product is still held inside SHIELD's bounds
    expect(auraTaken({ element: 'fire', shieldMult: 2 }, 'ice') / strong).toBeCloseTo(2, 6);
    expect(auraTaken({ element: 'fire', shieldMult: 1000 }, 'ice') / auraTaken({ element: 'fire', shieldMult: SHIELD.maxMult }, 'ice')).toBeCloseTo(1, 6);
  });

  it('health is never scaled by it: a foe with no aura takes the same from a cast with both on as with both off', () => {
    const take = (): number => {
      const ar = createArena();
      const foe = dummy(ar, 'foe', 0, 3, { hp: 100_000, element: 'ice' });
      return hit(ar, null, foe, { base: 10, source: 'spell', element: 'fire' })!.amount;
    };
    const off = take();
    knobs(BOTH);
    expect(take()).toBe(off);
  });
});
