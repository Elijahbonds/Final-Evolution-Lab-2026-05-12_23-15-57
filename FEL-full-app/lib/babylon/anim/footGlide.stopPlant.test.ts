// PASS-2 (Dec 2 gameplay audit, "plant the feet"): footGlide's STOP PLANT behind the off-by-default knob `anim.stopPlant`.
//
// The read is footGlide's header read (the one that measured 93 cm through a stop at #375): the STANCE foot (the lower ankle) within
// 3 cm of its own floor, its travel in the WORLD summed from the first braking frame to a second after the body stopped. The rig is the
// stop bench's (scripts/probes/hoops-gap/stop-bench.mts): the shipped hero, the 1v1 hero's clips, the basketball tree, MoveLegs, the foot
// planter and footGlide last, on a NullEngine with a virtual 60 fps clock; the body runs straight ahead, brakes to a stop and stands.
//   · knob off: every foot, every frame, BIT FOR BIT what the frozen pre-change footGlide (tests/helpers/rigLegacy) draws;
//   · knob on: under STOP_SLIDE_PIN_CM through every stop below (4.5 m/s dribbling and not, 6 m/s, 3 m/s, 2 m/s); off is 4.8–16 cm there.
import fs from 'node:fs';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { FreeCamera, NullEngine, Scene, SceneLoader, Vector3 } from '@babylonjs/core';
import type { TransformNode, Skeleton } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import { FEEL_KNOBS } from '../../feel-panel/knobs';
import * as Glide from './footGlide';
import * as LegacyGlide from '@/tests/helpers/rigLegacy/footGlide.churn.legacy';
import { CharacterAnimator } from './CharacterAnimator';
import { registerAuthoredClips } from './authored/index';
import { sanitizeImportedGroups, neverBindPose } from './importSanitizer';
import { installSafePlay } from './clipRegistry';
import { installOpponentMotion, HERO_CAPTURE, variantFor } from './opponentMotion';
import { rightHandHoops, leftDribbleTwins } from './hoopsHand';
import { solveArmsDown } from './restPose';
import { applyRestPoseToSkeleton } from './restPoseApply';
import { mountFootPlanting } from './FootPlanting';
import { MoveLegs } from './moveLegs';
import { boneNode } from './boneLookup';
import { BasketballAnimTree } from './basketballTree';
import { HipSteer } from './hipSteer';

/** The pin: knob on, the stance foot's slide through a stop stays under this (cm). The bench reads 0.5–2.8 cm. */
const STOP_SLIDE_PIN_CM = 4;
const DT = 1 / 60, TOP_MPS = 6.4;
let vt = 1000;
let glb: string;
beforeAll(() => { glb = fs.readFileSync(process.env.FEL_HERO_GLB ?? 'public/models/fel-hero.glb').toString('base64'); });
afterEach(() => { resetFeelForTests(); vi.restoreAllMocks(); });

type GlideImpl = 'live' | 'legacy';
interface Run { frames: number[][]; stopSlideCm: number; worstCm: number }
async function stopRun(o: { speed: number; decel: number; ball: boolean; glide: GlideImpl }): Promise<Run> {
  vi.spyOn(performance, 'now').mockImplementation(() => vt);
  const engine = new NullEngine();
  (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => DT * 1000;
  const scene = new Scene(engine); scene.useConstantAnimationDeltaTime = true; scene.metadata = { felModeId: 'onevone' };
  new FreeCamera('c', new Vector3(0, 1, -3), scene);
  const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + glb, scene, undefined, '.glb');
  for (const g of r.animationGroups) g.stop();
  const root = r.meshes[0] as unknown as TransformNode;
  root.rotationQuaternion = null; root.rotation = new Vector3(0, 0, 0); root.scaling.setAll(1); root.position.set(0, 0, 0);
  const sk: Skeleton = r.skeletons[0];
  sanitizeImportedGroups(r.animationGroups);
  const animator = new CharacterAnimator(scene, r.animationGroups);
  registerAuthoredClips(animator, scene, sk);
  neverBindPose(animator, 'idle_stand'); installSafePlay(animator, 'onevone-me');
  installOpponentMotion(animator, scene, sk, undefined, HERO_CAPTURE);
  applyRestPoseToSkeleton(sk, solveArmsDown(sk));
  const skinned = r.meshes.find((m) => m.skeleton === sk) ?? r.meshes[0];
  mountFootPlanting(scene, skinned, sk, { root, intensity: 1 });
  animator.play('idle_stand', { loop: true });
  rightHandHoops(animator, sk); leftDribbleTwins(animator, sk);
  const tree = new BasketballAnimTree(animator);
  tree.attachSteer(HipSteer.for(scene, sk, root));
  tree.attachLegs(MoveLegs.for(scene, sk, (n: string) => animator.groupFor(n), (n: string) => variantFor(n, animator.clipNames)));
  if (o.glide === 'live') Glide.FootGlide.for(scene, sk, root); else LegacyGlide.FootGlide.for(scene, sk, root);
  const lf = boneNode(sk, 'LeftFoot')!, rf = boneNode(sk, 'RightFoot')!;
  const frames: number[][] = []; const phase: string[] = [];
  let sp = 0;
  const frame = (ph: string) => {
    vt += DT * 1000;
    root.position.z += sp * DT;
    tree.update({ dtSec: DT, speedMps: sp, speed01: Math.min(1, sp / TOP_MPS), crossover: false, nearestDefender: Infinity, hasBall: o.ball, shooting: false, dunking: false, driving: false, defending: false, bracing: false, staggered: false, ...(sp > 0.6 ? { travelOffRad: 0 } : {}) });
    scene.render();
    lf.computeWorldMatrix(true); rf.computeWorldMatrix(true);
    const a = lf.getAbsolutePosition(), b = rf.getAbsolutePosition();
    frames.push([a.x, a.y, a.z, b.x, b.y, b.z]); phase.push(ph);
  };
  for (let i = 0; i < 60; i++) frame('stand');
  for (let i = 0; i < 30; i++) { sp = o.speed * (i + 1) / 30; frame('ramp'); }
  for (let i = 0; i < 120; i++) frame('run');
  while (sp > 0) { sp = Math.max(0, sp - o.decel * DT); frame('stop'); }
  for (let i = 0; i < 60; i++) frame('stand2');
  scene.dispose(); engine.dispose();
  // each foot's floor: its 5th-percentile height over the last half second standing before the run
  const pct = (xs: number[], p: number) => { const s = [...xs].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]; };
  const stand = frames.slice(30, 60);
  const fl = [pct(stand.map((f) => f[1]), 0.05), pct(stand.map((f) => f[4]), 0.05)];
  let stopSlideCm = 0, worstCm = 0;
  for (let i = 1; i < frames.length; i++) {
    if (phase[i] !== 'stop' && phase[i] !== 'stand2') continue;
    const f = frames[i], p = frames[i - 1], k = f[1] <= f[4] ? 0 : 3, fk = k === 0 ? fl[0] : fl[1];
    if (f[k + 1] >= fk + 0.03) continue;
    const d = Math.hypot(f[k] - p[k], f[k + 2] - p[k + 2]) * 100;
    stopSlideCm += d; worstCm = Math.max(worstCm, d);
  }
  return { frames, stopSlideCm, worstCm };
}
const knobOn = () => { setFeelUser(true); setFeelSession(null); setFeelOverride('anim.stopPlant', 1); };

describe('anim.stopPlant: the switch', () => {
  it('ships off: the constant is 0, the switch reads off with no override, and on only with the knob at 1', () => {
    expect(Glide.STOP_PLANT_ON).toBe(0);
    expect(Glide.stopPlantOn()).toBe(false);
    knobOn();
    expect(Glide.stopPlantOn()).toBe(true);
    resetFeelForTests();
    expect(Glide.stopPlantOn()).toBe(false);
  });
  it('the knob row exists, defaults to 0, is a 0/1 switch in the transitions group and names its source constant', () => {
    const k = FEEL_KNOBS.find((x) => x.id === 'anim.stopPlant');
    expect(k).toBeDefined();
    expect([k!.def, k!.min, k!.max, k!.step]).toEqual([0, 0, 1, 1]);
    expect(k!.group).toBe('Anim · transitions');
    expect(k!.source).toBe('lib/babylon/anim/footGlide.ts STOP_PLANT_ON');
  });
  it('stepFoot with no plant field and with plant: false draws the same as the frozen pre-change stepFoot (seeded inputs)', () => {
    let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const a = Glide.footIdle(), b = Glide.footIdle(), c = LegacyGlide.footIdle();
    for (let n = 0; n < 4000; n++) {
      const inp = { c: { x: rnd() * 0.3, y: 0.05 + rnd() * 0.1, z: rnd() * 0.3 }, h: 0.05 + rnd() * 0.1, v: rnd() * 2.5, floor: n < 5 ? NaN : 0.08, rootY: 0, bodyStill: rnd() < 0.6, otherStepping: rnd() < 0.3, dt: DT };
      const ra = Glide.stepFoot(a, inp), rb = Glide.stepFoot(b, { ...inp, plant: false, braking: rnd() < 0.5, otherGrounded: rnd() < 0.5 }), rc = LegacyGlide.stepFoot(c, inp);
      expect(ra).toEqual(rc); expect(rb).toEqual(rc); expect(a).toEqual(c); expect(b).toEqual(c);
    }
  });
});

describe('anim.stopPlant on the hero rig through a stop', () => {
  it('knob off: both feet, every frame, bit for bit the frozen pre-change footGlide (6 m/s dribbling, braking at 11 m/s²)', async () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('anim.glideKneeOn', 0); setFeelOverride('anim.cleanClipsOn', 0); setFeelOverride('anim.polishKnee', 0);   // (the frozen copy is older than the knee's repair, which ships on in 1v1 and 3v3: the owner, "Yes to the picks", 2026-12-29)
    const live = await stopRun({ speed: 6, decel: 11, ball: true, glide: 'live' });
    const legacy = await stopRun({ speed: 6, decel: 11, ball: true, glide: 'legacy' });
    expect(live.frames.length).toBe(legacy.frames.length);
    for (let i = 0; i < live.frames.length; i++) for (let j = 0; j < 6; j++) expect(Object.is(live.frames[i][j], legacy.frames[i][j]), `frame ${i} coord ${j}`).toBe(true);
    expect(live.stopSlideCm).toBeGreaterThan(STOP_SLIDE_PIN_CM);   // the skate this pass is for is still there with the knob off
  });
  for (const s of [
    { speed: 4.5, decel: 15, ball: true }, { speed: 4.5, decel: 15, ball: false }, { speed: 6, decel: 11, ball: true },
    { speed: 3, decel: 22, ball: true }, { speed: 2, decel: 22, ball: true },
  ]) {
    it(`knob on: ${s.speed} m/s ${s.ball ? 'dribbling' : 'off the ball'}, braking at ${s.decel} m/s² — the stance foot slides under ${STOP_SLIDE_PIN_CM} cm and less than with the knob off`, async () => {
      const off = await stopRun({ ...s, glide: 'live' });
      knobOn();
      const on = await stopRun({ ...s, glide: 'live' });
      expect(on.stopSlideCm).toBeLessThan(STOP_SLIDE_PIN_CM);
      expect(on.stopSlideCm).toBeLessThan(off.stopSlideCm);
      expect(on.worstCm).toBeLessThan(1.5);
    });
  }
});
