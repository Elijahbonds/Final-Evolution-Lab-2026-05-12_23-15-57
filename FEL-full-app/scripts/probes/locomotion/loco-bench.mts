// LOCOMOTION SLICE 0 — measurement only (spec /workspace/fel-specs/LOCOMOTION-SMOOTH-SPEC-2027-01-02.md §4 "Slice 0").
//
// A headless bench that drives the REAL locomotion code of the in-scope modes on the real hero rig (Babylon NullEngine) through
// one fixed script, records every rendered frame, and reports how smooth the movement is today. It changes nothing a player
// reaches: no production module imports it, and it runs only when its own switch is on.
//
//   FEL_LOCO_SLICE0_MEASURE=1 npx tsx scripts/probes/locomotion/loco-bench.mts [--fps 60,30] [--modes venice_hub,...] [--frames]
//
// Switch: FEL_LOCO_SLICE0_MEASURE, default OFF. Anything but "1" prints that it is off and exits 0 without loading a scene.
// Baseline: every locomotion switch is at its default (none of the spec's loco.* switches exist yet), so this is the all-OFF baseline.
//
// World modes (venice_hub, city, coast_zone, adventure) share one path: the Adventure movement sim (createMovementSystem) and the
// movement view (bindMovementView), placed as VeniceHubMode places its player (body → pose node → character root).
// Hoops (onevone, threevthree): the root is moved along the scripted path and BasketballAnimTree picks and paces the clips, as the
// 1v1 mode feeds it. The hoops dribble controller and the modes' own foot layers (FootGlide, animPolish) are NOT mounted, and the
// turns are drawn as the body facing its travel. Noted in the report as a limit of this bench.

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { FreeCamera, NullEngine, Quaternion, Scene, SceneLoader, TransformNode, Vector3 } from '@babylonjs/core';
import type { Skeleton } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';

export const SLICE0_FLAG = 'FEL_LOCO_SLICE0_MEASURE';
export const slice0MeasureOn = (env: Record<string, string | undefined> = process.env): boolean => env[SLICE0_FLAG] === '1';

export type ModeId = 'venice_hub' | 'city' | 'coast_zone' | 'adventure' | 'onevone' | 'threevthree';
export const WORLD_MODES: readonly ModeId[] = ['venice_hub', 'city', 'coast_zone', 'adventure'];
export const HOOPS_MODES: readonly ModeId[] = ['onevone', 'threevthree'];
export const IN_SCOPE_MODES: readonly ModeId[] = [...WORLD_MODES, ...HOOPS_MODES];

// ── the fixed script ─────────────────────────────────────────────────────────────────────────────────────────────────────
export interface Phase {
  name: string;
  sec: number;
  /** Stick push 0..1 (world modes), or the speed the hoops root is driven toward (m/s). */
  mag: number;
  sprint?: boolean;
  /** Heading the stick asks for, degrees, 0 = +z. */
  dirDeg: number;
  kind: 'stand' | 'gait' | 'stop' | 'turn_rest' | 'turn_run' | 'slope' | 'step';
}
/** Stick magnitudes for the world sim: target = 6·mag/0.6 below jogTilt 0.6 (ground.ts targetSpeedFor). */
const WALK_MAG = 0.2;    // 2.0 m/s (the sim's stick deadzone is 0.12, params.ts:192)
const JOG_MAG = 0.37;    // 3.7 m/s
const RUN_MAG = 0.6;     // 6.0 m/s
const SPRINT_MAG = 1.0;  // FLOW top, dash held
export const SCRIPT: readonly Phase[] = [
  { name: 'stand', sec: 3, mag: 0, dirDeg: 0, kind: 'stand' },
  { name: 'walk', sec: 3, mag: WALK_MAG, dirDeg: 0, kind: 'gait' },
  { name: 'jog', sec: 3, mag: JOG_MAG, dirDeg: 0, kind: 'gait' },
  { name: 'run', sec: 3, mag: RUN_MAG, dirDeg: 0, kind: 'gait' },
  { name: 'sprint', sec: 3, mag: SPRINT_MAG, sprint: true, dirDeg: 0, kind: 'gait' },
  { name: 'release_stop', sec: 2.5, mag: 0, dirDeg: 0, kind: 'stop' },
  { name: 'turn90_rest', sec: 1.5, mag: 0.2, dirDeg: 90, kind: 'turn_rest' },
  { name: 'settle_after_turn90', sec: 1, mag: 0, dirDeg: 90, kind: 'stand' },
  { name: 'turn180_rest', sec: 1.5, mag: 0.2, dirDeg: 270, kind: 'turn_rest' },
  { name: 'settle_after_turn180', sec: 1, mag: 0, dirDeg: 270, kind: 'stand' },
  { name: 'run_up_for_turn90', sec: 2.5, mag: RUN_MAG, dirDeg: 270, kind: 'gait' },
  { name: 'turn90_run', sec: 2, mag: RUN_MAG, dirDeg: 0, kind: 'turn_run' },
  { name: 'run_up_for_turn180', sec: 2, mag: RUN_MAG, dirDeg: 0, kind: 'gait' },
  { name: 'turn180_run', sec: 2.5, mag: RUN_MAG, dirDeg: 180, kind: 'turn_run' },
  { name: 'final_stop', sec: 2, mag: 0, dirDeg: 180, kind: 'stop' },
];
/** Hoops speeds for the same phases (dribble gears: walk 1.6 / jog 4.2 / sprint 6.4 m/s of 6.4). */
const HOOPS_SPEED: Record<string, number> = { walk: 1.2, jog: 3.0, run: 5.0, sprint: 6.4 };

// ── recorded frames ──────────────────────────────────────────────────────────────────────────────────────────────────────
export interface V3 { x: number; y: number; z: number }
export interface Frame {
  t: number;
  phase: string;
  kind: Phase['kind'];
  root: V3;
  yaw: number;
  roll: number;
  speed: number;
  lAnkle: V3; rAnkle: V3; lToe: V3; rToe: V3;
  clip: string | null;
  clipRate: number;
  fadeSec: number | null;
  bones: Record<string, [number, number, number, number]>;
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const DEG = 180 / Math.PI;
const horiz = (a: V3, b: V3): number => Math.hypot(a.x - b.x, a.z - b.z);

// ── pure measures ────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface Stance { foot: 'L' | 'R'; phase: string; kind: Phase['kind']; startT: number; endT: number; slideCm: number; frames: number }

/**
 * Planted-foot slide: a foot is in stance while it is the lower foot and within PLANT_BAND of its lowest height in the run.
 * A stance lasts from touch-down to lift-off; its slide is the horizontal distance from where it touched down to the farthest
 * point it reached before lift-off. Stances shorter than 3 frames are ignored.
 */
export const PLANT_BAND_M = 0.03;
export function stances(frames: readonly Frame[], fps: number): Stance[] {
  const out: Stance[] = [];
  if (frames.length < 3) return out;
  for (const foot of ['L', 'R'] as const) {
    const key = foot === 'L' ? 'lAnkle' : 'rAnkle';
    const other = foot === 'L' ? 'rAnkle' : 'lAnkle';
    const ys = frames.map((f) => f[key].y);
    const floor = Math.min(...ys);
    const planted = frames.map((f, i) => ys[i] <= floor + PLANT_BAND_M && ys[i] <= f[other].y + 0.005);
    let s = -1;
    const close = (e: number): void => {
      if (s < 0 || e - s + 1 < 3) { s = -1; return; }
      let far = 0;
      for (let i = s + 1; i <= e; i++) far = Math.max(far, horiz(frames[s][key], frames[i][key]));
      out.push({ foot, phase: frames[s].phase, kind: frames[s].kind, startT: frames[s].t, endT: frames[e].t, slideCm: far * 100, frames: e - s + 1 });
      s = -1;
    };
    for (let i = 0; i < frames.length; i++) {
      if (planted[i] && s < 0) s = i;
      if (!planted[i] && s >= 0) close(i - 1);
    }
    close(frames.length - 1);
  }
  void fps;
  return out.sort((a, b) => a.startT - b.startT);
}

const median = (xs: number[]): number | null => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const r2 = (x: number | null): number | null => (x === null ? null : Math.round(x * 100) / 100);

export interface SlideSummary { count: number; medianCm: number | null; p90Cm: number | null; maxCm: number | null }
export function slideSummary(st: readonly Stance[]): SlideSummary {
  const xs = st.map((s) => s.slideCm).sort((a, b) => a - b);
  return { count: xs.length, medianCm: r2(median(xs)), p90Cm: r2(xs.length ? xs[Math.min(xs.length - 1, Math.floor(0.9 * xs.length))] : null), maxCm: r2(xs.length ? xs[xs.length - 1] : null) };
}

/** Local rotation step of one bone between two frames, degrees. */
export function quatStepDeg(a: readonly number[], b: readonly number[]): number {
  const d = Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]);
  return 2 * Math.acos(Math.min(1, d)) * DEG;
}

export interface Pop { t: number; bone: string; degPerSec: number; neighbourRatio: number; phase: string; nearTransition: boolean }
export const POP_DEG_PER_SEC = 600, POP_NEIGHBOUR_RATIO = 3.5;
/**
 * Pop detector (hoopsTransitions.ts:6): a bone turning at ≥ 600 °/s AND ≥ 3.5× its neighbouring frames' rate for that bone.
 * The neighbour rate is the larger of the frame before and the frame after, floored at 1 °/s.
 */
export function pops(frames: readonly Frame[], fps: number): Pop[] {
  const out: Pop[] = [];
  if (frames.length < 4) return out;
  const bones = Object.keys(frames[0].bones);
  const changeAt: number[] = [];
  for (let i = 1; i < frames.length; i++) if (frames[i].clip !== frames[i - 1].clip) changeAt.push(i);
  const win = Math.round(fps * 0.25);
  for (const bone of bones) {
    const rate: number[] = [0];
    for (let i = 1; i < frames.length; i++) rate.push(quatStepDeg(frames[i - 1].bones[bone], frames[i].bones[bone]) * fps);
    for (let i = 2; i < frames.length - 1; i++) {
      if (rate[i] < POP_DEG_PER_SEC) continue;
      const nb = Math.max(rate[i - 1], rate[i + 1], 1);
      if (rate[i] < POP_NEIGHBOUR_RATIO * nb) continue;
      out.push({ t: frames[i].t, bone, degPerSec: Math.round(rate[i]), neighbourRatio: Math.round((rate[i] / nb) * 10) / 10, phase: frames[i].phase, nearTransition: changeAt.some((c) => Math.abs(c - i) <= win) });
    }
  }
  return out.sort((a, b) => a.t - b.t);
}

export interface Transition { t: number; from: string | null; to: string | null; fadeSec: number | null; phase: string }
export function transitions(frames: readonly Frame[]): Transition[] {
  const out: Transition[] = [];
  for (let i = 1; i < frames.length; i++) if (frames[i].clip !== frames[i - 1].clip) out.push({ t: frames[i].t, from: frames[i - 1].clip, to: frames[i].clip, fadeSec: frames[i].fadeSec, phase: frames[i].phase });
  return out;
}

export interface PhaseYaw { phase: string; peakYawDegPerFrame: number; peakDrawnYawDegPerFrame: number; peakRollDeg: number }
/** Peak yaw per rendered frame, of the sim root and of the drawn body (root yaw plus the pose node's own turn). */
export function yawAndRoll(frames: readonly Frame[]): PhaseYaw[] {
  const by = new Map<string, PhaseYaw>();
  for (let i = 1; i < frames.length; i++) {
    const f = frames[i], p = frames[i - 1];
    const e = by.get(f.phase) ?? { phase: f.phase, peakYawDegPerFrame: 0, peakDrawnYawDegPerFrame: 0, peakRollDeg: 0 };
    e.peakYawDegPerFrame = Math.max(e.peakYawDegPerFrame, Math.abs(wrap(f.yaw - p.yaw)) * DEG);
    e.peakRollDeg = Math.max(e.peakRollDeg, Math.abs(f.roll) * DEG, Math.abs(p.roll) * DEG);
    by.set(f.phase, e);
  }
  return [...by.values()].map((e) => ({ ...e, peakYawDegPerFrame: r2(e.peakYawDegPerFrame)!, peakRollDeg: r2(e.peakRollDeg)! }));
}

export interface RunReport {
  mode: ModeId; fps: number; frames: number;
  slide: { steady: SlideSummary; start: SlideSummary; stop: SlideSummary; turnRest: SlideSummary; turnRun: SlideSummary; slope: SlideSummary; step: SlideSummary };
  pops: { total: number; nearTransition: number; list: Pop[] };
  transitions: Transition[];
  blendDurationsSec: (number | null)[];
  yaw: PhaseYaw[];
  peakYawRestTurnDegPerFrame: number;
  peakRollDeg: number;
  clipsSeen: string[];
  terrain?: Record<'slope' | 'step', { frames: number; rootYMax: number; clips: string[] }>;
}

export function analyse(mode: ModeId, fps: number, frames: readonly Frame[]): RunReport {
  const st = stances(frames, fps);
  const inKind = (...k: Phase['kind'][]) => st.filter((s) => k.includes(s.kind));
  const steady = st.filter((s) => s.kind === 'gait' && ['walk', 'jog', 'run', 'sprint'].includes(s.phase));
  // a start: the first stance after leaving the stand into walk
  const starts = st.filter((s) => s.phase === 'walk').slice(0, 2);
  const pp = pops(frames, fps);
  const tr = transitions(frames);
  const yaw = yawAndRoll(frames);
  const rest = yaw.filter((y) => y.phase === 'turn90_rest' || y.phase === 'turn180_rest').map((y) => y.peakYawDegPerFrame);
  return {
    mode, fps, frames: frames.length,
    slide: { steady: slideSummary(steady), start: slideSummary(starts), stop: slideSummary(inKind('stop')), turnRest: slideSummary(inKind('turn_rest')), turnRun: slideSummary(inKind('turn_run')), slope: slideSummary(inKind('slope')), step: slideSummary(inKind('step')) },
    pops: { total: pp.length, nearTransition: pp.filter((p) => p.nearTransition).length, list: pp.slice(0, 40) },
    transitions: tr,
    blendDurationsSec: tr.map((t) => t.fadeSec),
    yaw,
    peakYawRestTurnDegPerFrame: rest.length ? Math.max(...rest) : 0,
    peakRollDeg: yaw.length ? Math.max(...yaw.map((y) => y.peakRollDeg)) : 0,
    clipsSeen: [...new Set(frames.map((f) => f.clip ?? 'none'))],
  };
}

// ── the rig ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
let loaderPatched = false;
function serveLocalModels(): void {
  if (loaderPatched) return;
  loaderPatched = true;
  (globalThis as { fetch?: unknown }).fetch = async () => ({ ok: false, status: 404, json: async () => null });
  // tsx loads the app's .ts modules through CommonJS and this .mts as ESM, so @babylonjs/core exists twice in the process.
  // Patch both copies, or the library keeps fetching over the network (no XMLHttpRequest in node).
  const cjs = createRequire(import.meta.url)('@babylonjs/core') as { SceneLoader: typeof SceneLoader };
  for (const SL of new Set([SceneLoader, cjs.SceneLoader])) {
    const real = SL.LoadAssetContainerAsync.bind(SL);
    SL.LoadAssetContainerAsync = ((root: string, file: string, scene: Scene) =>
      real('', 'data:model/gltf-binary;base64,' + readFileSync('public' + root + file).toString('base64'), scene, undefined, '.glb')) as typeof SceneLoader.LoadAssetContainerAsync;
  }
}

interface PhaseAt { phase: Phase; tInPhase: number }
function phaseAt(t: number, script: readonly Phase[] = SCRIPT): PhaseAt {
  let acc = 0;
  for (const p of script) { if (t < acc + p.sec) return { phase: p, tInPhase: t - acc }; acc += p.sec; }
  const last = script[script.length - 1];
  return { phase: last, tInPhase: last.sec };
}
export const SCRIPT_SEC = SCRIPT.reduce((a, p) => a + p.sec, 0);

/**
 * Slope and step get their own straight runs from the origin toward +z, because the turns above leave the body facing elsewhere.
 * slope: flat to z 4, then a grade of 0.15 (about 8.5°) up to z 16, flat after. step: flat to z 6, then 0.2 m up (under stepUp 0.45).
 */
export type Terrain = 'flat' | 'slope' | 'step';
export function terrainY(kind: Terrain, x: number, z: number): number {
  void x;
  if (kind === 'slope') return z <= 4 ? 0 : z >= 16 ? 0.15 * 12 : 0.15 * (z - 4);
  if (kind === 'step') return z < 6 ? 0 : 0.2;
  return 0;
}
export const TERRAIN_SCRIPT: Record<'slope' | 'step', readonly Phase[]> = {
  slope: [
    { name: 'stand', sec: 1, mag: 0, dirDeg: 0, kind: 'stand' },
    { name: 'slope_run', sec: 4.5, mag: RUN_MAG, dirDeg: 0, kind: 'slope' },
    { name: 'slope_stop', sec: 1.5, mag: 0, dirDeg: 0, kind: 'stop' },
  ],
  step: [
    { name: 'stand', sec: 1, mag: 0, dirDeg: 0, kind: 'stand' },
    { name: 'step_run', sec: 3.5, mag: RUN_MAG, dirDeg: 0, kind: 'step' },
    { name: 'step_stop', sec: 1.5, mag: 0, dirDeg: 0, kind: 'stop' },
  ],
};

async function runSegment(mode: ModeId, fps: number, script: readonly Phase[], terrain: Terrain): Promise<Frame[]> {
  if (!slice0MeasureOn()) throw new Error(`${SLICE0_FLAG} is off (default): the Slice 0 bench does not run`);
  serveLocalModels();
  const { CharacterLibrary } = await import('../../../lib/babylon/core/CharacterLibrary');
  const { DEFAULT_HERO_URL } = await import('../../../lib/babylon/core/athleteRoster');
  const engine = new NullEngine();
  const dt = 1 / fps;
  (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => dt * 1000;
  const scene = new Scene(engine);
  // NullEngine renders far faster than real time and Babylon advances clips by the wall clock, so pin the clip clock to the
  // rendered frame: a constant 16 ms per render, scaled so one rendered frame is exactly 1/fps of clip time.
  scene.useConstantAnimationDeltaTime = true;
  // The constant step is a fixed 16 ms per render and ignores animationTimeScale, so the clips are advanced by hand with the
  // frame's own step (below) and the render itself does not advance them again.
  new FreeCamera('loco_s0_cam', new Vector3(0, 2, -5), scene);
  scene.metadata = { felTier: 'desktop', felModeId: mode };
  const c = await CharacterLibrary.spawn(scene, DEFAULT_HERO_URL, { role: 'player' });
  const body = new TransformNode('loco_s0_body', scene);
  const pose = new TransformNode('loco_s0_pose', scene);
  pose.parent = body;
  c.root.parent = pose; c.root.position.set(0, 0, 0); c.root.rotation.set(0, 0, 0);
  const sk: Skeleton = c.skeleton;
  const nodeOf = (n: string) => sk.bones.find((b) => b.name.replace(/_c\d+$/, '') === n)?.getTransformNode() ?? null;
  const lA = nodeOf('LeftFoot'), rA = nodeOf('RightFoot'), lT = nodeOf('LeftToeBase'), rT = nodeOf('RightToeBase');
  if (!lA || !rA || !lT || !rT) throw new Error('rig has no ankle / toe bones');
  const boneNodes = sk.bones.map((b) => ({ name: b.name.replace(/_c\d+$/, ''), n: b.getTransformNode() })).filter((b) => b.n);

  // record the fade each clip change was asked for
  let lastFade: number | null = null;
  const anim = c.animator as unknown as { play: (n: string, o?: { fadeSec?: number }) => unknown };
  const realPlay = anim.play.bind(c.animator);
  anim.play = (n: string, o?: { fadeSec?: number }) => { lastFade = o?.fadeSec ?? 0.15; return realPlay(n, o); };

  const frames: Frame[] = [];
  const world = WORLD_MODES.includes(mode);
  const sample = (t: number, ph: Phase, yaw: number, speed: number): void => {
    (scene as unknown as { _animate: (dtMs?: number) => void })._animate(dt * 1000);
    scene.animationsEnabled = false;
    scene.render();
    scene.animationsEnabled = true;
    body.computeWorldMatrix(true);
    const P = (n: TransformNode): V3 => { n.computeWorldMatrix(true); const p = n.getAbsolutePosition(); return { x: p.x, y: p.y, z: p.z }; };
    const bones: Frame['bones'] = {};
    for (const b of boneNodes) { const q = b.n!.rotationQuaternion ?? Quaternion.FromEulerVector(b.n!.rotation); bones[b.name] = [q.x, q.y, q.z, q.w]; }
    const g = c.animator.currentGroup;
    frames.push({ t, phase: ph.name, kind: ph.kind, root: { x: body.position.x, y: body.position.y, z: body.position.z }, yaw, roll: pose.rotation.z, speed,
      lAnkle: P(lA), rAnkle: P(rA), lToe: P(lT), rToe: P(rT), clip: g?.name ?? null, clipRate: g ? Math.abs(g.speedRatio) : 0, fadeSec: lastFade, bones });
  };

  if (world) {
    const { createMovementSystem } = await import('../../../lib/babylon/adventure/movement/index');
    const { bindMovementView } = await import('../../../lib/babylon/adventure/movement/view');
    const { fakeWorld, makeActor, Runner } = await import('../../../lib/babylon/adventure/movement/testkit');
    const w = fakeWorld({ ground: (x: number, z: number) => terrainY(terrain, x, z) });
    const a = w.add(makeActor('loco_s0_player', 'player'));
    const mv = createMovementSystem();
    const runner = new Runner(w, [mv]);
    const view = bindMovementView({ animator: c.animator, poseNode: pose, actor: () => w.actors.get(a.id), telemetry: () => mv.inspect(a.id), clock: () => runner.tSec });
    const inp = runner.input(a.id);
    const perFrame = Math.max(1, Math.round(60 / fps));
    const total = Math.round(script.reduce((a, p) => a + p.sec, 0) * fps);
    for (let k = 0; k < total; k++) {
      for (let s = 0; s < perFrame; s++) {
        const { phase } = phaseAt(runner.tSec, script);
        const d = (phase.dirDeg * Math.PI) / 180;
        inp.move.x = Math.sin(d) * phase.mag; inp.move.y = Math.cos(d) * phase.mag; inp.dashHeld = !!phase.sprint;
        runner.tick();
      }
      const { phase } = phaseAt(runner.tSec, script);
      body.position.set(a.pos.x, a.pos.y, a.pos.z); body.rotation.y = a.facingYaw;
      view.sync(dt);
      sample(runner.tSec, phase, a.facingYaw, Math.hypot(a.vel.x, a.vel.z));
    }
    view.dispose();
  } else {
    const { BasketballAnimTree } = await import('../../../lib/babylon/anim/basketballTree');
    const tree = new BasketballAnimTree(c.animator);
    let x = 0, z = 0, yaw = 0, v = 0, heading = 0;
    const total = Math.round(script.reduce((a, p) => a + p.sec, 0) * fps);
    for (let k = 0; k < total; k++) {
      const t = k * dt;
      const { phase } = phaseAt(t, script);
      const want = phase.mag === 0 ? 0 : phase.sprint ? HOOPS_SPEED.sprint : HOOPS_SPEED[phase.name] ?? (phase.mag >= RUN_MAG ? HOOPS_SPEED.run : phase.mag >= JOG_MAG ? HOOPS_SPEED.jog : HOOPS_SPEED.walk);
      const acc = want > v ? 12 : 16;
      v = want > v ? Math.min(want, v + acc * dt) : Math.max(want, v - acc * dt);
      const wantDir = (phase.dirDeg * Math.PI) / 180;
      if (phase.mag > 0) {
        const dy = wrap(wantDir - heading);
        const maxTurn = (v <= 3.2 ? Infinity : 10) * dt;
        heading = Math.abs(dy) <= maxTurn ? wantDir : heading + Math.sign(dy) * maxTurn;
        yaw = heading;
      }
      x += Math.sin(heading) * v * dt; z += Math.cos(heading) * v * dt;
      body.position.set(x, terrainY(terrain, x, z), z); body.rotation.y = yaw;
      tree.update({ dtSec: dt, speedMps: v, speed01: Math.min(1, v / 6.4), crossover: false, nearestDefender: Infinity, hasBall: true, shooting: false, dunking: false, driving: false, defending: false, bracing: false, staggered: false });
      sample(t + dt, phase, yaw, v);
    }
  }
  scene.dispose(); engine.dispose();
  return frames;
}

export async function runMode(mode: ModeId, fps: number, keepFrames = false): Promise<RunReport & { frameLog?: Frame[] }> {
  if (!slice0MeasureOn()) throw new Error(`${SLICE0_FLAG} is off (default): the Slice 0 bench does not run`);
  const main = await runSegment(mode, fps, SCRIPT, 'flat');
  const slope = await runSegment(mode, fps, TERRAIN_SCRIPT.slope, 'slope');
  const step = await runSegment(mode, fps, TERRAIN_SCRIPT.step, 'step');
  // each segment is its own scene from the origin; offset the later ones' clocks so the log stays in order
  const off1 = (main.at(-1)?.t ?? 0) + 1, off2 = off1 + (slope.at(-1)?.t ?? 0) + 1;
  for (const f of slope) f.t += off1;
  for (const f of step) f.t += off2;
  const rep = analyse(mode, fps, main);
  const stSlope = slideSummary(stances(slope, fps).filter((x) => x.kind === 'slope'));
  const stStep = slideSummary(stances(step, fps).filter((x) => x.kind === 'step'));
  rep.slide.slope = stSlope; rep.slide.step = stStep;
  const extraPops = [...pops(slope, fps), ...pops(step, fps)];
  rep.pops.total += extraPops.length; rep.pops.nearTransition += extraPops.filter((x) => x.nearTransition).length;
  rep.pops.list = [...rep.pops.list, ...extraPops].slice(0, 40);
  rep.transitions = [...rep.transitions, ...transitions(slope), ...transitions(step)];
  rep.blendDurationsSec = rep.transitions.map((t) => t.fadeSec);
  rep.terrain = {
    slope: { frames: slope.length, rootYMax: Math.max(...slope.map((f) => f.root.y)), clips: [...new Set(slope.map((f) => f.clip ?? 'none'))] },
    step: { frames: step.length, rootYMax: Math.max(...step.map((f) => f.root.y)), clips: [...new Set(step.map((f) => f.clip ?? 'none'))] },
  };
  const frames = [...main, ...slope, ...step];
  return keepFrames ? { ...rep, frameLog: frames } : rep;
}

async function main(): Promise<void> {
  if (!slice0MeasureOn()) { console.log(`LOCO Slice 0 bench is OFF (${SLICE0_FLAG} is not "1", the default). Nothing was measured.`); return; }
  const args = process.argv.slice(2);
  const arg = (n: string): string | undefined => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
  const fpsList = (arg('--fps') ?? '60,30').split(',').map(Number);
  const modes = (arg('--modes')?.split(',') ?? IN_SCOPE_MODES) as ModeId[];
  const keep = args.includes('--frames');
  const runs: unknown[] = [];
  for (const fps of fpsList) for (const m of modes) {
    const r = await runMode(m, fps, keep);
    runs.push(r);
    const s = r.slide;
    console.error(`[${m} @${fps}] steady slide median ${s.steady.medianCm} cm (n ${s.steady.count}), stop ${s.stop.medianCm}, rest-turn yaw peak ${r.peakYawRestTurnDegPerFrame}°/frame, pops ${r.pops.total} (${r.pops.nearTransition} near a clip change)`);
  }
  console.log(JSON.stringify({ flag: SLICE0_FLAG, baseline: 'all switches at default (Slice 0 adds no locomotion switch)', script: SCRIPT, runs }, null, 2));
}

if (process.argv[1] && /loco-bench\.mts$/.test(process.argv[1])) main().catch((e) => { console.error(e); process.exit(1); });
