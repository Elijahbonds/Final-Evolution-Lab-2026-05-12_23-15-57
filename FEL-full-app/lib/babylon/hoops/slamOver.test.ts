// lane/hoops-p4-fix: a dunk's ball goes over the iron with the hand and straight through, on flights the 1v1 and the 3v3 flew (rimHang.fixture.json: every frame's pose).
import '@babylonjs/loaders/glTF';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { FreeCamera, LoadAssetContainerAsync, MeshBuilder, NullEngine, Quaternion, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import { describe, expect, it, vi } from 'vitest';
import fixture from '../anim/rimHang.fixture.json';
import { boneNode } from '../anim/boneLookup';
import { mountRimReach, rimReachWeight } from '../anim/rimReach';
import { installRigExtras } from '../anim/rigExtras';
import { ballGathering, dunkBallAt, gatherBallToHand } from '../anim/ballRig';
import { mountBallCarry } from '../anim/ballCarry';
import { driveDunkPos, handForward, handShiftTarget, stepShift } from '../core/DriveFlight';
import { madeBallExit } from './madeBallWay';
import { playBallWorld } from '../core/playFramePoint';
import { handOnBall } from './blocks';
import { ringClearance, ringDistance, startFlush, stepFlush, type FlushState } from '../core/RimFlush';
import { setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import { SLAM_LIFT, SLAM_LIP_PACE, slamLipPace, slamPlayBall } from './slamOver';

const RIM = new Vector3(0, 3.05, 0), R = 0.2286, B = 0.12, K = 0.55;
const file = (f: string): string => `data:model/gltf-binary;base64,${readFileSync(path.resolve(__dirname, '../../../public/models/players', f)).toString('base64')}`;
/** One plain dunk flown again: where the ball is let go (out from the ring's middle, over its plane), the frames until it is down in the net, the hand's longest step. */
async function dunk(which: number, on: number, f = 'hero-one/hero-one.glb', fingers = 0, scale = 1, clear = 0, man: Vector3 | null = null, push = 0, hangs = 0, right = false): Promise<{ turns: number[]; stop: number; out: number; over: number; frames: number; step: number; balls: Vector3[]; wrist: number; head: number; long: number; apart: number; going: boolean; gaps: number[]; pops: number; heads: number[]; plays: Vector3[]; roots: Vector3[]; hips: number[]; ks: number[]; hung: number[]; hands: Vector3[]; drops: number[]; steps: number[] }> {
  const s = new Scene(new NullEngine()); s.metadata = { felModeId: 'onevone' }; let T = 5000; const spies = [vi.spyOn(performance, 'now').mockImplementation(() => T), vi.spyOn(s.getEngine(), 'getDeltaTime').mockReturnValue(1000 / 60)];
  new FreeCamera('c', new Vector3(0, 2, -3), s); setFeelUser(true); setFeelSession(null); setFeelOverride('anim.rigExtras', fingers); setFeelOverride('hoops.slamOver', on ? 1 : 0); setFeelOverride('hoops.slamReach', on > 1 ? 1 : 0); setFeelOverride('hoops.madeBallClear', clear);
  try {
    const c = await LoadAssetContainerAsync(file(f), s, { pluginExtension: '.glb', pluginOptions: { gltf: { skipMaterials: true } } }), i = c.instantiateModelsToScene((q) => q, false, { doNotInstantiate: true }); for (const g of i.animationGroups) g.stop();
    const root = i.rootNodes[0] as TransformNode, sk = i.skeletons[0], n = (q: string): TransformNode => boneNode(sk, q)!, holds = right ? 'RightHand' : 'LeftHand', hand = n(holds), bones = fixture.names.map(n), { clip, rec } = fixture.flights[which]; const body = man ? new TransformNode('man', s) : null; body?.position.copyFrom(man!); root.rotationQuaternion = null; root.scaling.scaleInPlace(scale);
    const ball = MeshBuilder.CreateSphere('b', { diameter: 2 * B }, s); ball.metadata = { felPalmMirrorLeft: true }; let r = rec[0], still = false, sway = 0, swayed = NaN; const hung: number[] = [], hands: Vector3[] = [], drops: number[] = []; let el0: Vector3 | null = null, hd0: Vector3 | null = null;
    s.onAfterAnimationsObservable.add(() => { if (still) return; bones.forEach((b, j) => { (b.rotationQuaternion ??= new Quaternion()).set(r.q[j * 4], r.q[j * 4 + 1], r.q[j * 4 + 2], r.q[j * 4 + 3]).normalize(); }); if (!(hangs === -2 && ease > 0)) n('Hips').position.set(r.hips[0], r.hips[1], r.hips[2]); else if (ease <= 7) n('Hips').position.copyFrom(from0); });   // the clip that fades out still writes its own hips
    if (hangs) s.onAfterAnimationsObservable.add(() => { const p = n('Hips').position; if (p.x !== swayed) sway = p.x; p.x = swayed = sway + 0.012; });   // the breathing layer: what it did not write itself it takes for a new pose
    const reach = mountRimReach({ scene: s, skeleton: sk, root, ball, rim: RIM, ringR: R, court: new Vector3(0, 0, 1), others: () => (body ? [body] : []) }); if (fingers) expect(installRigExtras({ scene: s, root, skeleton: sk, clip: () => clip, tier: 'desktop' })).not.toBeNull();
    let stop = 0; const turns: number[] = [], joints = ['LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand'].map(n), before: Quaternion[] = []; s.onAfterRenderObservable.add(() => { joints.forEach((q, j) => { const u = q.rotationQuaternion!; if (before[j] && r.k > 0) turns.push(2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(u, before[j])))) * 180 / Math.PI); before[j] = u.clone(); }); });
    let ease = 0; const from0 = new Vector3(), rest0 = n('Hips').position.clone(), steps: number[] = []; let hipWas: Vector3 | null = null;
    if (hangs === -2) s.onBeforeRenderObservable.add(() => { if (ease > 0 && ease <= 7) { Vector3.LerpToRef(from0, rest0, ease / 7, n('Hips').position); ease++; } });   // CharacterAnimator.riseFor (2026-12-28)
    if (push) s.onAfterAnimationsObservable.add(() => { root.position.z -= push; });   // live, the body's own run-up speed moves the root on after the pose is made
    const at = (q: TransformNode): Vector3 => { const L: TransformNode[] = []; for (let p: TransformNode | null = q; p; p = p.parent as TransformNode | null) L.unshift(p); for (const m of L) m.computeWorldMatrix(true); return q.getAbsolutePosition().clone(); };
    const carry = mountBallCarry({ scene: s, ball, root, skeleton: sk, hoops: true }); void carry;   // as the 1v1 mounts it: it keeps a held ball to a speed
    const from = { x: rec[0].root[0], z: rec[0].root[2] }, balls: Vector3[] = [], plays: Vector3[] = [], roots: Vector3[] = [], hips: number[] = [], ks: number[] = [], gaps: number[] = [], heads: number[] = []; let pops = 0, prevHip: Vector3 | null = null, prevGo: Vector3 | null = null, fall: Vector3 | null = null, flyV: { x: number; y: number; z: number } | null = null, apart = 0, going = false, long = 0, len0 = 0, hw = 0, wrist = 0, head = -9, shift = 0, st: FlushState | null = null, out = 0, over = 0, frames = 0, step = 0, was: Vector3 | null = null;
    root.position.set(rec[0].root[0], 0, rec[0].root[2]); root.rotation.y = rec[0].root[3]; T += 1000 / 60; s.render(); { const h = at(hand); ball.position.set(h.x, h.y - 0.35, h.z); } gatherBallToHand(ball, sk, holds);   // off the dribble, a forearm under the hand
    for (const q of rec) {
      const stays = r !== q && r.k === q.k && r.k > 0; if (stays && hangs >= 0) { was = null; continue; } r = q; at(hand); ball.computeWorldMatrix(true);   // a hang's still frames are left out: this is the dunk nobody hangs from (and across the cut, where his body has turned up to 160 degrees meanwhile, no step is measured)
      if (ball.parent && q.k <= K) shift = stepShift(shift, handShiftTarget(handForward(from, RIM, root.position, slamPlayBall(ball)?.at ?? dunkBallAt(ball, false)), q.k, K));   // as the modes do
      const p = driveDunkPos(from, RIM, { x: 0, z: 0.5 }, q.k, K, shift); root.position.set(p.x, q.root[1], p.z); root.rotation.y = q.root[3]; reach.fly(q.k, false, fingers > 0 && hangs < 0); if (hangs === -2 && stays && !ease) { reach.settle(); from0.copyFrom(n('Hips').position); ease = 1; } if (hangs === -2 && !stays && ease) ease = 0; if (hangs < 0) reach.hang(stays, 400); reach.set(rimReachWeight(q.k, K, false)); if (stays) { T += 1000 / 60; s.render(); hands.push(at(hand)); { const c = at(n('Hips')); hung.push(c.y); if (hipWas) steps.push(Vector3.Distance(c, hipWas)); hipWas = c; } continue; }
      if (ball.parent && q.k >= K) { const go = balls[balls.length - 1].clone(); ball.parent = null; ball.position.copyFrom(go); st = startFlush(go, RIM, R, B, 4.2, 4.2, slamLipPace()); out = Math.hypot(go.x, go.z); over = go.y - RIM.y; wrist = hw - RIM.y; }
      T += 1000 / 60; s.render(); const h = at(hand); hw = h.y; { const a = at(n('LeftArm')), b = at(n('LeftForeArm')), l = Vector3.Distance(a, b) + Vector3.Distance(b, h); len0 ||= l; long = Math.max(long, Math.abs(l - len0)); } head = Math.max(head, at(n('Head')).y - RIM.y); if (was && q.k > 0.3 && q.k < 0.8) step = Math.max(step, Vector3.Distance(h, was)); was = h;
      { const q0 = at(n('Head')), q1 = at(n('Neck')); heads.push(Math.min(Math.hypot(q0.x, q0.z), Math.hypot(q1.x, q1.z))); }
      { const c = at(n('Hips')); if (prevHip) { const v = c.subtract(prevHip); v.y = 0; if (prevGo && q.k < 0.64) pops = Math.max(pops, Vector3.Distance(v, prevGo)); prevGo = v; } prevHip = c; }
      if (st && !ball.parent) {   // the ball after the let-go, beside the body as it is drawn: how near its skin comes to him under the net
        if (st.phase !== 'free') { if (st.phase === 'lip') frames++; stepFlush(st, RIM, R, B, 1 / 60); fall = new Vector3(st.pos.x, st.pos.y, st.pos.z); } else if (fall) { flyV ??= madeBallExit('dunk', RIM, [{ skeleton: sk, root }], false); flyV.y -= 9.81 / 60; fall.addInPlaceFromFloats(flyV.x / 60, flyV.y / 60, flyV.z / 60); }
        if (fall && fall.y < RIM.y - 0.15) gaps.push(Math.min(...([['Hips', 'Neck', 0.13, 0], ['Neck', 'Head', 0.1, 0.1], ['LeftUpLeg', 'LeftLeg', 0.08, 0], ['RightUpLeg', 'RightLeg', 0.08, 0], ['LeftArm', 'LeftForeArm', 0.05, 0], ['RightArm', 'RightForeArm', 0.05, 0], ['LeftForeArm', 'LeftHand', 0.04, 0.08], ['RightForeArm', 'RightHand', 0.04, 0.08]] as const).map(([a, b, thick, on]) => { const u = at(n(a)), v = at(n(b)), d = v.subtract(u), l = d.length(); v.addInPlace(d.scale(on / l)); const w = v.subtract(u), t = Math.max(0, Math.min(1, Vector3.Dot(fall!.subtract(u), w) / w.lengthSquared())); return Vector3.Distance(fall!, u.add(w.scale(t))) - thick - B; })));
      }
      if (hangs && !hung.length && q.k >= 0.62) { still = true; for (let j = 0; j < hangs; j++) { reach.fly(q.k, false, true); reach.hang(true, 400); reach.set(rimReachWeight(q.k, K, false)); T += 1000 / 60; s.render(); hung.push(at(n('Hips')).y); } still = false; reach.hang(false); }
      if (hangs < 0 && hands.length) { const e = at(n('LeftForeArm')).subtract(root.position), g = at(hand).subtract(root.position); if (el0 && hd0) drops.push(Math.max(Vector3.Distance(e, el0), Vector3.Distance(g, hd0))); el0 = e; hd0 = g; }   // on the way down: the arm's step, past the body's own fall
      ks.push(q.k); roots.push(root.position.clone()); hips.push(at(n('Hips')).y);
      if (ball.parent) { ball.computeWorldMatrix(true); plays.push(playBallWorld(ball, false).clone()); balls.push(dunkBallAt(ball, false).clone()); apart = Vector3.Distance(balls[balls.length - 1], h); going = ballGathering(ball); }
    }
    if (man === null) { r = { ...r, q: rec[0].q }; const m = turns.length; for (let t = 0; t < 34; t++) { s.animationTimeScale = t < 4 ? 0.05 : 1; T += 1000 / 60; s.render(); if (t === 3) stop = Math.max(...turns.slice(m)); } }   // the landing: another clip's pose, and the hit's stop with it (4 frames in which the game all but stands); half a second later the arms are to be in that pose
    for (; st && st.phase === 'lip' && frames < 90; frames++) stepFlush(st, RIM, R, B, 1 / 60);
    return { out, over, frames, step, balls, wrist, head, long, apart, going, gaps, pops, heads, plays, roots, hips, ks, hung, hands, drops, steps, turns, stop };
  } finally { setFeelOverride('anim.rigExtras', 0); setFeelOverride('hoops.slamOver', 0); setFeelOverride('hoops.slamReach', 0); setFeelOverride('hoops.madeBallClear', 0); setFeelSession('UNKNOWN'); setFeelUser(false); for (const q of spies) q.mockRestore(); s.dispose(); }
}
describe('hoops.slamOver', () => {
  it.each(fixture.flights.map((_, i) => [i]))('flight %s: the ball is let go at the ring, not a forearm under it, and is through at once', async (i) => {
    const off = await dunk(i, 0), pace = await dunk(i, 1), on = await dunk(i, 2);
    expect(on.wrist, 'the wrist, over the ring').toBeGreaterThan(-0.1); expect(off.wrist).toBeLessThan(-0.12); expect(on.over, 'the ball, over the ring').toBeGreaterThan(-0.1); expect(on.out).toBeLessThan(0.36); expect(on.frames, 'frames from the hand to the net').toBeLessThanOrEqual(6);
    expect(pace.frames).toBeLessThan(off.frames * 0.6); expect(pace.wrist, 'hoops.slamOver alone moves the ball only').toBeCloseTo(off.wrist, 6); expect(on.head - off.head, 'the body goes up by no more than the lift').toBeLessThan(SLAM_LIFT.most + 0.02); expect(on.long, 'no bone is stretched (m)').toBeLessThan(1e-4);
    expect(on.step, 'the hand never jumps (m a frame)').toBeLessThan(Math.max(0.36, off.step + 0.02)); expect(on.pops, 'nor does the body, sideways').toBeLessThan(Math.max(off.pops, 0.06) + 0.005); expect(on.going, 'the ball sits in the palm by then').toBe(false); expect(on.apart, 'wrist to ball (m)').toBeLessThan(0.16);
  }, 60_000);
  it.each([[1], [2]])('flight %s: a body with fingers slams a plain dunk where every other body does', async (i) => {
    const a = await dunk(i, 2), b = await dunk(i, 2, 'hero-one/hero-one.rig.glb', 1); expect(b.balls.length).toBe(a.balls.length); expect(Vector3.Distance(a.balls.at(-1)!, b.balls.at(-1)!), 'where it is let go (its own palm holds the ball a little further out on the way)').toBeLessThan(0.1);
  }, 60_000);
  it('is drawn only: a block meets the ball where it met it before, whoever jumps from wherever', async () => {
    let tries = 0, today = 0, now = 0, drawn = 0, differ = 0;
    for (const i of [0, 2, 3]) {
      const a = await dunk(i, 0), b = await dunk(i, 2), under = a.roots[a.ks.findIndex((q) => q >= K)];
      for (let g = 0; g < 360; g += 30) for (const r of [0.2, 0.45, 0.7, 0.95, 1.2, 1.6]) for (const kj of [0.1, 0.19, 0.28]) {   // the rim protector: from the first frame he may meet it to the let-go
        const hit = (l: Vector3[]): boolean => l.some((p, j) => a.ks[j] >= 0.34 && a.ks[j] < K && handOnBall({ x: under.x + r * Math.cos(g * Math.PI / 180), z: under.z + r * Math.sin(g * Math.PI / 180), jumpAge: (a.ks[j] - kj) * 0.55, handsUp: true }, p)), t = hit(a.balls), p = hit(b.plays);
        tries++; today += +t; now += +p; drawn += +hit(b.balls); differ += +(t !== p);
      }
    }
    expect(differ / tries, 'verdicts that change').toBeLessThan(0.06); expect(Math.abs(now - today) / today, 'blocks more or fewer').toBeLessThan(0.05); expect(drawn, 'read off the drawn ball there would be far fewer').toBeLessThan(today * 0.9);
  }, 120_000);
  it.each([[0], [2], [3]])('flight %s: the lift comes and goes without a jerk, and is gone at the landing', async (i) => {
    const a = await dunk(i, 0), b = await dunk(i, 2), up = b.hips.map((h, j) => h - a.hips[j]); let jerk = 0; for (let j = 2; j < up.length; j++) jerk = Math.max(jerk, Math.abs(up[j] - 2 * up[j - 1] + up[j - 2]));
    expect(jerk, 'its speed from one frame to the next (m a frame)').toBeLessThan(0.03); expect(Math.max(...up)).toBeLessThan(SLAM_LIFT.most + 0.02); expect(up[2], 'nothing at the take-off').toBeLessThan(1e-3); expect(up.at(-1)!, 'nothing at the landing').toBeLessThan(0.02);
  }, 60_000);
  it.each(fixture.flights.map((_, i) => [i]))('flight %s: he stands in front of the ring, not under it, and the ball drops past him', async (i) => {
    const a = await dunk(i, 0), b = await dunk(i, 2), from = b.ks.findIndex((k) => k >= 0.5), to = b.ks.findIndex((k) => k >= 0.72);
    expect(Math.min(...b.heads.slice(from, to)), 'head and neck from the ring\'s axis while the ball goes through (m)').toBeGreaterThan(0.27); expect(Math.min(...a.heads.slice(from, to)), 'today').toBeLessThan(0.25);
    expect(Math.min(...b.heads.slice(to)), 'and he comes down there, not back under the ball').toBeGreaterThan(0.25);
    expect(b.gaps.length).toBeGreaterThan(2); expect(Math.min(...b.gaps), 'the ball\'s skin from his body (m)').toBeGreaterThan(0.02);
    for (let j = 0; a.ks[j] < K; j++) expect(Vector3.Distance(a.roots[j], b.roots[j]), 'the body the plays read flies as it did, to the let-go').toBeLessThan(0.04);
  }, 60_000);
  it('and when his run-up goes on carrying him in after the pose is made, as it does live', async () => {
    const b = await dunk(4, 2, undefined, 0, 1, 0, null, 0.07), from = b.ks.findIndex((k) => k >= 0.5);
    expect(Math.min(...b.heads.slice(from)), 'head and neck from the ring\'s axis, let-go to the floor (m)').toBeGreaterThan(0.32); expect(Math.min(...b.gaps), 'the ball\'s skin from him, arms too (m)').toBeGreaterThan(0.02);
  }, 60_000);
  it('a hang on the rim: he stays where he is, for as long as he hangs (the lift was put on again every frame, and he rose 4 m)', async () => {
    const a = await dunk(0, 0, undefined, 0, 1, 0, null, 0, 22), b = await dunk(0, 2, undefined, 0, 1, 0, null, 0, 22);
    expect(b.hung.length).toBe(22); expect(Math.max(...b.hung) - b.hung[0], 'up, over the whole hang (m)').toBeLessThan(0.05); expect(Math.max(...b.hung) - Math.max(...a.hung), 'over today\'s hang (m)').toBeLessThan(SLAM_LIFT.most + 0.02);
  }, 60_000);
  it.each(fixture.flights.map((_, i) => [i]))('flight %s, its hang as recorded: the hand stays on the ring, it does not fly to and fro', async (i) => {
    const b = await dunk(i, 2, undefined, 0, 1, 0, null, 0, -1), h = b.hands; let fro = 0; for (let j = 2; j < h.length; j++) { const u = h[j].subtract(h[j - 1]), v = h[j - 1].subtract(h[j - 2]); if (Vector3.Dot(u, v) < 0) fro = Math.max(fro, Math.min(u.length(), v.length())); }
    const a = await dunk(i, 0, undefined, 0, 1, 0, null, 0, -1);
    expect(h.length).toBeGreaterThan(10); expect(fro, 'there and back again (m)').toBeLessThan(0.05);
    expect(b.drops.length).toBeGreaterThan(5); expect(Math.max(...b.drops), 'and it comes down with him about as fast as today (m a frame)').toBeLessThan(Math.max(...a.drops) + 0.05);
  }, 60_000);
  it.each(fixture.flights.map((_, i) => [i]))('flight %s: the hang\'s clip has no hips of its own, and he stays in front of the ring while the animator eases them', async (i) => {
    const b = await dunk(i, 2, undefined, 0, 1, 0, null, 0, -2);
    expect(b.steps.length).toBeGreaterThan(10); expect(Math.max(...b.steps), 'the hips\' longest step in the hang (m a frame)').toBeLessThan(0.12);
  }, 60_000);
  it.each([[0], [2], [3]])('flight %s: so too with fingers (anim.rigExtras): he hangs at one height', async (i) => {
    const b = await dunk(i, 0, 'hero-one/hero-one.rig.glb', 1, 1, 0, null, 0, -2);
    expect(b.steps.length).toBeGreaterThan(10); expect(Math.max(...b.steps), 'the hips\' longest step in the hang (m a frame)').toBeLessThan(0.12);
  }, 60_000);
  it.each([[0], [2], [3], [5]])('flight %s: with fingers and a hang to come he slams as every other body does, then takes the iron in one go', async (i) => {
    const b = await dunk(i, 2, 'hero-one/hero-one.rig.glb', 1, 1, 0, null, 0, -2), step = (v: Vector3[]): number => Math.max(...v.slice(1).map((q, j) => Vector3.Distance(q, v[j])));
    expect(b.out, 'let go at the ring, not half a metre short of it').toBeLessThan(0.36); expect(b.over, 'and over the iron').toBeGreaterThan(0.02);
    expect(step(b.hands), 'the holding hand, a frame (it swung out by a metre)').toBeLessThan(0.13); expect(Math.max(...b.steps), 'the hips, a frame').toBeLessThan(0.08);
    expect(Math.max(...b.turns), 'any joint of an arm, degrees a frame').toBeLessThan(30);
  }, 60_000);
  // lane/motion found it in play (2026-12-29): an arm held out straight rolled 80 to 176 degrees in a frame, and folded as fast where the reach let go. 30 degrees is one frame's most, from the jump to half a second after the landing
  it.each([['him', 'hero-one/hero-one.glb'], ['her', 'cast-one/cast-one.glb'], ['today\'s body', '../elijah-meshy.glb']].flatMap(([who, f]) => [false, true].map((r) => [who, r ? 'right' : 'left', f, r] as const)))('%s, the ball in the %s hand: no joint of either arm turns more than 30 degrees in a frame', async (_w, _h, f, r) => {
    for (const i of [0, 2, 3, 4, 5]) { const q = await dunk(i, 2, f, 0, 1, 1, null, 0, 0, r); expect(q.turns.length).toBeGreaterThan(300); expect(Math.max(...q.turns), `flight ${i}`).toBeLessThan(30); expect(q.stop, `flight ${i}: while the game stands`).toBeLessThan(4); expect(Math.max(...q.turns.slice(-30)), `flight ${i}: at rest`).toBeLessThan(3); }
  }, 120_000);
  it('he does not come down on anybody', async () => {
    const free = await dunk(0, 2), today = (await dunk(0, 0)).roots.at(-1)!, end = free.roots.at(-1)!, man = new Vector3(end.x, 0, end.z), b = await dunk(0, 2, undefined, 0, 1, 0, man), flat = (p: Vector3): number => Math.hypot(p.x - man.x, p.z - man.z);
    expect(flat(b.roots.at(-1)!), 'as far from him as there is room for, or as today').toBeGreaterThan(Math.min(0.85, flat(today) - 0.03)); expect(flat(b.roots.at(-1)!)).toBeGreaterThan(0.3);
  }, 60_000);
  it('the lip: the ball climbs over the iron at a slam\'s pace, never deeper in it than where it was let go; at 0 the time is as it was', () => {
    for (const [out, over] of [[0.25, -0.1], [0.3, -0.13], [0.37, 0.05], [0.24, -0.02]]) {
      const go = { x: 0, y: RIM.y + over, z: out }, run = (pace?: number): number => { const s = startFlush(go, RIM, R, B, 4.2, 4.2, pace), deep = Math.min(ringClearance(B), ringDistance(go, RIM, R)); let n = 0; while (s.phase === 'lip' && n < 90) { stepFlush(s, RIM, R, B, 1 / 60); n++; expect(ringDistance(s.pos, RIM, R)).toBeGreaterThan(deep - 0.006); } return n; };
      expect(run(SLAM_LIP_PACE)).toBeLessThanOrEqual(9); expect(run(1)).toBe(run()); expect(run()).toBeGreaterThanOrEqual(run(SLAM_LIP_PACE));
    }
  });
  it('both modes give the flush its pace', () => { for (const m of ['OneVOne', 'ThreeVThree']) expect(readFileSync(path.resolve(__dirname, `../modes/${m}Mode.ts`), 'utf8')).toMatch(/startFlush\(dunkFlush\.releasePos.*dunkNetMps\(dunkFlush\.kind\), slamLipPace\(\)\)/); });
});
