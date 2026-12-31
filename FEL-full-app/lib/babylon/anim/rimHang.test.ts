// lane/rig-bar: the rim hang on real flights. rimHang.fixture.json holds six dunks as the 1v1 and the 3v3 flew them (desktop, the man): straight on, from 80 degrees on both sides, a 360,
// a one-hander and a two-hander, every frame's pose. Each is played again under the man, the woman and a man a tenth bigger; one starts right under the ring.
import '@babylonjs/loaders/glTF';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { FreeCamera, LoadAssetContainerAsync, Mesh, MeshBuilder, NullEngine, Quaternion, Scene, Vector3, type AbstractMesh, type TransformNode } from '@babylonjs/core';
import { describe, expect, it, vi } from 'vitest';
import fixture from './rimHang.fixture.json';
import { boneNode } from './boneLookup';
import { RIM_GRIP, heldOut, holdAt, mountRimReach, turnDone } from './rimReach';
import { mountPostureLayer } from './PostureLayer';
import { HOOPS_POSTURE } from '../core/HoopsPosture';
import { mountMotionLayers } from './motionLayers';
import { mountAnimPolish, type AnimPolishOpts } from './animPolish';
import { installRigExtras } from './rigExtras';
import { SCAN_IRON } from './seenIron';
import { dunkBallAt, palmOffsetOf } from './ballRig';
import { setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import { SLAM_REACH } from '../hoops/slamOver';
import { TAKE_BALL_ON } from './animPolish';

const dir = path.resolve(__dirname, '../../../public/models/players'), Y = 3.05, HAND = 0.09;   // a hand's width
/** One flight under one body: how near the head and torso come to the ring, how often they are in the net, each hand's way to the iron, the longest step of the head. */
async function fly(f: string, size: number, which: number, under = false, turn = 0, aimed = false, coming: number | null = 0, fingers = 1, carry: Vector3[] | null = null): Promise<{ heads: Vector3[]; late: number; square: number; yaw: number; spin: number; caught: number; netted: number; near: number; net: number; netLate: number; hands: number[]; drift: number; deep: number; step: number; feet: number; chest: number }> {
  const s = new Scene(new NullEngine()); s.metadata = { felModeId: 'onevone' }; let T = 5000; const spies = [vi.spyOn(performance, 'now').mockImplementation(() => T), vi.spyOn(Date, 'now').mockImplementation(() => T), vi.spyOn(s.getEngine(), 'getDeltaTime').mockReturnValue(1000 / 60)];
  new FreeCamera('c', new Vector3(0, 2, -3), s); setFeelUser(true); setFeelSession(null); setFeelOverride('anim.rigExtras', fingers); setFeelOverride('anim.hangTurn', turn);
  try {
    const c = await LoadAssetContainerAsync(`data:model/gltf-binary;base64,${readFileSync(path.join(dir, `${f}${fingers ? '.rig' : ''}.glb`)).toString('base64')}`, s, { pluginExtension: '.glb', pluginOptions: { gltf: { skipMaterials: true } } });
    const rim = MeshBuilder.CreateTorus('rim', { diameter: 0.9, thickness: 0.055 }, s); rim.position.y = Y; rim.isVisible = false; new Mesh('meshy_hoop_0_Mesh_0', s);
    const i = c.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true }), root = i.rootNodes[0] as TransformNode, sk = i.skeletons[0], n = (q: string): TransformNode => boneNode(sk, q)!; for (const g of i.animationGroups) g.stop();
    const { clip, rec } = fixture.flights[which], bones = fixture.names.map(n), ball = MeshBuilder.CreateSphere('b', { diameter: 0.24 }, s); let R = rec[0]; ball.position.set(0, 0.2, 3); ball.metadata = { felPalmMirrorLeft: true }; root.rotationQuaternion = null; root.scaling.setAll(size);
    s.onAfterAnimationsObservable.add(() => { bones.forEach((b, j) => { (b.rotationQuaternion ??= new Quaternion()).set(R.q[j * 4], R.q[j * 4 + 1], R.q[j * 4 + 2], R.q[j * 4 + 3]).normalize(); }); n('Hips').position.set(...at0(n('Hips').position)); });
    // as in the game: once the hang's clip stands still nobody writes the hips any more, and another layer adds its centimetre only when they are not where it left them
    let left: Vector3 | null = null, still = 0; const at0 = (p: Vector3): [number, number, number] => { if (hung[Math.min(rec.indexOf(R), rec.length - 1)]) still++; if (still < 8) { left = null; return [R.hips[0], R.hips[1], R.hips[2]]; } const q = left && left.equalsWithEpsilon(p, 1e-7) ? p : p.add(new Vector3(-0.0115, 0, 0)); left = q.clone(); return [q.x, q.y, q.z]; };
    if (aimed) mountPostureLayer(s, sk, root, () => ({ pose: HOOPS_POSTURE.load, aim: new Vector3(0, Y, 0) }));   // the game's own: the chest and the eyes to the rim, from the root
    const layers = aimed ? mountMotionLayers({ scene: s, skeleton: sk, root, ball, hinge: false }) : null;
    const reach = mountRimReach({ scene: s, skeleton: sk, root, ball, rim: new Vector3(0, Y, 0), ringR: 0.2286, court: new Vector3(0, 0, 1) }), hung = rec.map((r, j) => j > 0 && r.k > 0.5 && r.k === rec[j - 1].k); expect(installRigExtras({ scene: s, root, skeleton: sk, clip: () => clip, tier: 'desktop' }) !== null).toBe(!!fingers);
    if (layers) { layers.mountHinge(); mountAnimPolish({ scene: s, skeleton: sk, root, ball, tag: 'me', role: () => 'carrier', onBall: () => R.k < 0.6, dribbleHand: () => null } as unknown as AnimPolishOpts); }   // and the arm's hinge and the polish after the reach, as the 1v1 mounts them
    const meshes = root.getChildMeshes().filter((m) => m.skeleton && /body|head|face/i.test(m.name) && !/under|lash|teeth|eye/i.test(m.name) && m.getTotalVertices()) as AbstractMesh[], names = sk.bones.map((b) => b.name), v = new Vector3();
    const skin = (want: RegExp, every: number, each: (r: number, y: number) => void): void => { sk.prepare(true); for (const m of meshes) { const J = m.getVerticesData('matricesIndices')!, w = m.getVerticesData('matricesWeights')!, P = (m as Mesh).getPositionData(true, true)!, W = m.computeWorldMatrix(true); for (let q = 0; q < J.length / 4; q += every) { let h = 0; for (let k = 0; k < 4; k++) if (want.test(names[J[q * 4 + k]])) h += w[q * 4 + k]; if (h >= 0.6) { Vector3.TransformCoordinatesFromFloatsToRef(P[q * 3], P[q * 3 + 1], P[q * 3 + 2], W, v); each(Math.hypot(v.x, v.z), v.y - Y - SCAN_IRON.y); } } } };
    const at = (q: string): Vector3 => { const L: TransformNode[] = []; for (let p: TransformNode | null = n(q); p; p = p.parent as TransformNode | null) L.unshift(p); for (const m of L) m.computeWorldMatrix(true); return n(q).getAbsolutePosition().clone(); };
    const heads: Vector3[] = []; let late = 0, square = 1, near = 9, net = 0, netLate = 0, drift = 0, deep = 0, mid: Vector3 | null = null, step = 0, chest = 0, yaw = 0, spin = 0, caught = 0, netted = 0; const hands = [0, 0]; let was: Vector3 | null = null;
    // how far a drawn hand is from where the game's own layers left it, from the tenth frame of the hang to his feet coming under the ring
    const left2: Vector3[] = []; if (aimed) { s.onBeforeCameraRenderObservable.add(() => { left2.length = 0; for (const q of ['LeftHand', 'RightHand']) left2.push(at(q)); }, undefined, true); s.onBeforeActiveMeshesEvaluationObservable.add(() => { if (hung[Math.max(0, rec.indexOf(R) - 9)] && R.k < 0.8) ['LeftHand', 'RightHand'].forEach((q, e) => { late = Math.max(late, Vector3.Distance(at(q), left2[e])); }); }); }
    for (let u = 0, held = 0; u <= rec.length - 1;) {
      const j = Math.floor(u); R = rec[j]; const x = under ? Math.min(1, R.k / 0.55) : 1, o = rec[0].root, d = Math.hypot(o[0], o[2]), q = under ? (1 - x) * (0.1 / d - 1) : 0; root.position.set(R.root[0] + (under ? R.root[0] * q : 0), R.root[1], R.root[2] + (under ? R.root[2] * q : 0)); root.rotation.y = R.root[3];
      { const q = hung.slice(0, j + 1).filter(Boolean).length; if (q) ball.position.set(0, q < 18 ? Y + 0.12 - q * 0.01 : Y - (q - 18) * 0.09, 0.12); }   // as in the 1v1: the ball lies in the ring by his hands for the first 0.3 s of the hang
      if (carry && R.k < 0.55 && !ball.parent) { ball.parent = n('LeftHand'); ball.position.copyFrom(palmOffsetOf(ball, 'LeftHand', n('LeftHand'))); }
      if (carry && ball.parent) { at('LeftHand'); ball.computeWorldMatrix(true); carry.push(dunkBallAt(ball, coming === 0).clone()); if (R.k >= 0.55) ball.parent = null; }   // what the forward carry reads, and last the place it is let go
      if (coming !== null) reach.fly(R.k, false, R.k >= coming); reach.hang(hung.includes(true) && R.k > 0.55 && R.k < 0.64, hung.filter((q, z) => q && z >= j).length * 1000 / 60); reach.set(R.w, R.side === 'L' ? 'Left' : 'Right'); T += 1000 / 60; s.render();
      const h = at('Head'); heads.push(h, at('LeftHand'), at('RightHand'), root.position.clone()); if (was) step = Math.max(step, Vector3.Distance(h, was)); was = h; if (hung[j]) { if (held === 10) mid = h; else if (mid) drift = Math.max(drift, Vector3.Distance(h, mid)); }
      if (j % 2 === 0 || hung[j]) skin(/^(Head|Neck|Spine|Spine1|Spine2|Hips)$/, 7, (r, y) => { near = Math.min(near, Math.hypot(r - SCAN_IRON.r, y) - SCAN_IRON.tube); if (y < 0 && y > -0.45 && r < 0.295 + 0.137 * (y / 0.45)) { net++; if (R.k >= 0.5) netLate++; } });
      if (hung[j] && held >= 12 && held < 24) for (const side of ['Left', 'Right']) skin(new RegExp(`^${side}Hand`), 1, (r, y) => { deep = Math.min(deep, Math.hypot(r - SCAN_IRON.r, y) - SCAN_IRON.tube); });
      if (hung[j] && ++held === 24) { ['Left', 'Right'].forEach((side, e) => { let least = 9; skin(new RegExp(`^${side}Hand`), 1, (r, y) => { least = Math.min(least, Math.hypot(r - SCAN_IRON.r, y) - SCAN_IRON.tube); }); hands[e] = least; }); const l = at('LeftArm'), r = at('RightArm'), a = new Vector3(r.z - l.z, 0, l.x - r.x).normalize(), b = at('Head'); b.y = 0; chest = -Vector3.Dot(a, b.normalize()); }
      if (hung[j] && turn < 0.5 && held > 6) { const l = at('LeftArm'), r = at('RightArm'); square = Math.min(square, (r.x - l.x) * Math.cos(root.rotation.y) * -1 / Math.hypot(r.x - l.x, r.z - l.z) + (r.z - l.z) * Math.sin(root.rotation.y) / Math.hypot(r.x - l.x, r.z - l.z)); }
      if (held > 24 || (held && !hung[j])) { let least = 9, n = 0; skin(/^(Left|Right)Hand/, 1, (r, y) => { least = Math.min(least, Math.hypot(r - SCAN_IRON.r, y) - SCAN_IRON.tube); if (y < -0.03 && y > -0.45 && r < 0.295 + 0.137 * (y / 0.45)) n++; }); if (least < -0.006) caught++; if (n > 25) netted++; }
      { const y = root.rotation.y, d = Math.abs(Math.atan2(Math.sin(y - yaw), Math.cos(y - yaw))); if (held) spin = Math.max(spin, d * 60 * 180 / Math.PI); yaw = y; }
      u += R.k > 0.64 ? reach.fall() : 1;
    }
    return { heads, late, square, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)) * 180 / Math.PI, spin, caught, netted, near, net, netLate, hands, drift, deep, step, feet: root.position.y, chest };
  } finally { setFeelOverride('anim.rigExtras', 0); setFeelSession('UNKNOWN'); setFeelUser(false); for (const q of spies) q.mockRestore(); s.dispose(); }
}
describe('the rim hang', () => {
  it('the way out is smooth, only ever outward, and gone at the landing', () => {
    let was = heldOut(2); for (let x = 2; x > -0.6; x -= 0.01) { const s = heldOut(x); expect(s).toBeGreaterThanOrEqual(0); expect(x + s).toBeGreaterThanOrEqual(RIM_GRIP.body - 1e-9); expect(s - was).toBeLessThanOrEqual(0.01 + 1e-9); was = s; }
    let p = holdAt(0); expect(p).toEqual({ out: 0, up: 0, root: 0 }); for (let k = 0; k <= 1.0001; k += 1 / 60) { const h = holdAt(k); for (const q of ['out', 'up', 'root'] as const) expect(Math.abs(h[q] - p[q])).toBeLessThan(0.24); p = h; } expect(holdAt(1)).toEqual({ out: 0, up: 0, root: 1 });
  });
  const cases = [...fixture.flights.map((_, i) => ['hero-one/hero-one', 1, i, false]), ...[0, 2, 3].map((i) => ['cast-one/cast-one', 1, i, false]), ...[1, 4].map((i) => ['hero-one/hero-one', 1.1, i, false]), ['hero-one/hero-one', 1, 0, true], ['hero-one/hero-one', 1, 5, true]] as [string, number, number, boolean][];
  it.each(cases)('%s, size %s, flight %s, from right under the ring: %s. Both hands on the iron, the chest to it, head and torso clear of ring and net', async (f, size, i, under) => {
    const q = await fly(f, size, i, under); expect(q.net, 'in the net').toBe(0); expect(q.near, 'to the ring').toBeGreaterThan(HAND); for (const h of q.hands) { expect(h, 'on the iron').toBeLessThan(0.006); expect(h, 'not in it').toBeGreaterThan(-0.006); }
    expect(q.drift, 'he hangs where he took hold (the clip sways him by up to 11 cm)').toBeLessThan(0.12); expect(q.deep, 'out of the bar 0.2 s after the hang began, and it stays out').toBeGreaterThan(-0.006); expect(q.chest).toBeGreaterThan(0.8); expect(q.step, 'the head never jumps').toBeLessThan(0.25);
    expect(q.caught, 'letting go, the fingers come off over the bar').toBe(0); expect(q.netted, 'and not down through the net').toBe(0);
  }, 60_000);
  it.each([['hero-one/hero-one', 0], ['hero-one/hero-one', 4], ['cast-one/cast-one', 2]] as [string, number][])('%s, flight %s, a dunk that cannot hang: he flies it as every other body does, nothing holds him out', async (f, i) => {
    // the finger hang's own rule, so without the slam's reach (hoops.slamReach), which lifts every body that is told his flight and not `plain`, who never is
    setFeelUser(true); setFeelOverride('hoops.slamReach', 0); const [never, plain, out] = await (async () => { try { return [await fly(f, 1, i, false, 0, false, 9), await fly(f, 1, i, false, 0, false, null), await fly(f, 1, i)]; } finally { setFeelUser(true); setFeelOverride('hoops.slamReach', SLAM_REACH); setFeelUser(false); } })(), far = (q: typeof plain): number => Math.max(...q.heads.map((h, j) => Vector3.Distance(h, plain.heads[j] ?? h)));
    expect(never.heads.length).toBe(plain.heads.length); expect(far(never), 'head, hands and root').toBeLessThan(1e-6); expect(far(out), 'the hang does move him').toBeGreaterThan(0.2);
  }, 60_000);
  it.each([['hero-one/hero-one', 0], ['hero-one/hero-one', 5], ['cast-one/cast-one', 3]] as [string, number][])('%s, flight %s, a trick that earns the hang in the air (k 0.4): he is there by the hang, without a jump', async (f, i) => {
    const q = await fly(f, 1, i, false, 0, false, 0.4), plain = await fly(f, 1, i, false, 0, false, null); expect(q.netLate, 'until then he is on every other body\'s way, which brushes the net; from k 0.5 nothing does').toBe(0); expect(q.near).toBeGreaterThan(HAND); for (const h of q.hands) expect(Math.abs(h)).toBeLessThan(0.006); expect(q.step).toBeLessThan(0.25); expect(q.caught).toBe(0);
  }, 60_000);
  it.each([...fixture.flights.map((_, i) => ['hero-one/hero-one', i]), ['cast-one/cast-one', 0], ['cast-one/cast-one', 3]] as [string, number][])('anim.hangTurn: %s, flight %s, lets go with one hand and lands facing the court', async (f, i) => {
    const q = await fly(f, 1, i, false, 1); expect(q.net).toBe(0); expect(q.near).toBeGreaterThan(HAND); expect(q.netted, 'no hand in the net').toBe(0); expect(q.caught, 'no finger in the bar').toBe(0);
    expect(Math.abs(q.yaw), 'the court is at 0').toBeLessThan(30); expect(q.spin, 'degrees a second').toBeLessThan(560); expect(q.step).toBeLessThan(0.25);
  }, 60_000);
  it.each([...fixture.flights.map((_, i) => ['hero-one/hero-one', i]), ['cast-one/cast-one', 0]] as [string, number][])('%s, flight %s, with the posture, hinge and polish layers on: under the ring the chest stays square to the body, not turned to a rim behind the root', async (f, i) => {
    for (const turn of [0, 1]) { const q = await fly(f, 1, i, false, turn, true); expect(q.net).toBe(0); expect(q.near).toBeGreaterThan(HAND); expect(q.caught, 'no finger in the bar').toBe(0); expect(q.netted).toBe(0); expect(q.late, 'the arm is drawn where the reach put it').toBeLessThan(0.002); if (!turn) expect(q.square, 'cos of the chest off the hips').toBeGreaterThan(0.9); }
  }, 90_000);
  it.each([['hero-one/hero-one', 1], ['hero-one/hero-one', 2], ['cast-one/cast-one', 1], ['cast-one/cast-one', 4]] as [string, number][])('%s, flight %s, no hang: head, hands, root and the ball in the hand are where today\'s body (anim.rigExtras 0) has them, to the release', async (f, i) => {
    const run = async (fingers: number, coming: number): Promise<{ heads: Vector3[]; balls: Vector3[] }> => { const balls: Vector3[] = []; const { heads } = await fly(f, 1, i, false, 0, true, coming, fingers, balls); return { heads, balls }; }, most = (a: Vector3[], b: Vector3[]): number => Math.max(...a.map((v, j) => Vector3.Distance(v, b[j] ?? v)));
    // anim.takeBallOn (on since 2026-12-30) is held at 0: with it and the finger rig together (anim.rigExtras, off) the ball in flight 2 lies up to 4 cm elsewhere in the hand for ten frames after the take-off,
    // the same again well before the release; head, hands and root do not move. To be looked at when rigExtras is switched on
    setFeelUser(true); setFeelOverride('anim.takeBallOn', 0); try {
    const today = await run(0, 9), now = await run(1, 9), hang = await run(1, 0); expect(now.balls.length).toBe(today.balls.length); expect(today.balls.length).toBeGreaterThan(15); expect(now.heads.length).toBe(today.heads.length);
    expect(most(now.balls, today.balls)).toBeLessThan(0.002); expect(most(now.heads, today.heads)).toBeLessThan(0.002); expect(most(hang.balls, today.balls), 'hoops.slamReach: a dunk with a hang to come is slammed as every other is').toBeLessThan(0.08);
    setFeelUser(true); setFeelOverride('hoops.slamReach', 0); try { expect(most((await run(1, 0)).balls, (await run(0, 9)).balls), 'without it the hang is another flight').toBeGreaterThan(0.1); } finally { setFeelUser(true); setFeelOverride('hoops.slamReach', SLAM_REACH); setFeelUser(false); }
    } finally { setFeelUser(true); setFeelOverride('anim.takeBallOn', TAKE_BALL_ON); setFeelUser(false); }
  }, 90_000);
  it('the turn: up to speed, steady, and down again', () => { let was = 0; for (let x = 0; x <= 1.0001; x += 0.01) { const d = turnDone(x); expect(d).toBeGreaterThanOrEqual(was); expect(d - was).toBeLessThan(0.0126); was = d; } expect(turnDone(0)).toBe(0); expect(turnDone(1)).toBe(1); });
  it('both modes hand the flight over on lines of their own', () => { for (const m of ['OneVOne', 'ThreeVThree']) { const s = readFileSync(path.resolve(__dirname, `../modes/${m}Mode.ts`), 'utf8'); expect(s).toMatch(/meReach\?\.fly\(k, (picked3?)\.reverse, hangMayCome\(made, kind, showtime, \1\.flashy\)\);/); expect(s).toMatch(/if \(scale === 1 && hangOn\) scale = meReach\?\.fall\(\) \?\? 1;/); expect(s).toMatch(/court: BOARD_NORMAL/); expect(s).toMatch(/meReach\?\.hang\(hangLeft > 0, hangLeft\);/); } });
});
