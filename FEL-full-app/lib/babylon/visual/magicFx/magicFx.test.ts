// The shared effects kit (lane/magic-fx, 2026-12-28): off = today exactly, on = two draws, no allocation a frame, room for the worst moment, and foes' magic
// told apart for full, red-weak and green-weak sight. The views run on the real sim, on a NullEngine scene.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Bone, FreeCamera, Matrix, MeshBuilder, NullEngine, Scene, Skeleton, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import { installOffscreenShim } from '../../../../tests/helpers/canvasShim';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { ELEMENTS, type Element } from '../../adventure/contracts';
import { createCombatSystem } from '../../adventure/combat/index';
import { bindCombatView } from '../../adventure/combat/view';
import { fightStateOf } from '../../adventure/combat/fightState';
import { MONSTERS, createMonsterActor } from '../../adventure/combat/monsters/defs';
import { createArena, makeActor } from '../../adventure/combat/testArena';
import { castLook } from '../../adventure/magic/castLook';
import { createMagicSystem } from '../../adventure/magic/index';
import { STARTER_SPELLS } from '../../adventure/magic/spells';
import { bindMagicView } from '../../adventure/magic/view';
import * as motion from '../../../a11y/reducedMotion';
import { CELLS, GRID, TILE_NAMES, UV, paintTile, type Ctx } from './atlas';
import { ART, CONE, FIZZLE, SPLASH, WAVE } from './elements';
import { OTHERS } from './fightView';
import { Hands } from './hands';
import { fxKitFor, fxKitOf } from './kit';
import { FOE, LOOK, lookOf } from './palette';
import { BLOOM_UP, FREEZE_RUN, GROUND_BURN, SLAM, STONE_RISE, drawChange, type LandChange } from './worldMarks';
import { HIT_FINISH, HIT_LIGHT } from './strikes';
import { HIT_KINDS, mountCombatFx } from '../../combat/combatFx';
import { FX_AMOUNT, FX_FIGHT_ONE, FX_HITS_ONE, FX_MAGIC_ONE } from './switches';

installOffscreenShim(); setFeelUser(true); setFeelSession(null);
const KNOBS = ['fx.magicOne', 'fx.hitsOne', 'fx.fightOne', 'fx.amount'];
const on = (...ids: string[]): void => { for (const k of KNOBS.slice(0, 3)) setFeelOverride(k, ids.includes(k) ? 1 : 0); };
afterEach(() => { for (const k of KNOBS) resetFeelOverride(k); vi.restoreAllMocks(); });

function stage(spell: string, el: Element | null, tier = 'desktop', foes = 1) {
  const scene = new Scene(new NullEngine()); scene.metadata = { felTier: tier }; new FreeCamera('c', new Vector3(3, 3, -7), scene).setTarget(new Vector3(0, 1, 3)); vi.spyOn(scene.getEngine(), 'getDeltaTime').mockReturnValue(1000 / 60);
  const ar = createArena(), combat = createCombatSystem({ seed: 2 }), magic = createMagicSystem({ loadoutOf: () => ({ known: STARTER_SPELLS.map((s) => s.id), equipped: [spell, null, null, null] }) }); const me = ar.add(makeActor('me', { x: 0, z: 0 }, { hp: 5000 })); me.stats.element = el; me.fusion.tier = 2; me.stats.level = 30;
  const mob = Array.from({ length: foes }, (_, i) => { const d = i % 3 === 2 ? MONSTERS.caster : MONSTERS.brute, a = ar.add(createMonsterActor({ ...d, hp: 9000 }, `f${i}`, { x: Math.sin(i * 0.8) * 3, y: 0, z: 3 + Math.cos(i * 0.8) * 2 })); combat.registerMonster(a, d); return a; });
  const bursts: string[] = [], burst = (_s: Scene, _a: Vector3, k: string): void => { bursts.push(k); }, before = scene.meshes.length, mats = scene.materials.length;
  const cv = bindCombatView({ scene, bus: ar.bus, combat, actors: ar.actors, localPlayerId: 'me', burst }), mv = bindMagicView({ scene, bus: ar.bus, magic, actors: ar.actors, localPlayerId: 'me', juice: { tint() {} }, burst });
  const o = { aiInputs: [combat.aiInputs], moveLockOf: combat.moveLockOf, takeWarp: combat.takeWarp }, step = (n = 1): void => { for (let i = 0; i < n; i++) { me.stats.energy.cur = me.stats.energy.max; ar.step([combat, magic], 1, o); cv.sync(); mv.sync(); scene.render(); } };
  return { scene, ar, combat, magic, me, mob, bursts, step, before, mats, end() { cv.dispose(); mv.dispose(); } };
}

describe('the switches', () => {
  it('magic, strikes and the fight modes ship 1 (owner, 2026-12-28 and 29), the amount 1; and at 0 nothing of the kit is built and the sparks and balls are today\'s', () => {
    expect([FX_MAGIC_ONE, FX_HITS_ONE, FX_FIGHT_ONE, FX_AMOUNT]).toEqual([1, 1, 1, 1]); on(); const s = stage('bolt.fire', 'fire'); s.ar.input('me').magic = true; let ball = false; for (let i = 0; i < 60; i++) { s.step(); ball ||= s.scene.meshes.some((m) => m.name.startsWith('adv_bolt_i') && m.isEnabled()); }
    expect(ball).toBe(true); expect(fxKitOf(s.scene)).toBeNull(); expect(s.scene.meshes.some((m) => m.name.startsWith('__fxkit'))).toBe(false); expect(s.bursts).toContain('sparks'); s.end();
  });
  it('on, the plain ball, the yellow shot and the sparks are gone and the kit draws instead; put back to 0 they return', () => {
    on('fx.magicOne', 'fx.hitsOne'); const s = stage('bolt.fire', 'fire'); s.ar.input('me').magic = true; let drew = 0; for (let i = 0; i < 200; i++) { s.step(); drew = Math.max(drew, fxKitOf(s.scene)!.pen.counts.body); expect(s.scene.meshes.some((m) => /^adv_(bolt_i|shot_\d|tk_ring)/.test(m.name) && m.isEnabled())).toBe(false); }
    expect(drew).toBeGreaterThan(20); expect(s.bursts).toEqual([]); on(); s.ar.bus.emit('damage', { tSec: 0, sourceId: 'me', targetId: 'f0', amount: 5, source: 'strike', element: null, outcome: 'hit', staminaDamage: 0, poiseDamage: 0, staggerSec: 0, launch: false, knockback: null }); expect(s.bursts).toEqual(['sparks']); s.end();
  });
  it('goes away whole: no mesh, material, texture or listener left', () => { on('fx.magicOne', 'fx.hitsOne'); const s = stage('bolt.ice', 'ice'); s.ar.input('me').magic = true; s.step(30); expect(fxKitOf(s.scene)).not.toBeNull(); s.end(); expect(fxKitOf(s.scene)).toBeNull(); expect(s.scene.meshes.length).toBe(s.before); expect(s.scene.materials.filter((m) => /^(fxkit|adv_)/.test(m.name))).toHaveLength(0); expect(s.scene.getTextureByName('fxkit_sheet')).toBeNull(); });
});

describe('the cost', () => {
  it('two meshes whatever is going on, off when there is nothing, under every warning ring, and never a caster or a shader of its own', () => {
    on('fx.magicOne', 'fx.hitsOne'); const s = stage('partner.burst', 'fire', 'mobile', 8), kit = fxKitOf(s.scene)!; const mine = (): number => s.scene.meshes.filter((m) => m.name.startsWith('__fxkit')).length; expect(mine()).toBe(2); kit.frame(); expect(kit.pen.meshes.every((m) => !m.isEnabled())).toBe(true);
    s.ar.input('me').magic = true; s.step(60); expect(mine()).toBe(2); for (const m of kit.pen.meshes) { expect(m.alphaIndex).toBeLessThan(s.scene.getMeshByName('adv_tell_0')!.alphaIndex); expect(m.material!.getClassName()).toBe('StandardMaterial'); expect(m.material!.disableDepthWrite).toBe(true); expect(m.receiveShadows).toBe(false); expect((m.material as StandardMaterial).imageProcessingConfiguration).toBe(s.scene.imageProcessingConfiguration); } s.end();
  });
  it('the worst moment on a phone (eight foes, three of them casting, a wave in every element) fits the phone\'s buffers: nothing is dropped', () => {
    on('fx.magicOne', 'fx.hitsOne'); for (const e of ELEMENTS) { const s = stage('partner.burst', e, 'mobile', 8), kit = fxKitOf(s.scene)!; let most = 0, lost = 0; for (let i = 0; i < 260; i++) { s.ar.input('me').magic = i % 90 === 5; s.step(); most = Math.max(most, kit.pen.counts.body + kit.pen.counts.glow); lost += kit.pen.counts.dropped; } expect(most, e).toBeGreaterThan(60); if (process.env.SHOW) process.stdout.write(`${e} ${most}\n`); expect(lost, `${e} ${most}`).toBe(0); s.end(); }
  }, 60000);
  it('makes nothing new while it runs: the same effects, the same bits, the same buffers', () => {
    on('fx.magicOne', 'fx.hitsOne'); const s = stage('bolt.water', 'water'), kit = fxKitOf(s.scene)!, fx = [...kit.fx], bits = [...kit.bits], m = s.scene.meshes.length, t = s.scene.textures.length; s.step(5); const m1 = s.scene.meshes.length; for (let i = 0; i < 200; i++) { s.ar.input('me').magic = i % 60 === 0; s.step(); } expect(kit.fx.every((f, i) => f === fx[i])).toBe(true); expect(kit.bits.every((b, i) => b === bits[i])).toBe(true); expect(s.scene.meshes.length).toBe(m1); expect(m1).toBeGreaterThanOrEqual(m); expect(s.scene.textures.length).toBe(t); s.end();
  });
});

describe('the four beats', () => {
  it.each(ELEMENTS)('bolt.%s: charged in the hand, let go, flown, landed on the body, and gone', (e) => {
    on('fx.magicOne'); const s = stage(`bolt.${e}`, null), kit = fxKitOf(s.scene)!; s.me.lock = { actorId: 'f0', sinceSec: 0, hard: true }; s.ar.input('me').magic = true; s.step(4); expect(s.magic.castingOf('me')).not.toBeNull(); expect(kit.pen.counts.body).toBeGreaterThan(0);
    let cast = -1, hit = -1; s.ar.bus.on('spell:cast', () => { cast = kit.fx.filter((f) => f.on).length; }); s.ar.bus.on('damage', (d) => { if (d.source === 'spell') hit = kit.fx.filter((f) => f.on && f.look === LOOK[e]).length; }); s.step(70); expect(cast).toBeGreaterThanOrEqual(0); expect(hit).toBeGreaterThanOrEqual(2); s.combat.unregister('f0'); s.step(240); expect(s.me.pos).toBeTruthy(); s.end();
  });
  it('the ward stands for as long as the sim\'s barrier does and flies apart when it is broken; the insight likewise', () => {
    on('fx.magicOne'); const s = stage('mind.barrier', null); s.combat.unregister('f0'); const kit = fxKitOf(s.scene)!; s.step(3); const none = kit.pen.counts.body; s.ar.input('me').magic = true; s.step(60); expect(fightStateOf(s.me).barrierHp).toBeGreaterThan(0); expect(kit.pen.counts.body).toBeGreaterThan(none + 10); fightStateOf(s.me).barrierHp = 0; s.step(2); expect(kit.fx.some((f) => f.on)).toBe(true); s.step(80); expect(kit.pen.counts.body).toBe(none);
    fightStateOf(s.me).foresightSec = 1; s.step(20); expect(kit.pen.counts.body).toBeGreaterThan(none + 8); s.step(90); expect(kit.pen.counts.body).toBe(none); s.end();
  });
  it('the cast table names every spell\'s hand and release, and the release is the sim\'s until a body clip gives its own', () => { for (const sp of STARTER_SPELLS) { const c = castLook(sp); expect(c.releaseSec).toBe(sp.castSec); expect(['RightHand', 'LeftHand', 'both']).toContain(c.bone); expect(castLook(sp)).toBe(c); } });
  it('finds the hand through findBone, prefixed or not, and says so when a body has none', () => {
    const scene = new Scene(new NullEngine()); new FreeCamera('c', Vector3.Zero(), scene); const root = new TransformNode('adv_me', scene), body = MeshBuilder.CreateBox('b', {}, scene); body.parent = root; const sk = new Skeleton('s', 's', scene); for (let i = 0; i < 14; i++) { const n = new TransformNode(`n${i}`, scene); n.parent = root; n.position.set(i, 1, 0); new Bone(i === 9 ? 'mixamorig:RightHand' : `mixamorig:x${i}`, sk, null, Matrix.Identity()).linkTransformNode(n); } body.skeleton = sk; root.position.x = 100;
    const h = new Hands(scene), out = { x: 0, y: 0, z: 0 }; expect(h.at('me', 'RightHand', out)).toBe(true); expect(out.x).toBeCloseTo(109); expect(h.at('me', 'LeftHand', out)).toBe(false); expect(h.at('nobody', 'RightHand', out)).toBe(false);
  });
});

describe('seen in the first film', () => {
  it('a wide see-through floor (World 1\'s paving) is painted before the effects standing on it, a warning ring still after them, and the floor gets its place back', () => {
    on('fx.magicOne', 'fx.hitsOne'); const s = stage('bolt.fire', 'fire'), kit = fxKitOf(s.scene)!, mat = new StandardMaterial('p', s.scene); mat.alpha = 0.5;
    const floor = MeshBuilder.CreateGround('paving', { width: 60, height: 300 }, s.scene), rug = MeshBuilder.CreateGround('rug', { width: 8, height: 8 }, s.scene), wall = MeshBuilder.CreateBox('glass', { width: 60, height: 5, depth: 1 }, s.scene), solid = MeshBuilder.CreateGround('solid', { width: 60, height: 60 }, s.scene); for (const m of [floor, rug, wall]) m.material = mat; solid.material = new StandardMaterial('q', s.scene); const sea = MeshBuilder.CreateGround('sea', { width: 900, height: 900 }, s.scene); sea.material = mat; sea.alphaIndex = 1000;   // (as the Coast's: a place of its own, kept)
    s.step(95); expect(sea.alphaIndex).toBe(1000); for (const m of kit.pen.meshes) { expect(sea.alphaIndex).toBeLessThan(m.alphaIndex); expect(floor.alphaIndex).toBeLessThan(m.alphaIndex); expect(s.scene.getMeshByName('adv_tell_0')!.alphaIndex).toBeGreaterThan(m.alphaIndex); } for (const m of [rug, wall, solid]) expect(m.alphaIndex, m.name).toBe(Number.MAX_VALUE); s.end(); expect(floor.alphaIndex).toBe(Number.MAX_VALUE);
  });
  it('a piece of a wave thins out by the eye, and is held back where a foe is winding up, not only at the wave\'s middle', () => {
    const scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 0, -10), scene); const k = fxKitFor(scene); scene.render(); k.frame(); expect(k.room(0, 0, 0)).toBe(1); expect(k.room(0, 0, -9)).toBeLessThan(0.2); k.wary[0] = 4; k.wary[1] = 0; k.waryN = 1; expect(k.room(0, 0, 0)).toBe(1); expect(k.room(4, 0, 1)).toBeCloseTo(0.55); k.dispose();
  });
});

describe('told apart', () => {
  // Machado 2009, severity 1, on linear light; the distance is in CIE Lab.
  const lin = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), SEE: Record<string, number[]> = { full: [1, 0, 0, 0, 1, 0, 0, 0, 1], redWeak: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998], greenWeak: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881] };
  const lab = (c: readonly number[], m: number[]): number[] => { const [r, g, b] = c.map(lin), q = [0, 3, 6].map((i) => Math.min(1, Math.max(0, m[i] * r + m[i + 1] * g + m[i + 2] * b))), f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116), x = f((0.4124 * q[0] + 0.3576 * q[1] + 0.1805 * q[2]) / 0.9505), y = f(0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2]), z = f((0.0193 * q[0] + 0.1192 * q[1] + 0.9505 * q[2]) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
  const far = (a: readonly number[], b: readonly number[], m: number[]): number => { const p = lab(a, m), q = lab(b, m); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
  it('a foe\'s thorns are pale on black: light against dark for every kind of sight, and no bolt of the player\'s has a black heart but shadow, which has no thorns', () => {
    for (const [n, m] of Object.entries(SEE)) { expect(lab(FOE.core, m)[0] - lab(FOE.deep, m)[0], n).toBeGreaterThan(75); for (const e of ELEMENTS) { const L = LOOK[e]; expect(far(FOE.main, L.main, m) + far(FOE.deep, L.core, m), `${n} ${e}`).toBeGreaterThan(60); if (e !== 'shadow') expect(far(FOE.deep, L.main, m), `${n} ${e} heart`).toBeGreaterThan(35); } }
  });
  it('each element has its own mark on the ground or its own colour in it, and its own drawings', () => { const marks = ELEMENTS.map((e) => `${ART[e].mark}${ART[e].markC.join()}`); expect(new Set(marks).size).toBe(ELEMENTS.length); expect(new Set(ELEMENTS.map((e) => ART[e].sprout)).size).toBe(8); expect(new Set(ELEMENTS.map((e) => ART[e].splash)).size).toBe(8); });
  it('a foe winding up is never covered: an effect beside it is held back', () => { on('fx.magicOne', 'fx.hitsOne'); const s = stage('bolt.fire', null), k = fxKitOf(s.scene)!; vi.spyOn(s.combat, 'telegraphOf').mockReturnValue({ attackId: 'x', label: '', kind: 'melee', phase: 'windup', tellSec: 1, t01: 0.5, lineX: 0, lineZ: 1, range: 2, arcDeg: 90 }); s.step(); expect(k.waryN).toBe(1); s.end(); });
});

describe('reduced motion', () => {
  it('fewer pieces, no loose bits, a softer glow, and lightning holds its shape', () => {
    on('fx.magicOne', 'fx.hitsOne'); const s = stage('bolt.lightning', null), k = fxKitOf(s.scene)!; s.step(); const full = k.share, a = k.jit(1); k.now += 0.2; expect(k.jit(1)).not.toBe(a); vi.spyOn(motion, 'motionPolicy').mockReturnValue({ ...motion.motionPolicy(), reduced: true }); s.step(); expect(k.reduced).toBe(true); expect(k.share).toBeLessThan(full); expect(k.pen.glowGain).toBeLessThan(0.7); const b = k.jit(1); k.now += 0.2; expect(k.jit(1)).toBe(b); s.ar.input('me').magic = true; s.step(60); expect(k.bits.some((x) => x.on)).toBe(false); s.end();
  });
});

describe('what an effect says', () => {
  it('a cone and a wave are drawn to their true reach for everyone; a flash may be smaller for reduced motion', () => {
    vi.spyOn(motion, 'motionPolicy').mockReturnValue({ ...motion.motionPolicy(), reduced: true }); const s = new Scene(new NullEngine()), k = fxKitFor(s); k.frame(); expect(k.reduced).toBe(true);
    for (const e of ELEMENTS) { expect(k.start(CONE[e], LOOK[e], 0, 0, 0, 0, 0, 0, 1, 5).r).toBe(5); expect(k.start(WAVE[e], LOOK[e], 0, 0, 0, 0, 0, 0, 1, 4).r).toBe(4); expect(k.start(SPLASH[e], LOOK[e], 0, 0, 0, 0, 0, 0, 1, 1).r).toBeLessThan(1); } k.dispose();
  });
});

describe('magic on the land, and the fight modes', () => {
  const e = (kind: string, src: string, stamp: LandChange['stamp'] = null): LandChange => ({ kind, src: src as LandChange['src'], x: 1, y: 0, z: 2, r: 2, ops: [], stamp });
  it('drawChange answers false and builds nothing at 0; on, every kind of change has its own drawing, and the kit goes with the scene', () => {
    on(); const s = new Scene(new NullEngine()); expect(drawChange(s, e('land', 'fire'))).toBe(false); expect(fxKitOf(s)).toBeNull(); on('fx.magicOne');
    const defs = (x: LandChange): unknown[] => { const k = fxKitFor(s); for (const f of k.fx) f.on = false; expect(drawChange(s, x)).toBe(true); return k.fx.filter((f) => f.on).map((f) => f.def); };
    drawChange(s, e('slam', 'slam')); const kinds = [defs(e('path', 'ice', { k: 'floe', r: 2.2, len: 11, yaw: 0 })), defs(e('raise', 'earth', { k: 'wall', r: 0.35, len: 5, yaw: 0 })), defs(e('land', 'fire')), defs(e('land', 'light')), defs(e('slam', 'slam')), defs(e('refused', 'earth'))]; expect(kinds.map((d) => d[d.length - 1])).toEqual([FREEZE_RUN, STONE_RISE, GROUND_BURN, BLOOM_UP, SLAM, FIZZLE]);
    const k = fxKitOf(s)!; defs(e('path', 'ice', { k: 'floe', r: 2.2, len: 11, yaw: Math.PI / 2 })); const f = k.fx.find((q) => q.on)!; expect(f.x).toBeCloseTo(1 - 5.5); expect(f.dx).toBeCloseTo(1); expect(f.r).toBe(11); defs({ ...e('path', 'ice', { k: 'floe', r: 2.2, len: 11, yaw: 0, y: 0 }), y: -2 }); expect(k.fx.find((q) => q.on)!.gy).toBeGreaterThan(0); s.dispose(); expect(fxKitOf(s)).toBeNull();
  });
  it('the endless horde keeps the old sparks as shipped, and follows its own switch', () => {
    const run = (modeId: string): [boolean, number] => { const s = new Scene(new NullEngine()); s.metadata = { felTier: 'mobile', felModeId: modeId }; new FreeCamera('c', new Vector3(0, 2, -6), s); mountCombatFx(s).hit(new Vector3(0, 1.2, 0), { x: 0, z: 2 }, 'heavy'); const r: [boolean, number] = [!!fxKitOf(s), s.particleSystems.reduce((n, p) => n + Math.max(0, p.manualEmitCount), 0)]; s.dispose(); return r; };
    for (const id of ['karate-vs', 'showdown', 'duel', 'mixed-combat']) expect(run(id), id).toEqual([true, 0]);
    const [kit, sparks] = run('karate'); expect(kit).toBe(false); expect(sparks).toBeGreaterThan(0);
    setFeelOverride('fx.hordeOne', 1); expect(run('karate')).toEqual([true, 0]); resetFeelOverride('fx.hordeOne');
  });
  it('a special that lands on eight at once gives the full cuts to the first only; every one is still marked, and the next special is full again', () => {
    on('fx.fightOne'); const s = new Scene(new NullEngine()); s.metadata = { felTier: 'mobile', felModeId: 'showdown' }; new FreeCamera('c', new Vector3(0, 2, -6), s); const fx = mountCombatFx(s), k = fxKitOf(s)!, live = () => k.fx.filter((f) => f.on), hit = (x: number): void => fx.hit(new Vector3(x, 1.2, 0), { x: 0, z: 2 }, 'special');
    k.now = 5; for (let i = 0; i < 8; i++) hit(i); expect(live().length).toBe(8); expect(live().filter((f) => f.def === HIT_FINISH).map((f) => f.r)).toEqual([1, 0.6]); expect(live().filter((f) => f.def === HIT_LIGHT)).toHaveLength(6);
    for (const f of k.fx) f.on = false; k.now = 6; hit(0); expect(live().map((f) => f.def === HIT_FINISH && f.r === 1)).toEqual([true]); s.dispose();
  });
  it('the horde on a phone has its slam\'s crack from the kit, and no mesh of its own for it; every other mode keeps the painted one', () => {
    on('fx.fightOne'); setFeelOverride('fx.hordeOne', 1);
    const cracks = (modeId: string, tier: 'mobile' | 'desktop'): [boolean, boolean] => { const s = new Scene(new NullEngine()); s.metadata = { felTier: tier, felModeId: modeId }; new FreeCamera('c', new Vector3(0, 2, -6), s); mountCombatFx(s, { tier }).slam(new Vector3(0, 0, 0), 1); const r: [boolean, boolean] = [s.meshes.some((m) => /^cfx_crack_/.test(m.name) && m.isEnabled()), fxKitOf(s)!.fx.some((f) => f.on && f.life === 6)]; s.dispose(); return r; };
    expect(cracks('karate', 'mobile')).toEqual([false, true]); expect(cracks('karate', 'desktop')).toEqual([true, false]); for (const id of ['karate-vs', 'showdown', 'duel', 'mixed-combat']) expect(cracks(id, 'mobile'), id).toEqual([true, false]);
    resetFeelOverride('fx.hordeOne');
  });
  it('every kind of blow is drawn on a phone, a slam and a blink too, and none of them spends the few particles a fight mode may have', () => {
    on('fx.fightOne'); const mk = () => { const s = new Scene(new NullEngine()); s.metadata = { felTier: 'mobile', felModeId: 'karate-vs' }; new FreeCamera('c', new Vector3(0, 2, -6), s); vi.spyOn(s.getEngine(), 'getDeltaTime').mockReturnValue(1000 / 60); return { s, fx: mountCombatFx(s) }; }, at = new Vector3(0, 1.2, 0), from = { x: 0, z: 2 };
    const acts: [string, (fx: ReturnType<typeof mountCombatFx>) => void][] = [...HIT_KINDS.map((h) => [h, (fx) => fx.hit(at, from, h)] as [string, (fx: ReturnType<typeof mountCombatFx>) => void]), ['slam', (fx) => fx.slam(at, 1.2)], ['blink', (fx) => fx.blink(at, new Vector3(4, 0, 0))], ['debris', (fx) => fx.debris(at, 1.6)], ['puff', (fx) => fx.puff(at)]];
    for (const [name, act] of acts) { const { s, fx } = mk(); act(fx); s.render(); s.render(); expect(fxKitOf(s)!.pen.counts.body, name).toBeGreaterThan(0); expect(s.particleSystems.reduce((n, p) => n + Math.max(0, p.manualEmitCount), 0), `${name} particles`).toBe(0); fx.dispose(); s.dispose(); }
  });
  it('on a phone the fight modes paint the glow into the body: one mesh for both, for their rows are full; a computer keeps two', () => {
    on('fx.fightOne'); for (const [tier, meshes] of [['mobile', 1], ['desktop', 2]] as const) { const s = new Scene(new NullEngine()); s.metadata = { felTier: tier }; new FreeCamera('c', new Vector3(0, 2, -6), s); mountCombatFx(s, { tier }).hit(new Vector3(0, 1, 0), new Vector3(0, 1, -1), 'heavy'); s.render(); s.render(); const k = fxKitOf(s)!; expect(k.pen.counts.body, tier).toBeGreaterThan(0); expect(k.pen.meshes.filter((m) => m.isEnabled()).length, tier).toBe(meshes); s.dispose(); }
  });
  it('a fight mode with the switch on throws, puffs, breaks and flickers in the kit and lights none of its own particles; the floor keeps its crack', () => {
    on('fx.fightOne'); const s = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 2, -6), s); const fx = mountCombatFx(s, { tier: 'desktop' }), at = new Vector3(0, 0, 0), k = fxKitOf(s)!; const before = k.fx.filter((f) => f.on).length;
    fx.slam(at); fx.puff(at); fx.debris(at); fx.blink(at, new Vector3(3, 0, 0)); expect(k.fx.filter((f) => f.on).length - before).toBe(5); expect(s.particleSystems.every((p) => (p as unknown as { manualEmitCount: number }).manualEmitCount <= 0)).toBe(true); expect(s.meshes.some((m) => m.name.startsWith('cfx_crack') && m.isEnabled())).toBe(true); fx.dispose(); expect(fxKitOf(s)).toBeNull();
  });
});

describe('whose blow it is', () => {
  it('the partner\'s finisher is drawn smaller than the player\'s own, so it does not cover the foe being read', () => {
    on('fx.hitsOne'); const s = stage('bolt.fire', null), k = fxKitOf(s.scene)!, pal = s.ar.add(makeActor('pal', { x: 1, z: 1 })); const r = (sourceId: string): number => { for (const f of k.fx) f.on = false; s.ar.bus.emit('damage', { tSec: 0, sourceId, targetId: 'f0', amount: 60, source: 'strike', element: null, outcome: 'hit', staminaDamage: 0, poiseDamage: 0, staggerSec: 0, launch: false, knockback: null, finisher: true }); return k.fx.find((f) => f.on)!.r; };
    expect(r(pal.id)).toBeCloseTo(r('me') * OTHERS); s.end();
  });
});

describe('the sheet', () => {
  it('no two shapes share a cell, all are on it, and each is painted', () => {
    const used = new Set<string>(); for (const t of TILE_NAMES) { const [x, y, w, h] = CELLS[t]; for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) { const k = `${x + i},${y + j}`; expect(used.has(k), `${t} ${k}`).toBe(false); expect(x + i < GRID && y + j < GRID).toBe(true); used.add(k); } for (const v of UV[t]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); } }
    for (const t of TILE_NAMES) { let marks = 0; const g = { addColorStop() {} }, c = new Proxy({}, { get: (_o, p) => (p === 'fill' || p === 'stroke' || p === 'fillRect' ? () => { marks++; } : p === 'createRadialGradient' || p === 'createLinearGradient' ? () => g : () => {}), set: () => true }) as unknown as Ctx; paintTile(c, t, 64, 64); expect(marks, t).toBeGreaterThan(0); }
  });
  it('a tint makes one look and keeps it', () => { expect(lookOf('#22d3ee')).toBe(lookOf('#22d3ee')); const s = new Scene(new NullEngine()), k = fxKitFor(s); expect(fxKitFor(s)).toBe(k); k.dispose(); expect(fxKitOf(s)).toBeNull(); });
});
