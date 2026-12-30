// owner 2026-12-29: the Dunk Contest stays as it is. The 1v1 and 3v3 dunk switches live partly in files the contest runs too (ballCarry, ballRig, RimFlush); this holds that the contest's own dunk comes out the same
// number for number at any value of them.
import '@babylonjs/loaders/glTF';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { FreeCamera, LoadAssetContainerAsync, MeshBuilder, NullEngine, Quaternion, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import fixture from '../anim/rimHang.fixture.json';
import { boneNode } from '../anim/boneLookup';
import { attachBallToHand, gatherBallToHand, releaseBall } from '../anim/ballRig';
import { mountBallCarry } from '../anim/ballCarry';
import { DEFAULT_DRIBBLE } from '../anim/Dribble';
import { startFlush, stepFlush } from '../core/RimFlush';
import { setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import { setRunningMode } from '../core/runningMode';
import { netExitVelocity } from '../core/NetExit';
import { madeBallExit } from './madeBallWay';
import { markSlam, slamOver, slamReach } from './slamOver';

const LIB = path.resolve(__dirname, '../..'), KNOBS = ['hoops.slamOver', 'hoops.slamReach', 'hoops.madeBallClear'] as const;
/** Every file DunkMode loads, through its own imports. */
function contestFiles(mode = 'DunkMode'): Set<string> {
  const seen = new Set<string>(), todo = [path.join(LIB, `babylon/modes/${mode}.ts`)];
  while (todo.length) {
    const f = todo.pop()!; if (seen.has(f)) continue; seen.add(f);
    for (const m of readFileSync(f, 'utf8').matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)) {
      const at = m[1].startsWith('.') ? path.resolve(path.dirname(f), m[1]) : m[1].startsWith('@/lib/') ? path.join(LIB, m[1].slice(6)) : null; if (!at) continue;
      const hit = [at + '.ts', at + '.tsx', path.join(at, 'index.ts'), at].find((q) => /\.tsx?$/.test(q) && existsSync(q)); if (hit) todo.push(hit);
    }
  }
  return seen;
}
/** The contest's ball: dribbled on the runway as DunkMode mounts it, gathered, taken up through a recorded dunk, let go, down through the net. */
async function contest(values: readonly number[], marked = false): Promise<number[]> {
  const s = new Scene(new NullEngine()); let T = 5000; const spies = [vi.spyOn(performance, 'now').mockImplementation(() => T), vi.spyOn(s.getEngine(), 'getDeltaTime').mockReturnValue(1000 / 60)], out: number[] = [];
  new FreeCamera('c', new Vector3(0, 2, -3), s); setFeelUser(true); setFeelSession(null); KNOBS.forEach((k, i) => setFeelOverride(k, values[i]));
  try {
    const glb = `data:model/gltf-binary;base64,${readFileSync(path.resolve(LIB, '../public/models/players/hero-one/hero-one.glb')).toString('base64')}`;
    const c = await LoadAssetContainerAsync(glb, s, { pluginExtension: '.glb', pluginOptions: { gltf: { skipMaterials: true } } }), i = c.instantiateModelsToScene((q) => q, false, { doNotInstantiate: true }); for (const g of i.animationGroups) g.stop();
    const root = i.rootNodes[0] as TransformNode, sk = i.skeletons[0], bones = fixture.names.map((q) => boneNode(sk, q)!), hips = boneNode(sk, 'Hips')!; root.rotationQuaternion = null;
    for (const { rec } of fixture.flights.slice(0, 3)) {
      const ball = MeshBuilder.CreateSphere('b', { diameter: 0.24 }, s); ball.metadata = { felPalmMirrorLeft: true }; let r = rec[0];
      const pose = s.onAfterAnimationsObservable.add(() => { bones.forEach((b, j) => { (b.rotationQuaternion ??= new Quaternion()).set(r.q[j * 4], r.q[j * 4 + 1], r.q[j * 4 + 2], r.q[j * 4 + 3]).normalize(); }); hips.position.set(r.hips[0], r.hips[1], r.hips[2]); });
      root.position.set(rec[0].root[0], 0, rec[0].root[2] + 3); root.rotation.y = rec[0].root[3]; attachBallToHand(ball, sk, 'LeftHand');
      const carry = mountBallCarry({ scene: s, ball, root, skeleton: sk, side: 'Left', params: { ...DEFAULT_DRIBBLE, hzIdle: 1.8, hzFast: 2.8 } });
      const note = (): void => { s.render(); T += 1000 / 60; ball.computeWorldMatrix(true); const p = ball.getAbsolutePosition(); out.push(p.x, p.y, p.z); for (const b of bones) { const q = b.rotationQuaternion!; out.push(q.x, q.y, q.z, q.w); } };
      for (let f = 0; f < 40; f++) { root.position.z -= 0.075; carry.update(1 / 60, 1, true); note(); }
      carry.update(1 / 60, 0, false); releaseBall(ball); ball.position.set(root.position.x, 0.12, root.position.z - 0.6);
      r = rec[0]; gatherBallToHand(ball, sk, 'LeftHand');   // off a low bounce: far enough from the hand for the ball's speed limits to act
      for (const q of rec) { r = q; root.position.set(q.root[0], q.root[1], q.root[2]); root.rotation.y = q.root[3]; if (marked) markSlam(ball); note(); if (q.k >= 0.55) break; }
      const at = ball.getAbsolutePosition(), rim = { x: 0, y: 3.05, z: 0 }, st = startFlush({ x: at.x, y: at.y, z: at.z }, rim, 0.2286, 0.12, 4.2);
      for (let f = 0; f < 90; f++) { stepFlush(st, rim, 0.2286, 0.12, 1 / 60); out.push(st.pos.x, st.pos.y, st.pos.z); }
      s.onAfterAnimationsObservable.remove(pose); carry.dispose(); ball.dispose();
    }
    return out;
  } finally { KNOBS.forEach((k) => setFeelOverride(k, 0)); setFeelSession('UNKNOWN'); setFeelUser(false); for (const q of spies) q.mockRestore(); s.dispose(); }
}
describe('the Dunk Contest and the 1v1 / 3v3 dunk switches', () => {
  it('loads neither the reach that marks a ball nor the way it leaves the net, and names none of the switches', () => {
    const files = contestFiles(), has = (f: string): boolean => files.has(path.join(LIB, 'babylon', f)); expect(files.size).toBeGreaterThan(50); expect(has('anim/ballCarry.ts'), 'the walk works').toBe(true);
    expect(has('anim/rimReach.ts')).toBe(false); expect(has('hoops/madeBallWay.ts')).toBe(false);
    for (const f of ['modes/DunkMode.ts', 'core/WholeDunk.ts']) { const text = readFileSync(path.join(LIB, 'babylon', f), 'utf8'); for (const w of [...KNOBS, 'slamOver\'', 'markSlam(', 'slamLipPace']) expect(text.includes(w), `${f}: ${w}`).toBe(false); }
    const marks: string[] = [], walk = (d: string): void => { for (const n of readdirSync(d)) { const p = path.join(d, n); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(n) && !/\.test\./.test(n) && /felSlam/.test(readFileSync(p, 'utf8'))) marks.push(n); } }; walk(LIB);
    expect(marks.sort(), 'who marks a ball').toEqual(['rimReach.ts', 'slamOver.ts']); expect([...files].filter((f) => f.endsWith('slamOver.ts')).length).toBe(1);
  });
  it('its ball and its arms are the same number for number at any value of them', async () => {
    const off = await contest([0, 0, 0]); expect(off.length).toBeGreaterThan(5000); expect(off.every(Number.isFinite)).toBe(true);
    for (const v of [[1, 1, 1], [1, 0, 0], [0, 1, 0], [0, 0, 1]]) expect((await contest(v)).findIndex((q, i) => !Object.is(q, off[i])), String(v)).toBe(-1);
    expect((await contest([0, 1, 0], true)).some((q, i) => q !== off[i]), 'and the measure sees a marked ball').toBe(true);
  }, 120_000);
});

describe('the locked modes', () => {
  afterEach(() => setRunningMode(null));
  it.each([['karate', false], ['physics_arena', false], ['onevone', true], ['threevthree', true]])('%s: the three dunk switches as shipped', (mode, on) => {
    setRunningMode(mode); expect(slamReach()).toBe(on); expect(slamOver()).toBe(on);
    const rim = { x: 0, z: -0.6 }, me = { skeleton: { bones: [] }, root: { position: { x: 0, z: -0.1 }, metadata: null } } as unknown as Parameters<typeof madeBallExit>[2][number];
    const v = netExitVelocity('dunk'), w = madeBallExit('dunk', rim, [me], false); if (on) expect(w).not.toEqual(v); else expect(w).toEqual(v);
  });
});

/** The body and the way of the ball are only ever changed by rimReach.ts and madeBallWay.ts, and a ball is only ever marked by rimReach.ts: a mode that loads neither has its old dunk at any value. */
describe('the other modes', () => {
  it.each([['DunkDuelMode'], ['KarateEndlessMode'], ['PhysicsArenaMode'], ['PhysicsArena3v3Mode'], ['PhysicsArena3ptMode'], ['PhysicsArenaSoccerMode'], ['PhysicsArenaSoccer3v3Mode']])('%s loads nothing that moves the dunk', (mode) => {
    const f = [...contestFiles(mode)].map((q) => path.basename(q)); expect(f.length).toBeGreaterThan(20); expect(f).not.toContain('rimReach.ts'); expect(f).not.toContain('madeBallWay.ts');
  });
  it('and the walk does find them where they are loaded', () => { const f = [...contestFiles('OneVOneMode')].map((q) => path.basename(q)); expect(f).toContain('rimReach.ts'); expect(f).toContain('madeBallWay.ts'); });
});
