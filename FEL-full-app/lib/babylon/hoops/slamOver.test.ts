// lane/hoops-p4-fix: a dunk's ball goes over the iron with the hand and straight through, on flights the 1v1 and the 3v3 flew (rimHang.fixture.json: every frame's pose).
import '@babylonjs/loaders/glTF';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { FreeCamera, LoadAssetContainerAsync, MeshBuilder, NullEngine, Quaternion, Scene, Vector3, type TransformNode } from '@babylonjs/core';
import { describe, expect, it, vi } from 'vitest';
import fixture from '../anim/rimHang.fixture.json';
import { boneNode } from '../anim/boneLookup';
import { mountRimReach, rimReachWeight } from '../anim/rimReach';
import { installRigExtras } from '../anim/rigExtras';
import { ballGathering, dunkBallAt, gatherBallToHand } from '../anim/ballRig';
import { mountBallCarry } from '../anim/ballCarry';
import { driveDunkPos, handForward, handShiftTarget, stepShift } from '../core/DriveFlight';
import { playBallWorld } from '../core/playFramePoint';
import { handOnBall } from './blocks';
import { ringClearance, ringDistance, startFlush, stepFlush, type FlushState } from '../core/RimFlush';
import { setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import { SLAM_LIFT, SLAM_LIP_PACE, slamLipPace } from './slamOver';

const RIM = new Vector3(0, 3.05, 0), R = 0.2286, B = 0.12, K = 0.55;
const file = (f: string): string => `data:model/gltf-binary;base64,${readFileSync(path.resolve(__dirname, '../../../public/models/players', f)).toString('base64')}`;
/** One plain dunk flown again: where the ball is let go (out from the ring's middle, over its plane), the frames until it is down in the net, the hand's longest step. */
async function dunk(which: number, on: number, f = 'hero-one/hero-one.glb', fingers = 0, scale = 1): Promise<{ out: number; over: number; frames: number; step: number; balls: Vector3[]; wrist: number; head: number; long: number; apart: number; going: boolean; plays: Vector3[]; roots: Vector3[]; hips: number[]; ks: number[] }> {
  const s = new Scene(new NullEngine()); let T = 5000; const spies = [vi.spyOn(performance, 'now').mockImplementation(() => T), vi.spyOn(s.getEngine(), 'getDeltaTime').mockReturnValue(1000 / 60)];
  new FreeCamera('c', new Vector3(0, 2, -3), s); setFeelUser(true); setFeelSession(null); setFeelOverride('anim.rigExtras', fingers); setFeelOverride('hoops.slamOver', on ? 1 : 0); setFeelOverride('hoops.slamReach', on > 1 ? 1 : 0);
  try {
    const c = await LoadAssetContainerAsync(file(f), s, { pluginExtension: '.glb', pluginOptions: { gltf: { skipMaterials: true } } }), i = c.instantiateModelsToScene((q) => q, false, { doNotInstantiate: true }); for (const g of i.animationGroups) g.stop();
    const root = i.rootNodes[0] as TransformNode, sk = i.skeletons[0], n = (q: string): TransformNode => boneNode(sk, q)!, hand = n('LeftHand'), bones = fixture.names.map(n), { clip, rec } = fixture.flights[which]; root.rotationQuaternion = null; root.scaling.scaleInPlace(scale);
    const ball = MeshBuilder.CreateSphere('b', { diameter: 2 * B }, s); ball.metadata = { felPalmMirrorLeft: true }; let r = rec[0];
    s.onAfterAnimationsObservable.add(() => { bones.forEach((b, j) => { (b.rotationQuaternion ??= new Quaternion()).set(r.q[j * 4], r.q[j * 4 + 1], r.q[j * 4 + 2], r.q[j * 4 + 3]).normalize(); }); n('Hips').position.set(r.hips[0], r.hips[1], r.hips[2]); });
    const reach = mountRimReach({ scene: s, skeleton: sk, root, ball, rim: RIM, ringR: R, court: new Vector3(0, 0, 1) }); if (fingers) expect(installRigExtras({ scene: s, root, skeleton: sk, clip: () => clip, tier: 'desktop' })).not.toBeNull();
    const at = (q: TransformNode): Vector3 => { const L: TransformNode[] = []; for (let p: TransformNode | null = q; p; p = p.parent as TransformNode | null) L.unshift(p); for (const m of L) m.computeWorldMatrix(true); return q.getAbsolutePosition().clone(); };
    const carry = mountBallCarry({ scene: s, ball, root, skeleton: sk, hoops: true }); void carry;   // as the 1v1 mounts it: it keeps a held ball to a speed
    const from = { x: rec[0].root[0], z: rec[0].root[2] }, balls: Vector3[] = [], plays: Vector3[] = [], roots: Vector3[] = [], hips: number[] = [], ks: number[] = []; let apart = 0, going = false, long = 0, len0 = 0, hw = 0, wrist = 0, head = -9, shift = 0, st: FlushState | null = null, out = 0, over = 0, frames = 0, step = 0, was: Vector3 | null = null;
    root.position.set(rec[0].root[0], 0, rec[0].root[2]); root.rotation.y = rec[0].root[3]; T += 1000 / 60; s.render(); { const h = at(hand); ball.position.set(h.x, h.y - 0.35, h.z); } gatherBallToHand(ball, sk, 'LeftHand');   // off the dribble, a forearm under the hand
    for (const q of rec) {
      if (r !== q && r.k === q.k && r.k > 0) continue; r = q; at(hand); ball.computeWorldMatrix(true);   // a hang's still frames are left out: this is the dunk nobody hangs from
      if (ball.parent && q.k <= K) shift = stepShift(shift, handShiftTarget(handForward(from, RIM, root.position, dunkBallAt(ball, false)), q.k, K));   // as the modes do
      const p = driveDunkPos(from, RIM, { x: 0, z: 0.5 }, q.k, K, shift); root.position.set(p.x, q.root[1], p.z); root.rotation.y = q.root[3]; reach.fly(q.k, false, false); reach.set(rimReachWeight(q.k, K, false));
      if (ball.parent && q.k >= K) { const go = balls[balls.length - 1].clone(); ball.parent = null; ball.position.copyFrom(go); st = startFlush(go, RIM, R, B, 4.2, 4.2, slamLipPace()); out = Math.hypot(go.x, go.z); over = go.y - RIM.y; wrist = hw - RIM.y; }
      T += 1000 / 60; s.render(); const h = at(hand); hw = h.y; { const a = at(n('LeftArm')), b = at(n('LeftForeArm')), l = Vector3.Distance(a, b) + Vector3.Distance(b, h); len0 ||= l; long = Math.max(long, Math.abs(l - len0)); } head = Math.max(head, at(n('Head')).y - RIM.y); if (was && q.k > 0.3 && q.k < 0.8) step = Math.max(step, Vector3.Distance(h, was)); was = h;
      ks.push(q.k); roots.push(root.position.clone()); hips.push(at(n('Hips')).y);
      if (ball.parent) { ball.computeWorldMatrix(true); plays.push(playBallWorld(ball, false).clone()); balls.push(dunkBallAt(ball, false).clone()); apart = Vector3.Distance(balls[balls.length - 1], h); going = ballGathering(ball); }
    }
    for (; st && st.phase === 'lip' && frames < 90; frames++) stepFlush(st, RIM, R, B, 1 / 60);
    return { out, over, frames, step, balls, wrist, head, long, apart, going, plays, roots, hips, ks };
  } finally { setFeelOverride('anim.rigExtras', 0); setFeelOverride('hoops.slamOver', 0); setFeelOverride('hoops.slamReach', 0); setFeelSession('UNKNOWN'); setFeelUser(false); for (const q of spies) q.mockRestore(); s.dispose(); }
}
describe('hoops.slamOver', () => {
  it.each(fixture.flights.map((_, i) => [i]))('flight %s: the ball is let go at the ring, not a forearm under it, and is through at once', async (i) => {
    const off = await dunk(i, 0), pace = await dunk(i, 1), on = await dunk(i, 2);
    expect(on.wrist, 'the wrist, over the ring').toBeGreaterThan(-0.1); expect(off.wrist).toBeLessThan(-0.15); expect(on.over, 'the ball, over the ring').toBeGreaterThan(-0.1); expect(on.out).toBeLessThan(0.36); expect(on.frames, 'frames from the hand to the net').toBeLessThanOrEqual(6);
    expect(pace.frames).toBeLessThan(off.frames * 0.6); expect(pace.wrist, 'hoops.slamOver alone moves the ball only').toBeCloseTo(off.wrist, 6); expect(on.head - off.head, 'the body goes up by no more than the lift').toBeLessThan(SLAM_LIFT.most + 0.02); expect(on.long, 'no bone is stretched (m)').toBeLessThan(1e-4);
    expect(on.step, 'the hand never jumps (m a frame)').toBeLessThan(0.4); expect(on.going, 'the ball sits in the palm by then').toBe(false); expect(on.apart, 'wrist to ball (m)').toBeLessThan(0.16);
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
  it('the lip: the ball climbs over the iron at a slam\'s pace, never deeper in it than where it was let go; at 0 the time is as it was', () => {
    for (const [out, over] of [[0.25, -0.1], [0.3, -0.13], [0.37, 0.05], [0.24, -0.02]]) {
      const go = { x: 0, y: RIM.y + over, z: out }, run = (pace?: number): number => { const s = startFlush(go, RIM, R, B, 4.2, 4.2, pace), deep = Math.min(ringClearance(B), ringDistance(go, RIM, R)); let n = 0; while (s.phase === 'lip' && n < 90) { stepFlush(s, RIM, R, B, 1 / 60); n++; expect(ringDistance(s.pos, RIM, R)).toBeGreaterThan(deep - 0.006); } return n; };
      expect(run(SLAM_LIP_PACE)).toBeLessThanOrEqual(9); expect(run(1)).toBe(run()); expect(run()).toBeGreaterThanOrEqual(run(SLAM_LIP_PACE));
    }
  });
  it('both modes give the flush its pace', () => { for (const m of ['OneVOne', 'ThreeVThree']) expect(readFileSync(path.resolve(__dirname, `../modes/${m}Mode.ts`), 'utf8')).toMatch(/startFlush\(dunkFlush\.releasePos.*NET_DROP_NUDGE, slamLipPace\(\)\)/); });
});
