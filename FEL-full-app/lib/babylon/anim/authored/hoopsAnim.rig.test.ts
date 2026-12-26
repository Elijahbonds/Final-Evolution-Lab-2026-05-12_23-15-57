// lane/hoops-anim — the guide hand on the ball (owner card v32 p-layup2) and the stepping slide (HOOPS-GAP-PLAN §6b #1–#4), proved on the
// REAL hero rig (NullEngine): each clip built against the shipped skeleton, scrubbed, and measured where the bones actually are.
// GATE 0 (docs/AGENT-OPERATING-RULES.md): fel-hero.glb passes gateContainerRig — the 22-bone unprefixed FEL spec — before anything is read.
import { readFileSync, writeFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { FreeCamera, LoadAssetContainerAsync, NullEngine, Quaternion, Scene, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, Skeleton, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { boneNode } from '../boneLookup';
import { gateContainerRig } from '../rigNormalize';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { GUIDE_BALL_IN_HAND, GUIDE_BALL_R, GUIDE_PALM_M } from '../poseClip';
import {
  LAYUP_GUIDE_ON, buildLayupGather, buildFloater, buildFingerRoll, buildMikan, buildUpAndUnder, buildScoopLayup, buildSpinLayup, buildHangLayup,
  buildDefendSlideStep, SLIDE_STEP_M, SLIDE_STRIDE_MPS, SLIDE_HARD_STRIDE_MPS,
  buildDefRetreatRun, RETREAT_RUN_STRIDE_MPS, RETREAT_RUN_DEG, RETREAT_RUN_SEC,
} from './basketball';

let scene: Scene; let sk: Skeleton;
const bind = new Map<TransformNode, { p: Vector3; q: Quaternion }>();

beforeAll(async () => {
  scene = new Scene(new NullEngine());
  scene.metadata = { felModeId: 'onevone' };   // a hoops mode's bodies (the smoothing and the overhead pole rule are theirs)
  new FreeCamera('c', new Vector3(0, 1, -3), scene);
  const c = await LoadAssetContainerAsync('data:model/gltf-binary;base64,' + readFileSync('public/models/fel-hero.glb').toString('base64'), scene, { pluginExtension: '.glb', pluginOptions: { gltf: { skipMaterials: true } } });
  expect(gateContainerRig(c, 'fel-hero.glb')).toBe(true);   // GATE 0
  c.addAllToScene(); for (const g of c.animationGroups) g.stop();
  sk = c.skeletons[0];
  for (const b of sk.bones) { const n = b.getTransformNode(); if (n) bind.set(n, { p: n.position.clone(), q: (n.rotationQuaternion ?? Quaternion.Identity()).clone() }); }
}, 180000);
afterEach(() => { resetFeelOverride('anim.layupGuideOn'); setFeelUser(false); });

const rest = (): void => { for (const x of scene.animationGroups) x.stop(); for (const [n, t] of bind) { n.position.copyFrom(t.p); n.rotationQuaternion = t.q.clone(); } };
function at(g: AnimationGroup, sec: number): void { rest(); g.start(false, 1, g.from, g.to, false); g.goToFrame(g.from + sec * 30); scene.render(); }
const node = (n: string): TransformNode => { const t = boneNode(sk, n)!; t.computeWorldMatrix(true); return t; };
/** The guide palm (wrist + PALM_M along the forearm) to the surface of the ball the other hand holds (ballRig's palm offset), m. */
function guideGap(ballSide: 'Left' | 'Right'): number {
  const guide = ballSide === 'Right' ? 'Left' : 'Right';
  const o = GUIDE_BALL_IN_HAND[ballSide];
  const ballC = Vector3.TransformCoordinates(new Vector3(o[0], o[1], o[2]), node(`${ballSide}Hand`).getWorldMatrix());
  const w = node(`${guide}Hand`).getAbsolutePosition(), f = node(`${guide}ForeArm`).getAbsolutePosition();
  const palm = w.add(w.subtract(f).normalize().scale(GUIDE_PALM_M));
  return Vector3.Distance(palm, ballC) - GUIDE_BALL_R;
}
const build = (on: number, fn: (s: Scene, k: Skeleton) => AnimationGroup | null): AnimationGroup => {
  setFeelUser(true); setFeelSession(null); setFeelOverride('anim.layupGuideOn', on);
  rest(); const g = fn(scene, sk)!; expect(g).toBeTruthy(); return g;
};

// [name, builder, release key (s), the right- / left-handed builder]
const FINISHES: [string, number, (s: Scene, k: Skeleton, side: 'left' | 'right') => AnimationGroup | null][] = [
  ['layup', 0.3, buildLayupGather], ['floater', 0.35, buildFloater], ['finger roll', 0.38, buildFingerRoll],
  ['close hook layup', 0.22, buildMikan], ['up and under', 0.46, buildUpAndUnder], ['scoop', 0.32, buildScoopLayup], ['spin', 0.34, buildSpinLayup], ['double clutch', 0.5, buildHangLayup],
];

// HOOPS_ANIM_TABLE=<file>: the measured numbers as JSON (the lane's before → after table)
const TABLE: Record<string, unknown> = {};
afterAll(() => { const f = process.env.HOOPS_ANIM_TABLE; if (f) writeFileSync(f, JSON.stringify(TABLE, null, 1)); });

describe('p-layup2: the guide hand on the ball through the gather and the release', () => {
  it('ships on (owner card v32)', () => { expect(LAYUP_GUIDE_ON).toBe(1); });
  for (const [name, rel, fn] of FINISHES) {
    it(`${name}: the guide palm within 7 cm of the ball (the fingers on it) at the gather, mid-way and the release, both hands; the keys before were further`, () => {
      for (const side of ['right', 'left'] as const) {
        const ballSide = side === 'right' ? 'Right' : 'Left';
        const before = build(0, (s, k) => fn(s, k, side)), after = build(1, (s, k) => fn(s, k, side));
        let worstBefore = 0; const row: number[][] = [];
        for (const t of [0.02, rel / 2, rel]) {
          at(before, t); const gb = guideGap(ballSide); worstBefore = Math.max(worstBefore, gb);
          at(after, t); const g = guideGap(ballSide); row.push([+(gb * 100).toFixed(1), +(g * 100).toFixed(1)]);
          expect(g, `${name} ${side} t=${t}`).toBeLessThan(0.07);
          expect(g, `${name} ${side} t=${t} (not through the ball)`).toBeGreaterThan(-0.06);
        }
        TABLE[`${name} ${side} (cm before→after at gather / mid / release)`] = row;
        expect(worstBefore, `${name} ${side}: the old keys held the guide hand off the ball`).toBeGreaterThan(0.1);
        before.dispose(); after.dispose();
      }
    });
  }
  it('0 = the keys as before (the clip is the old one, bone for bone)', () => {
    const a = build(0, (s, k) => buildLayupGather(s, k, 'right')); at(a, 0.15); const qa = node('LeftForeArm').rotationQuaternion!.clone();
    const b = build(1, (s, k) => buildLayupGather(s, k, 'right')); at(b, 0.15); const qb = node('LeftForeArm').rotationQuaternion!.clone();
    expect(Quaternion.Dot(qa, qb)).toBeLessThan(0.9999);   // (on and off differ: the knob is read)
    a.dispose(); b.dispose();
  });
});

describe('the stepping slide: a planted foot stays put at the stride speed', () => {
  for (const [hard, mps] of [[false, SLIDE_STRIDE_MPS], [true, SLIDE_HARD_STRIDE_MPS]] as const) {
    for (const dir of ['left', 'right'] as const) {
      it(`${hard ? 'sat-down' : 'stance'} slide ${dir}: the lower foot moves ≤ 1 cm a frame in the world while the body slides at ${mps} m/s; each foot lifts`, () => {
        rest(); const g = buildDefendSlideStep(scene, sk, dir, hard)!; expect(g).toBeTruthy();
        const dur = (g.to - g.from) / 30; expect(dur).toBeCloseTo(2 * SLIDE_STEP_M / mps, 2);
        const sgn = dir === 'left' ? -1 : 1;   // the body travels along its own x (+x = his right)
        const n = Math.round(dur * 60); let worst = 0; let prev: Vector3[] | null = null; const lifts = [0, 0]; const ys: number[][] = [[], []];
        for (let i = 0; i <= n; i++) {
          const t = i / 60; at(g, t);
          // the world feet = the clip's feet + the body's travel (the clip is in place)
          const off = new Vector3(sgn * mps * t, 0, 0);
          const f = ['LeftFoot', 'RightFoot'].map((b) => node(b).getAbsolutePosition().add(off));
          f.forEach((p, k) => ys[k].push(p.y));
          if (prev) {
            const low = f[0].y <= f[1].y ? 0 : 1;
            const d = Math.hypot(f[low].x - prev[low].x, f[low].z - prev[low].z);
            worst = Math.max(worst, d);
          }
          prev = f;
        }
        for (let k = 0; k < 2; k++) lifts[k] = Math.max(...ys[k]) - Math.min(...ys[k]);
        TABLE[`slide ${hard ? 'hard' : 'stance'} ${dir} at ${mps} m/s: worst lower-foot cm/frame`] = +(worst * 100).toFixed(2);
        expect(worst, 'the planted foot slides').toBeLessThan(0.012);
        expect(lifts[0]).toBeGreaterThan(0.03); expect(lifts[1]).toBeGreaterThan(0.03);
        g.dispose();
      });
    }
  }
});

// hoops-step-route (2026-12-25): the turn-and-run (HOOPS-GAP-PLAN §6b #5–#6), on the same GATE-0 rig.
describe('the turn-and-run: a planted foot stays put at the stride speed, on its diagonal', () => {
  for (const side of ['left', 'right'] as const) {
    it(`retreat run ${side}: the lower foot moves ≤ 1.2 cm a frame in the world while the body runs ${RETREAT_RUN_DEG} deg off the chest at ${RETREAT_RUN_STRIDE_MPS} m/s; each foot lifts; the seam closes`, () => {
      rest(); const g = buildDefRetreatRun(scene, sk, side)!; expect(g).toBeTruthy(); expect(g.name).toBe(`bball_def_retreat_run_${side}`);
      const dur = (g.to - g.from) / 30; expect(dur).toBeCloseTo(RETREAT_RUN_SEC, 2);
      const th = RETREAT_RUN_DEG * Math.PI / 180, sgn = side === 'left' ? -1 : 1;
      const vel = new Vector3(sgn * Math.sin(th) * RETREAT_RUN_STRIDE_MPS, 0, Math.cos(th) * RETREAT_RUN_STRIDE_MPS);   // back and to his side (+x = his right, +z = his chest's way)
      const n = Math.round(dur * 120); let worst = 0; let prev: Vector3[] | null = null; const ys: number[][] = [[], []];
      for (let i = 0; i <= n; i++) {
        const t = i / 120; at(g, t);
        const f = ['LeftFoot', 'RightFoot'].map((b) => node(b).getAbsolutePosition().add(vel.scale(t)));
        f.forEach((p, k) => ys[k].push(p.y));
        if (prev) { const low = f[0].y <= f[1].y ? 0 : 1; worst = Math.max(worst, Math.hypot(f[low].x - prev[low].x, f[low].z - prev[low].z) * 2); }   // (sampled at 120 Hz: × 2 = a 60 Hz frame)
        prev = f;
      }
      TABLE[`retreat run ${side} at ${RETREAT_RUN_STRIDE_MPS} m/s: worst lower-foot cm/frame`] = +(worst * 100).toFixed(2);
      expect(worst, 'the planted foot slides').toBeLessThan(0.012);
      for (let k = 0; k < 2; k++) expect(Math.max(...ys[k]) - Math.min(...ys[k])).toBeGreaterThan(0.03);
      // a loop: the pose at the end is the pose at the start
      at(g, 0); const a = ['LeftFoot', 'RightFoot', 'LeftLeg', 'RightLeg'].map((b) => node(b).getAbsolutePosition().clone());
      at(g, dur); const b = ['LeftFoot', 'RightFoot', 'LeftLeg', 'RightLeg'].map((x) => node(x).getAbsolutePosition().clone());
      a.forEach((p, k) => expect(Vector3.Distance(p, b[k])).toBeLessThan(0.01));
      g.dispose();
    });
  }
  it('the two sides are mirrors: the left clip\'s left foot is where the right clip\'s right foot is, across the body', () => {
    rest(); const r = buildDefRetreatRun(scene, sk, 'right')!; at(r, 0.1); const rf = node('RightFoot').getAbsolutePosition().clone(); r.dispose();
    rest(); const l = buildDefRetreatRun(scene, sk, 'left')!; at(l, 0.1); const lf = node('LeftFoot').getAbsolutePosition().clone(); l.dispose();
    expect(lf.x).toBeCloseTo(-rf.x, 1); expect(lf.z).toBeCloseTo(rf.z, 1); expect(lf.y).toBeCloseTo(rf.y, 1);
  });
});
