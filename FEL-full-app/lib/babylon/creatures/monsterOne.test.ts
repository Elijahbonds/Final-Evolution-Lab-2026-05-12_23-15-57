// lane/monster-bar (art.monsterOne): the sculpted storm-born. The shipped files pass the creature gate and their budgets; the clips agree with the
// fight's own timings; the motion lands a blow when the fight does, plants the walk by the ground covered, and never plays two states at once;
// the shader's water is the bake's water; and with the knob at 0, no file, or a bad one, today's body is built.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FreeCamera, Vector3, NullEngine, PBRMaterial, Scene, ShaderLanguage } from '@babylonjs/core';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { MONSTERS } from '../adventure/combat/monsters/defs';
import { CH2_BESTIARY, isStormBornId } from '../adventure/world/ch2/bestiary';
import type { AdventureActor } from '../adventure/contracts';
import { countSkinnedBodies } from '../core/skinnedBodies';
import { factsFromGltf, gateCreature, glbJson } from './creatureGate';
import { ART_MONSTER_ONE, MONSTER_FILES, PHONE_MAX_TRIANGLES, bonesPerPoint, inTheWay, mountMonsterOne, type MonsterFile, groundOf } from './monsterOne';
import { MonsterMotion, STRIDE, addPose, lidAt, mixPose, sampleClip, type Clip, type MotionInput, type MotionSpec } from './monsterMotion';
import { StormWaterPlugin, stormWaterOn } from './stormWater';

const PUB = path.resolve(__dirname, '../../../public'), bytes = (u: string) => new Uint8Array(readFileSync(path.join(PUB, u)));
const ids = Object.keys(MONSTER_FILES);
const data = (u: string) => `data:model/gltf-binary;base64,${Buffer.from(bytes(u)).toString('base64')}`;
const withKnob = async <T,>(v: number, f: () => Promise<T>): Promise<T> => { setFeelUser(true); setFeelSession(null); setFeelOverride('art.monsterOne', v); try { return await f(); } finally { resetFeelOverride('art.monsterOne'); setFeelUser(false); } };
const until = async (f: () => boolean) => { for (let i = 0; i < 400 && !f(); i++) await new Promise((r) => setTimeout(r, 25)); };
const actor = (id: string, o: Record<string, unknown> = {}) => ({ id, kind: 'monster', pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, facingYaw: 0, stunSec: 0, radius: 1.1, height: 3.2, stats: { hp: { cur: 320, max: 320 } }, ...o }) as unknown as AdventureActor;

describe('the shipped files', () => {
  it.each(ids)('%s: a storm-born; both files pass the gate: one mesh, one material, its bones and clips, inside the triangle limits', (id) => {
    const f = MONSTER_FILES[id]; expect(isStormBornId(id)).toBe(true);
    f.lods.forEach((u, phone) => {
      const j = glbJson(bytes(u)), facts = factsFromGltf(j), g = gateCreature(facts, f.rules);
      expect(g, u).toMatchObject({ ok: true, prefix: f.rules.prefix, errors: [], notes: [] });
      expect(facts.triangles, u).toBeLessThanOrEqual(phone ? PHONE_MAX_TRIANGLES : f.rules.maxTriangles!);
      expect([j.meshes!.length, j.meshes![0].primitives.length, j.materials!.length], u).toEqual([1, 1, 1]);
      for (const k of ['TEXCOORD_1', 'TEXCOORD_2', 'JOINTS_0', 'WEIGHTS_0', 'NORMAL']) expect(j.meshes![0].primitives[0].attributes[k], `${u} ${k}`).toBeDefined();
    });
  });

  it('the clips are cut to the fight, not the other way round: wind-up, blow, strike and recovery add up to the clip', () => {
    const of: [string, string][] = [['downpour', 'mid.downpour'], ['drizzle', 'storm.drizzle.1'], ['gust', 'storm.gust.1'], ['debris', 'debris.1']], d = CH2_BESTIARY.downpour;
    for (const [def, id] of of) {
      const b = CH2_BESTIARY[def], f = MONSTER_FILES[id], j = glbJson(bytes(f.lods[0])) as unknown as { animations: { name: string; samplers: { input: number }[] }[]; accessors: { max?: number[] }[] };
      if (def !== 'debris') expect(b.attacks.map((a) => a.id).sort()).toEqual(Object.keys(f.motion.attacks).sort());   // the skitter hangs over the drop and never fights
      for (const a of def === 'debris' ? [] : b.attacks) {
        const m = f.motion.attacks[a.id], c = j.animations.find((x) => x.name === `${f.id}_${m.plays}`)!, sec = Math.max(...c.samplers.map((q) => j.accessors[q.input].max![0]));
        expect(m.tell, a.id).toBeCloseTo(a.tellSec, 6); expect(Math.abs(sec - (a.tellSec + a.strikeSec + a.recoverSec)), a.id).toBeLessThan(0.04);
        if (m.land) expect(m.land, a.id).toBeCloseTo(a.tellSec + a.landAt, 6);
      }
    }
    expect(MONSTERS.brute.attacks).toBe(d.attacks);   // nothing of the fight was changed for it
  });
});

const SPEC: MotionSpec = { ...MONSTER_FILES['mid.downpour'].motion, sec: { idle: 4, move: 0.92, wake: 2.6, attack_overhead: 2.1, attack_sweep: 1.75, hit: 0.5, open: 1.6, air: 1.5, land: 0.8, defeat: 2.9 } };
const IN = (o: Partial<MotionInput> = {}): MotionInput => ({ dt: 1 / 60, speed: 0, turn: 0, hp: 320, stunned: false, tell: null, ...o });
const up = () => { const m = new MonsterMotion(SPEC); for (let i = 0; i < 200; i++) m.step(IN()); return m; };

describe('the motion', () => {
  it('lies as a heap until the player is near, or the fight wakes it', () => {
    const still = { dt: 1 / 30, speed: 0, turn: 0, hp: 320, stunned: false, tell: null }, m = new MonsterMotion(SPEC);
    for (let k = 0; k < 90; k++) m.step({ ...still, near: false });
    expect(m.out.clip).toBe('wake'); expect(m.out.t).toBe(0);
    m.step({ ...still, near: true }); expect(m.out.t).toBeGreaterThan(0);
    m.step({ ...still, near: false }); expect(m.out.t).toBeGreaterThan(1 / 30);   // once it stirs it gets up, whatever he does
    const hurt = new MonsterMotion(SPEC); hurt.step({ ...still, near: false }); hurt.step({ ...still, near: false, hp: 300 }); expect(hurt.out.t).toBeGreaterThan(0);
  });
  it('wakes once, says when it has risen, then stands', () => {
    const m = new MonsterMotion(SPEC), said: string[] = []; expect(m.out.clip).toBe('wake');
    for (let i = 0; i < 200; i++) said.push(...m.step(IN()).moments);
    expect(said).toEqual(['rise']); expect(m.out.clip).toBe('idle');
  });
  it('a wind-up shows the fight s own place in it at any frame rate, the blow lands on the clip s blow, the recovery plays out', () => {
    for (const dt of [1 / 120, 1 / 60, 1 / 22]) {
      const m = up(); let t = 0; const said: [string, number][] = [];
      const tell = () => (t < 0.7 ? { attackId: 'brute.overhead', phase: 'windup' as const, t01: t / 0.7 } : t < 1.2 ? { attackId: 'brute.overhead', phase: 'strike' as const, t01: 1 } : null);
      for (; t < 2.0; t += dt) { const o = m.step(IN({ dt, tell: tell() })); if (t < 0.7) expect(o.t).toBeCloseTo(t, 5); expect(o.clip).toBe('attack_overhead'); expect(Math.abs(o.t - t), `${dt} ${t}`).toBeLessThan(dt + 1e-6); said.push(...o.moments.map((x): [string, number] => [x, t])); }
      expect(said.map((x) => x[0])).toEqual(['land']); expect(Math.abs(said[0][1] - 0.88)).toBeLessThan(2 * dt);
      for (let i = 0; i < 20; i++) m.step(IN({ dt })); expect(m.out.clip).toBe('idle');
    }
  });
  it('a broken wind-up goes to the open stand, never on through the blow; a second attack starts its own clip', () => {
    const m = up(); for (let i = 0; i < 20; i++) m.step(IN({ tell: { attackId: 'brute.sweep', phase: 'windup', t01: i / 33 } }));
    expect(m.step(IN({ stunned: true })).clip).toBe('open'); for (let i = 0; i < 5; i++) m.step(IN({ stunned: true })); expect(m.step(IN()).clip).toBe('idle');
    expect(m.step(IN({ tell: { attackId: 'brute.overhead', phase: 'windup', t01: 0.1 } })).clip).toBe('attack_overhead');
  });
  it('thrown up it hangs in its own clip whatever else goes on, comes down hard once, gathers itself, then stands', () => {
    const m = up(), said: string[] = [], go = (n: number, x: Partial<MotionInput>) => { for (let i = 0; i < n; i++) { m.step(IN(x)); said.push(...m.out.moments); } };
    go(20, { air: true, stunned: true }); expect(m.out.clip).toBe('air'); expect(m.out.t).toBeCloseTo(19 / 60, 5); go(200, { air: true, stunned: true }); expect(m.out.t).toBeLessThanOrEqual(SPEC.sec.air); expect(said).toEqual([]);
    go(5, { stunned: true }); expect(m.out.clip).toBe('land'); expect(said).toEqual(['slam']); go(50, { stunned: true }); expect(m.out.clip).toBe('open'); go(5, {}); expect(m.out.clip).toBe('idle');
    go(4, { air: true }); go(1, {}); go(1, { tell: { attackId: 'brute.sweep', phase: 'windup', t01: 0.1 } }); expect(m.out.clip).toBe('attack_sweep');   // its own blow does not wait
    const small = new MonsterMotion({ ...SPEC, sec: { ...SPEC.sec, air: 0 } }); for (let i = 0; i < 200; i++) small.step(IN()); small.step(IN({ air: true })); expect(small.out.clip).toBe('idle');   // no such clip: as it was
  });
  it('the walk is paced by the ground, not by time: a planted foot stays put', () => {
    const run = (dt: number) => { const m = up(); let d = 0, turns = 0, last = m.out.walkT; for (let i = 0; i < 3 / dt; i++) { const o = m.step(IN({ dt, speed: 2.8 })); d += 2.8 * dt; if (o.walkT < last) turns++; last = o.walkT; } return (turns * SPEC.sec.move + last) / SPEC.sec.move * SPEC.strideM / d; };
    expect(run(1 / 60)).toBeCloseTo(1, 1); expect(run(1 / 20)).toBeCloseTo(run(1 / 60), 2);
    expect(up().step(IN()).walk).toBe(0);
  });
  it('a hit flinches over whatever plays; beaten is the last clip, held at its end, and its light goes with it', () => {
    const m = up(); m.step(IN({ hp: 300 })); expect(m.out).toMatchObject({ clip: 'idle', hitT: 0 }); for (let i = 0; i < 40; i++) m.step(IN({ hp: 300 })); expect(m.out.hitT).toBe(-1);
    const said: string[] = []; for (let i = 0; i < 300; i++) said.push(...m.step(IN({ hp: 0 })).moments); expect(m.out).toMatchObject({ clip: 'defeat', t: 2.9 }); expect(said).toEqual(['fall']);
  });
  it('poses: sampling hits the frames, loops close, a mix of nothing changes nothing, a flinch at rest is nothing', () => {
    const q = (a: number) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)], c: Clip = { name: 'x', frames: 3, sec: 2 / 30, bones: 1, data: new Float32Array([...q(0), 0, 0, 0, 1, 1, 1, ...q(1), 1, 0, 0, 1, 1, 1, ...q(0), 0, 0, 0, 1, 1, 1]) }, o = new Float32Array(STRIDE), rest = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 1, 1]);
    sampleClip(c, 1 / 30, o); expect(o[4]).toBeCloseTo(1, 5); sampleClip(c, 1 / 60, o); expect(o[1]).toBeCloseTo(Math.sin(0.25), 2); sampleClip(c, 2 / 30 + 1 / 60, o, true); expect(o[4]).toBeCloseTo(0.5, 4); sampleClip(c, 9, o); expect(o[4]).toBe(0);
    sampleClip(c, 1 / 30, o); const keep = Array.from(o); mixPose(o, rest, 0); expect(Array.from(o)).toEqual(keep); addPose(o, rest, rest); keep.forEach((v, i) => expect(o[i]).toBeCloseTo(v, 6)); mixPose(o, rest, 1); expect(o[4]).toBeCloseTo(0, 6);
    const lids = Array.from({ length: 1200 }, (_, i) => lidAt(i / 60)); expect(Math.min(...lids)).toBeLessThan(0.3); expect(lids.filter((x) => x === 1).length).toBeGreaterThan(1000);
  });
});

describe('the water is the bake s water', () => {
  it('the shader and scripts/creatures/storm/water.py hold the same numbers', () => {
    const s = new Scene(new NullEngine()), p = new StormWaterPlugin(new PBRMaterial('m', s)), code = Object.values(p.getCustomCode('fragment', ShaderLanguage.GLSL)!).join('\n'), py = readFileSync(path.resolve(__dirname, '../../../scripts/creatures/storm/water.py'), 'utf8');
    for (const [a, b] of [['0.1031', '.1031'], ['33.33', '33.33'], ['felP.x * 26.0 + 40.0, felP.y * 2.2 - felT * 5.5 + 90.0', 'u * 26 + 40, v * 2.2 - t * 5.5 + 90'], ['felP.x * 61.0 + 9.0, felP.y * 5.0 - felT * 9.5 + 90.0', 'u * 61 + 9, v * 5.0 - t * 9.5 + 90'], ['felP.x * 120.0, felP.y * 16.0 - felT * 24.0 + 90.0', 'u * 120, v * 16 - t * 24 + 90'], ['felThin * 0.86 - 0.06', 'thin * .86 - .06'], ['felKeep / 0.13', 'keep / .13']]) { expect(code).toContain(a); expect(py).toContain(b); }
    expect(p.getCustomCode('fragment', ShaderLanguage.WGSL)).toBeNull(); expect(p.registerForExtraEvents).toBe(true); s.dispose();   // or its numbers never reach the draw
  });
});

describe('the bodies (art.monsterOne)', () => {
  it('counts the bones the most bent point follows', () => { expect([bonesPerPoint(null), bonesPerPoint([1, 0, 0, 0]), bonesPerPoint([1, 0, 0, 0, 0.6, 0.4, 0, 0]), bonesPerPoint([0.5, 0, 0.5, 0]), bonesPerPoint([0.4, 0.3, 0.2, 0.1, 1, 0, 0, 0])]).toEqual([1, 1, 2, 3, 4]); });
  it('ships 0: nothing is mounted, nothing fetched', () => { expect(ART_MONSTER_ONE).toBe(0); const s = new Scene(new NullEngine()); expect(mountMonsterOne(s, { phone: false })).toBeNull(); s.dispose(); });

  it('the dark under it is smaller on a phone, and never narrower than the body it carries', () => {
    const f = MONSTER_FILES['mid.downpour'], d = groundOf(f, false), p = groundOf(f, true); expect(d).toEqual({ diameter: 3.6, strength: 0.75 }); expect((p.diameter / d.diameter) ** 2).toBeLessThan(0.55);
    expect(p.diameter).toBeGreaterThan(2 * CH2_BESTIARY.downpour.radius); const n = MONSTER_FILES['storm.drizzle.1']; expect(groundOf(n, true)).toEqual(groundOf(n, false));
  });
  it('the Skitter has nobody to fight: its lamp turns to the player and follows him past, drawn only, and stops once beaten', async () => withKnob(1, async () => {
    const s = new Scene(new NullEngine()), id = 'debris.1', f = MONSTER_FILES[id], files = { [id]: { ...f, lods: [data(f.lods[0]), data(f.lods[0])] as [string, string] } }, all = mountMonsterOne(s, { phone: false, files })!;
    all.want(); await until(() => all.state[id] !== 'loading'); const a = actor(id, { facingYaw: 0 }), you = { x: 0, z: -9 }, b = all.take(a, null, () => you)!, tick = (n: number) => { for (let i = 0; i < n; i++) s.onBeforeRenderObservable.notifyObservers(s); };
    tick(200); expect(Math.cos(b.root.rotation.y)).toBeLessThan(-0.99); expect(a.facingYaw).toBe(0);   // he comes from behind it
    you.z = 9; tick(200); expect(Math.cos(b.root.rotation.y)).toBeGreaterThan(0.99); a.stats.hp.cur = 0; you.z = -9; tick(20); expect(Math.cos(b.root.rotation.y)).toBeGreaterThan(0.99);
    expect(Object.values(MONSTER_FILES).filter((x) => x.watches).every((x) => x.id === 'skitter')).toBe(true); all.dispose(); s.dispose();
  }), 60000);
  it('on: the Downpour arrives hidden, is worn once, moves its bones with the fight, is given back, and is no person to the counter', async () => withKnob(1, async () => {
    const s = new Scene(new NullEngine()), id = 'mid.downpour', f = MONSTER_FILES[id], files = { [id]: { ...f, lods: [data(f.lods[0]), data(f.lods[0])] as [string, string] } }, all = mountMonsterOne(s, { phone: false, files })!;
    const errs: unknown[] = []; const warn = console.warn; console.warn = (...a) => { errs.push(a); };
    expect(all.take(actor(id))).toBeNull(); all.want(); all.want(); await until(() => all.state[id] !== 'loading'); console.warn = warn; expect([all.state[id], errs]).toEqual(['ready', []]); expect(all.late(id)).toBe(true);
    let tell: { attackId: string; phase: 'windup' | 'strike'; t01: number } | null = null; const a = actor(id), b = all.take(a, () => tell)!;
    expect(b.meshes.length).toBe(1); expect(b.pose.getChildMeshes().length).toBe(0); expect(b.root.getChildMeshes(false).filter((m) => m.getTotalVertices() > 0)).toEqual(b.meshes); expect(all.take(a)).toBeNull(); expect(all.late(id)).toBe(false);
    expect(countSkinnedBodies(s as never)).toBe(0);
    const bone = (n: string) => s.getTransformNodeByName(`downpour_${n}`)!, tick = (n: number) => { for (let i = 0; i < n; i++) s.onBeforeRenderObservable.notifyObservers(s); };
    tick(2); const heap = bone('Hips').position.y; tick(260); expect(bone('Hips').position.y).toBeGreaterThan(heap + 0.2); expect(b.motion.out.clip).toBe('idle');
    tell = { attackId: 'brute.overhead', phase: 'windup', t01: 1 }; tick(12); const top = bone('FistR'); top.computeWorldMatrix(true); expect(top.getAbsolutePosition().y).toBeGreaterThan(1.9);
    tell = { attackId: 'brute.overhead', phase: 'strike', t01: 1 }; tick(12); top.computeWorldMatrix(true); expect(top.getAbsolutePosition().y).toBeLessThan(0.9); expect(top.getAbsolutePosition().z).toBeGreaterThan(0.6);   // in front of it: it faces +z
    b.dispose(); b.dispose(); expect(all.state[id]).toBe('ready');
    // beaten: the story clears the foe at once, the body plays its clip to the end, sinks and is given back; the same foe again ends it
    const c = actor(id), d = all.take(c)!; tick(2); c.stats.hp.cur = 0; tick(4); d.dispose(); expect([d.leaving(), d.root.isDisposed()]).toEqual([true, false]); tick(60); expect(d.motion.out.clip).toBe('defeat'); expect(d.root.isDisposed()).toBe(false);
    tick(300); expect(d.root.isDisposed()).toBe(true); expect(all.state[id]).toBe('ready');
    const e = actor(id), g = all.take(e)!; e.stats.hp.cur = 0; tick(4); g.dispose(); const again = all.take(actor(id)); expect(g.root.isDisposed()).toBe(true); expect(again).not.toBeNull(); again!.end();
    // beaten between the camera and the player: it comes apart and is gone in under a second, never standing in front of him
    new FreeCamera('c', new Vector3(0, 3, -6), s); s.activeCamera!.computeWorldMatrix(true); const k = actor(id), m = all.take(k, null, () => ({ x: 0, z: 4 }))!; tick(2); k.stats.hp.cur = 0; tick(1); m.dispose(); tick(2); expect(m.leaving()).toBe(true); const fist = bone('FistR'), high = fist.computeWorldMatrix(true).getTranslation().y; tick(20); const now = fist.computeWorldMatrix(true).getTranslation(); expect(now.y).toBeLessThan(Math.max(0.2, high)); expect(now.y).toBeLessThan(0.3); tick(28); expect(m.root.isDisposed()).toBe(true);
    all.dispose(); s.dispose();
  }), 60000);

  it('three of a kind: one set of maps, a light of their own each, never in step', async () => withKnob(1, async () => {
    const s = new Scene(new NullEngine()), ks = ['storm.drizzle.1', 'storm.drizzle.2', 'storm.drizzle.3'], files = Object.fromEntries(ks.map((k) => { const f = MONSTER_FILES[k]; return [k, { ...f, lods: [data(f.lods[0]), data(f.lods[1])] as [string, string] }]; }));
    const all = mountMonsterOne(s, { phone: false, files })!; all.want(); await until(() => ks.every((k) => all.state[k] === 'ready' || all.state[k] === 'failed')); expect(ks.map((k) => all.state[k])).toEqual(['ready', 'ready', 'ready']);
    const b = ks.map((k) => all.take(actor(k))!); expect(new Set(b.map((x) => x.meshes[0].material)).size).toBe(1); expect(new Set(b.map((x) => x.meshes[0])).size).toBe(3);
    for (let i = 0; i < 200; i++) s.onBeforeRenderObservable.notifyObservers(s); expect(new Set(b.map((x) => x.motion.out.t.toFixed(3))).size).toBe(3);
    const lights = b.map((x) => stormWaterOn(x.meshes[0], x.meshes[0].material!)); expect(new Set(lights).size).toBe(3); all.dispose(); s.dispose();
  }), 60000);

  /** The phone file with a plain picture in place of its KTX2 one, which only a browser can unpack. */
  const plain = (u: string) => {
    const b = Buffer.from(bytes(u)), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()); for (const x of j.textures) { delete x.extensions; x.source = 0; }
    j.images = [{ uri: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' }]; delete j.extensionsRequired; delete j.extensionsUsed;
    let t = JSON.stringify(j); while (Buffer.byteLength(t) % 4) t += ' '; const k = Buffer.from(t), rest = b.subarray(20 + n), h = Buffer.from(b.subarray(0, 20)); h.writeUInt32LE(20 + k.length + rest.length, 8); h.writeUInt32LE(k.length, 12);
    return `data:model/gltf-binary;base64,${Buffer.concat([h, k, rest]).toString('base64')}`;
  };
  it('a phone: the painted material, no shadows on it, and out of the shadow map before it is worn (a caster that moves has the whole map drawn again each frame)', async () => withKnob(1, async () => {
    const id = 'mid.downpour', s = new Scene(new NullEngine()), told: [string, boolean][] = [], f = MONSTER_FILES[id], all = mountMonsterOne(s, { phone: true, shadow: (m, on) => told.push([m.name, on]), files: { [id]: { ...f, lods: [data(f.lods[0]), plain(f.lods[1])] } } })!;
    all.want(); await until(() => { for (const t of s.textures) { const x = t.getInternalTexture(); if (x && !x.isReady) x.isReady = true; } return all.state[id] === 'ready' || all.state[id] === 'failed'; });   // no engine here ever says a map made from numbers has arrived
    expect(all.state[id]).toBe('ready'); expect(told).toEqual([['downpour', false]]);
    const b = all.take(actor(id))!, m = b.meshes[0]; expect(m.material!.name).toBe('downpour_phone'); expect(m.receiveShadows).toBe(false); expect(m.numBoneInfluencers).toBe(2);   // it pays for the bones its points follow, not for the file's four
    expect(s.meshes[0]).toBe(m); b.end(); expect(told.some(([, on]) => on)).toBe(false);
    all.dispose(); expect(s.materials.some((x) => x.name === 'downpour_phone')).toBe(false); s.dispose();
  }), 60000);

  it('a beaten body is in the way only between the camera and the player', () => {
    const cam = { x: 0, z: -8 }, p = { x: 0, z: 0 };
    expect(inTheWay(cam, p, { x: 0.5, z: -4 }, 1.6)).toBe(true); expect(inTheWay(cam, p, { x: 3, z: -4 }, 1.6)).toBe(false);
    expect(inTheWay(cam, p, { x: 0, z: 3 }, 1.6)).toBe(false); expect(inTheWay(cam, p, { x: 0, z: -12 }, 1.6)).toBe(false); expect(inTheWay(p, p, p, 1.6)).toBe(false);
  });

  it('a file that is not there, or fails the gate: null, the stand-in is built, and it is not asked for again', async () => withKnob(1, async () => {
    const id = 'mid.downpour', f = MONSTER_FILES[id], warn = console.warn; console.warn = () => {};
    for (const bad of [{ ...f, lods: ['data:model/gltf-binary;base64,AAAA', 'data:model/gltf-binary;base64,AAAA'] }, { ...f, lods: [data(f.lods[0]), data(f.lods[0])], rules: { ...f.rules, clips: ['swim'] } }] as unknown as MonsterFile[]) {
      const s = new Scene(new NullEngine()), all = mountMonsterOne(s, { phone: true, files: { [id]: bad } })!; all.want(); await until(() => all.state[id] !== 'loading');
      expect(all.state[id]).toBe('failed'); expect(all.take(actor(id))).toBeNull(); expect(all.late(id)).toBe(false); expect(s.meshes.length).toBe(0); all.dispose(); s.dispose();
    }
    console.warn = warn;
  }), 60000);
});
