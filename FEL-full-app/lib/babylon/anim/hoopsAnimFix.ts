// hoopsAnimFix — THE POP GUARD: the last pass on a hoops body's DRAWN pose (lane/hoops-anim, 2026-12-14; queue "beat" item 3: "bone pops
// 70–150/min in 1v1 → target ≤ 2/min (find the causes: blends, IK snaps, clip seams)").
//
// WHAT A POP IS (scripts/probes/hoops-anim/anim-ext.mjs, the rig's own test): a bone whose local rotation turns ≥ 600 °/s in ONE frame,
// ≥ 3.5× the median of its pace over the 6 frames either side and ≥ 3× its pace 3 frames away. Measured on the drawn pose of every body
// (2026-12-14, 1 min of bot play on the deterministic clock): 1v1 225 + 144 a minute, 3v3 77–174 a body. The causes, per pop: a clip
// coming in or going out faster than its blend (clip-in / clip-out), a loop whose last key is not its first (wrap), the foot lock and the
// hand-on-ball IK switching (ik), the look turning the head (drawn-only: mostly the neck and the head of the off-ball bodies), and the
// layers above the clips (base: the shins — a knee pole that flips — and the forearms). animPolish's snap easing already eases the
// upper body, but at 720 °/s — itself over the 600 floor, so an eased snap still reads as a pop — and only BEFORE the foot lock, the
// hands and the look, which add their own.
//
// THE FIX: INERTIALIZATION, on every bone, after every layer. One frame's jump in a bone's rotation (a pace ≥ GUARD_FLOOR_DEG_S and ≥
// GUARD_K × its own recent pace — the meter's test, run causally on what the layers handed the draw) is not drawn: the bone carries on
// where it was going (its last frame's turn, capped), and the gap from there to the pose the layers want is an OFFSET that closes on a
// critically damped spring (GUARD_HZ, drawn at no more than GUARD_PEAK_DEG_S; a gap over GUARD_MAX_OFF_DEG is eased by that much only).
// A run of fast frames is absorbed for up to GUARD_HOLD_FRAMES (the meter calls a short burst a pop), then let go onto its spring.
//
// MEASURED (2026-12-14, scripts/probes/hoops-anim/replay.mts on a rig dump of 1 min of 1v1 bot play): pops 244 → 100/min (me) and
// 98 → 33/min (foe); the drawn bone sits off the game's pose by p90 3.8°, p99 42° (6% of bone-frames > 10°). The ≤ 2/min target is not
// reachable by a causal last pass: the rest are in the clips and the blends themselves (their seams, a 720 °/s snap easing that runs
// into a stop), and easing them harder leaves the arms far off the pose (uncapped: 60/min but p99 79° off). It SHIPS OFF for the
// owner's eye.
// Whatever made the jump — a seam, a blend, an IK switch, a look — the drawn bone moves smoothly, and lands exactly on the pose the layers
// want (the offset is relative: the clip keeps playing under it). A bone moving fast at its own pace (a dribble, a swing, a release) is
// never touched: only a frame far off its own neighbours.
//
// DRAWN ONLY, like animPolish (whose restore list this copies): it writes in onBeforeCameraRender, kept LAST (after animPolish), and puts
// back every rotation it wrote — and the cached world matrices under it — right after the draw, so nothing the game reads between frames
// (a hand for a release, a foot, the ball) ever sees it, and the game runs to the bit as before. The bones the ball hangs from are left
// alone (as animPolish leaves them): the ball is never moved. A body placed (its root jumps > TELEPORT_M) starts fresh: a placement is not
// a pop. Knob 0 = the drawn pose as before. No mesh, no material, no draw: CPU, ~20 bones a body.
//
// RIG-ADJACENT. GATE 0 is hoopsAnim.rig.test.ts (the hero GLB through the 22-bone spec).
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, Camera, Nullable, Observer, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { animDt } from './motionLayers';
import { feel } from '../../feel-panel/feel';   // feel-panel knobs anim.popGuard* (lib/feel-panel/knobs.ts, group "Anim · hoops")

// ── the knobs ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** 1 = the pop guard runs on every hoops body's drawn pose; 0 = the drawn pose as before. Knob `anim.popGuard`. SHIPS OFF (0): measured on
 *  the rig it cuts the pops by about half, but the drawn pose then sits off the game's pose (p99 ~40° a bone), which the owner's eye
 *  has to judge (docs/FEEL-PANEL.md "hoops-anim"). */
export const POP_GUARD = 0;
/** How fast a guarded gap closes: the critically damped spring's rate (1/s). Higher = a snappier catch-up, a faster drawn turn. Knob
 *  `anim.popGuardHz`. (new: 24, picked on the rig replay — scripts/probes/hoops-anim/replay.mts) */
export const GUARD_HZ = 24;
/** A bone turning at least this fast in one frame (deg/s)… (the meter's floor is 600; the guard starts lower so an eased jump stays under it) */
export const GUARD_FLOOR_DEG_S = 420;
/** …and this many times its recent pace (the median of its last GUARD_WINDOW frames, floored at GUARD_MIN_PACE_DEG_S) is a jump. */
export const GUARD_K = 3;
export const GUARD_WINDOW = 6;
export const GUARD_MIN_PACE_DEG_S = 60;
/** A jump followed by a frame at least this share of its pace (and over the floor) is the same jump going on: absorbed too… */
export const GUARD_SUSTAIN = 0.5;
/** …for up to this many frames in a row (the meter calls a burst of 1–3 fast frames among slow ones a pop). Longer is a fast move
 *  starting (a release, a swing out of a stand): let go — the offset already taken closes on its spring, never at once (measured on the
 *  rig, 2026-12-14: dropping it at once drew the rest of the jump in one frame, and the guard cut nothing). */
export const GUARD_HOLD_FRAMES = 6;

/** The bone carries on through a jump at its last frame's turn, capped here (deg a frame). */
export const GUARD_CARRY_MAX_DEG = 8;
/** …but never drawn faster than this (deg/s): a big gap closes at a lower rate (the spring's peak pace is gap × rate / e). */
export const GUARD_PEAK_DEG_S = 550;
/** A gap bigger than this (deg) is only eased by this much: the rest is drawn at once. A pose that far off is a real change (a cut, a
 *  catch), and easing it whole leaves the drawn arm far from the game's for half a second (measured: uncapped, p99 79° off). */
export const GUARD_MAX_OFF_DEG = 45;
/** The probe's seam (scripts/probes/hoops-anim/replay.mts sweeps these offline); the game never writes it. */
export const guardTune = { floor: 0, k: 0, hold: 0, sustain: 0, maxOff: 0, peak: 0 };
Object.assign(guardTune, { floor: GUARD_FLOOR_DEG_S, k: GUARD_K, hold: GUARD_HOLD_FRAMES, sustain: GUARD_SUSTAIN, maxOff: GUARD_MAX_OFF_DEG, peak: GUARD_PEAK_DEG_S });
/** A body whose root moved this far in a frame was placed: its guard starts fresh. */
export const TELEPORT_M = 0.5;
/** A gap this small (deg) with a spring this slow (deg/s) is closed: the bone is drawn as the layers want. */
const DONE_DEG = 0.05, DONE_DEG_S = 1;

export function popGuardOn(): boolean { return feel('anim.popGuard', POP_GUARD) >= 0.5; }

// ── pure: the rotation-vector helpers and one bone's step ────────────────────────────────────────────────────────────────────────
const R2D = 180 / Math.PI;
/** The angle between two rotations (deg). */
export function qAngleDeg(a: Quaternion, b: Quaternion): number { return 2 * Math.acos(Math.min(1, Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w))) * R2D; }
/** log: the rotation vector (axis × angle, rad) of a unit quaternion, the short way round. */
export function qLog(q: Quaternion, out: Vector3): Vector3 {
  const s = q.w < 0 ? -1 : 1; const w = Math.min(1, q.w * s); const half = Math.acos(w); const sn = Math.sin(half);
  if (sn < 1e-7) return out.set(q.x * s * 2, q.y * s * 2, q.z * s * 2);
  const k = (2 * half) / sn * s; return out.set(q.x * k, q.y * k, q.z * k);
}
/** exp: the unit quaternion of a rotation vector. */
export function qExp(v: Vector3, out: Quaternion): Quaternion {
  const a = Math.hypot(v.x, v.y, v.z); if (a < 1e-9) return out.set(v.x / 2, v.y / 2, v.z / 2, 1).normalize();
  const k = Math.sin(a / 2) / a; return out.set(v.x * k, v.y * k, v.z * k, Math.cos(a / 2));
}

/** One bone's memory. */
export interface GuardBone {
  /** what the layers handed the draw last frame, what was drawn last frame and the frame before */
  inQ: Quaternion | null; outQ: Quaternion; out2Q: Quaternion; has2: boolean;
  /** the offset (drawn = exp(off) ⊗ wanted, parent space) and its rate, rad and rad/s */
  off: Vector3; offV: Vector3;
  /** the spring's rate for the gap now closing (1/s) */
  rate: number;
  /** the bone's recent paces (deg/s) */
  pace: number[];
  /** the pace of the jump caught last frame (0: none) */
  lastJump: number;
  /** frames of the jump run in hand (0: none) */
  run: number;
  jumps: number; released: number;
}
export const guardBone = (): GuardBone => ({ inQ: null, outQ: new Quaternion(), out2Q: new Quaternion(), has2: false, off: new Vector3(), offV: new Vector3(), rate: GUARD_HZ, pace: [], lastJump: 0, run: 0, jumps: 0, released: 0 });
export function guardReset(g: GuardBone): void { g.inQ = null; g.has2 = false; g.off.set(0, 0, 0); g.offV.set(0, 0, 0); g.pace.length = 0; g.lastJump = 0; g.run = 0; }

const _srt: number[] = [];
const median = (a: readonly number[]): number => {
  const n = a.length; _srt.length = n;
  for (let i = 0; i < n; i++) { const v = a[i]; let j = i - 1; while (j >= 0 && _srt[j] > v) { _srt[j + 1] = _srt[j]; j--; } _srt[j + 1] = v; }
  return n ? _srt[Math.floor(n / 2)] : 0;
};
const _d = new Quaternion(), _p = new Quaternion(), _i = new Quaternion(), _e = new Quaternion();
/**
 * One bone, one frame (pure). `want`: the rotation the layers handed the draw. Writes the rotation to draw into `out` and returns true when
 * it differs from `want` (false: draw the layers' pose as it is).
 */
export function guardStep(g: GuardBone, want: Quaternion, dt: number, hz: number, out: Quaternion): boolean {
  if (!g.inQ) { g.inQ = want.clone(); g.outQ.copyFrom(want); g.has2 = false; g.off.set(0, 0, 0); g.offV.set(0, 0, 0); g.pace.length = 0; out.copyFrom(want); return false; }
  // 1) the spring closes last frame's gap (critically damped, exact: x' = (x + (v + ωx)dt)e^(-ωdt), v' = (v − ω(v + ωx)dt)e^(-ωdt))
  const w = Math.min(hz, g.rate), e = Math.exp(-w * dt);
  for (const c of ['x', 'y', 'z'] as const) {
    const x = g.off[c], v = g.offV[c], j = v + w * x;
    g.off[c] = (x + j * dt) * e; g.offV[c] = (v - w * j * dt) * e;
  }
  // 2) a jump in what the layers want: the bone carries on where it was going, and the gap becomes the offset
  const now = qAngleDeg(g.inQ, want) / dt;
  // a jump that KEEPS GOING the next frame was not a jump but a fast move starting (a release, a swing out of a stand): let it go at once
  // (the meter reads it the same way: a bone fast among fast neighbours is not a pop)
  const T = guardTune;
  const going = g.run > 0 && now >= Math.max(T.floor, T.sustain * g.lastJump);
  let jump: boolean;
  if (going) {
    jump = g.run < T.hold;   // the jump goes on: absorbed, up to the hold
    if (jump) g.run++; else { g.released++; }   // a fast move after all: the bone follows it, the offset taken closes on its spring
  } else {
    jump = now >= T.floor && now >= T.k * Math.max(GUARD_MIN_PACE_DEG_S, median(g.pace));   // (a fast move starting reads as a jump too, and is let go after the hold)
    g.run = jump ? 1 : 0;
    if (jump) g.lastJump = now;
  }
  if (!jump && !going) g.lastJump = 0;
  g.pace.push(now); if (g.pace.length > GUARD_WINDOW) g.pace.shift();
  g.inQ.copyFrom(want);
  if (jump) {
    // where the drawn bone was going: last frame's turn again (parent space: d = out ⊗ out2⁻¹), capped
    if (g.has2) {
      Quaternion.InverseToRef(g.out2Q, _i); g.outQ.multiplyToRef(_i, _d);
      const a = qAngleDeg(_d, Quaternion.Identity()); if (a > GUARD_CARRY_MAX_DEG) Quaternion.SlerpToRef(Quaternion.Identity(), _d, GUARD_CARRY_MAX_DEG / a, _d);
      _d.multiplyToRef(g.outQ, _p);
    } else _p.copyFrom(g.outQ);
    Quaternion.InverseToRef(want, _i); _p.multiplyToRef(_i, _e); qLog(_e, g.off); g.offV.set(0, 0, 0);
    { const a = g.off.length() * R2D; if (a > T.maxOff) g.off.scaleInPlace(T.maxOff / a); }
    g.rate = Math.min(hz, (T.peak * Math.E) / Math.max(1e-6, g.off.length() * R2D));
    g.jumps++;
  }
  // 3) draw = exp(off) ⊗ want
  const moved = g.off.lengthSquared() > (DONE_DEG / R2D) ** 2 || g.offV.lengthSquared() > (DONE_DEG_S / R2D) ** 2;
  if (moved) { qExp(g.off, _e); _e.multiplyToRef(want, out); out.normalize(); } else { g.off.set(0, 0, 0); g.offV.set(0, 0, 0); out.copyFrom(want); }
  g.out2Q.copyFrom(g.outQ); g.outQ.copyFrom(out); g.has2 = true;
  return moved;
}

// ── the layer ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface PopGuardBody { skeleton: Skeleton; root: TransformNode }
export interface PopGuardHandle {
  dispose(): void;
  /** Probe reads: jumps caught so far, bones drawn off the layers' pose last frame, ms spent. */
  readonly debug: { jumps: number; drawnOff: number; ms: number };
}
const lq = (n: TransformNode): Quaternion => n.rotationQuaternion ?? Quaternion.FromEulerVector(n.rotation);
type WorldCache = { _worldMatrix: Matrix; _absolutePosition: Vector3; _isAbsoluteSynced: boolean; _worldMatrixDeterminantIsDirty: boolean; _currentRenderId: number };

/** Mount AFTER every body's animPolish (its draw observer then runs after theirs every frame, and its restore before theirs). */
export function mountPopGuard(scene: Scene, bodies: readonly PopGuardBody[], ball: () => AbstractMesh | null): PopGuardHandle {
  const bs = bodies.map((b) => {
    const nodes = b.skeleton.bones.map((x) => x.getTransformNode()).filter((n): n is TransformNode => !!n);
    return { root: b.root, nodes, mem: nodes.map(() => guardBone()), last: new Vector3(), seen: false };
  });
  const debug = { jumps: 0, drawnOff: 0, ms: 0 };
  const saved: { n: TransformNode; ref: Nullable<Quaternion>; q: Quaternion }[] = [];
  const cached: { n: TransformNode; m: Matrix; p: Vector3; rid: number }[] = []; const cachedSet = new Set<TransformNode>();
  const keep = (n: TransformNode): void => { if (cachedSet.has(n)) return; cachedSet.add(n); const w = n as unknown as WorldCache; if (!w._worldMatrix || !w._absolutePosition) return; cached.push({ n, m: w._worldMatrix.clone(), p: w._absolutePosition.clone(), rid: w._currentRenderId }); };
  const written: TransformNode[] = [];
  const ballUp = new Set<TransformNode>();
  const _o = new Quaternion();
  let lastFrame = -1;
  const resetAll = (): void => { for (const b of bs) { b.seen = false; for (const m of b.mem) guardReset(m); } };

  const preObs: Observer<Scene> = scene.onAfterAnimationsObservable.add(() => { scene.onBeforeCameraRenderObservable.makeObserverBottomPriority(drawObs); });
  const drawObs: Observer<Camera> = scene.onBeforeCameraRenderObservable.add(() => {
    const fid = scene.getFrameId(); if (fid === lastFrame) return; lastFrame = fid;   // once a drawn frame
    if (!popGuardOn()) { resetAll(); return; }
    const dt = animDt(scene.getEngine().getDeltaTime() / 1000, scene.animationTimeScale);
    if (!(dt > 0)) return;   // a hit-stop: the pose stands, and so does the guard
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    const hz = feel('anim.popGuardHz', GUARD_HZ);
    ballUp.clear(); for (let p = ball()?.parent as TransformNode | null, i = 0; p && i < 40; p = p.parent as TransformNode | null, i++) ballUp.add(p);
    let off = 0;
    for (const b of bs) {
      if (b.root.isDisposed()) continue;
      const rp = b.root.getAbsolutePosition();   // the CACHED root (never forced)
      const placed = b.seen && Math.hypot(rp.x - b.last.x, rp.z - b.last.z) > TELEPORT_M; b.last.copyFrom(rp);
      if (!b.seen || placed) { b.seen = true; for (const m of b.mem) guardReset(m); }
      for (let k = 0; k < b.nodes.length; k++) {
        const n = b.nodes[k], m = b.mem[k];
        if (ballUp.has(n)) { guardReset(m); continue; }   // the ball hangs from it: never written (animPolish's rule)
        const q = lq(n);
        if (!guardStep(m, q, dt, hz, _o)) continue;
        const ref = n.rotationQuaternion; saved.push({ n, ref, q: q.clone() });
        keep(n); for (const d of n.getDescendants(false)) keep(d as TransformNode);
        n.rotationQuaternion = _o.clone();   // a FRESH quaternion (a clip's reference to the old one must not see this write)
        written.push(n); off++;
      }
    }
    // the written bones and everything under them, top down (skeleton order: a parent before its children)
    for (const n of written) { n.computeWorldMatrix(true); for (const d of n.getDescendants(false)) (d as TransformNode).computeWorldMatrix?.(true); }
    written.length = 0;
    debug.drawnOff = off; debug.jumps = bs.reduce((a, b) => a + b.mem.reduce((s, m) => s + m.jumps, 0), 0);
    if (t0) debug.ms += performance.now() - t0;
  });
  const postObs: Observer<Scene> = scene.onAfterRenderObservable.add(() => {
    if (!saved.length) return;
    // put back in reverse (a bone written twice goes back to what the layers left)
    for (let i = saved.length - 1; i >= 0; i--) { const s = saved[i]; if (s.ref) { s.ref.copyFrom(s.q); s.n.rotationQuaternion = s.ref; } else s.n.rotationQuaternion = null; }
    const rid = scene.getRenderId();
    for (const c of cached) { const w = c.n as unknown as WorldCache; if (c.rid === rid) { w._worldMatrix.copyFrom(c.m); w._absolutePosition.copyFrom(c.p); w._isAbsoluteSynced = false; w._worldMatrixDeterminantIsDirty = true; } else c.n.computeWorldMatrix(true); }
    saved.length = 0; cached.length = 0; cachedSet.clear();
  }, undefined, true);   // inserted FIRST: ahead of animPolish's restore (mounted before), so its put-back lands last
  const handle: PopGuardHandle = {
    dispose() { scene.onAfterAnimationsObservable.remove(preObs); scene.onBeforeCameraRenderObservable.remove(drawObs); scene.onAfterRenderObservable.remove(postObs); },
    debug,
  };
  if (process.env.NODE_ENV === 'development') { const md = (scene.metadata ??= {}) as { popGuard?: PopGuardHandle }; md.popGuard = handle; }   // the rig probe's seam
  return handle;
}
