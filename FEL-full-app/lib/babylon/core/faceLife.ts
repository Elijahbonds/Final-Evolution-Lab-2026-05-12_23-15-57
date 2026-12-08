// FACE LIFE — the face moves in play (lane/players-cc0, owner 2026-12-07, "close the gap" → "Both"; docs/PLAN-ART-10PHASE.md bar A
// "Life: a blink every 2–6 s; eye look-at; an effort face on the gather, a shout on a big make"). Knob `art.faceLife` (0 = a still face).
//
// It drives the brief's face shapes (docs/ART-BRIEF-CONSOLE-GRADE.md §1.2) on whichever face a body has:
//   · the CC0 face rig (faceRig.ts: the shapes as one shared texture; the jaw is `jawDrop`), or
//   · a body whose file carries the shapes as glTF morph targets (the art agent's console-grade players): the same names, on every
//     mesh that has them; `jawOpen` is then the full jaw and the Creator's own value is kept under what this adds.
// What it plays (presentation only: nothing here reads or writes a score, a timer, a hitbox or a tuned feel number):
//   BLINK     both eyes, every 2–6 s (BLINK_MIN_S..BLINK_MAX_S), 70 ms closing, 40 ms shut, 120 ms opening, the second eye ~10 ms
//             behind; one in six is a double blink.
//   LOOK      the eye-look shapes follow the gaze art-p1's eyeLife already computes (the ball in 1v1 and 3v3, glances otherwise): the
//             eyeballs turn (CC0 rig on desktop) or the lids follow the iris (phones, and any body without geometric eyes).
//   EFFORT    while the body plays a shot, layup or gather clip: a set jaw — brows down, eyes narrowed, lips pressed, the nose sneering;
//             stronger on a dunk (the teeth show).
//   SHOUT     on a celebration clip, or when the booth calls a make / dunk / buzzer and this body took the last shot: the jaw drops, the
//             mouth stretches, the brows knit; then a smile. A small make is just the smile. Blocked: a moment of surprise.
// Every number below is a LOOK number, new with this lane (flagged): none is a tuned feel number.
import type { AbstractMesh, Observer, Scene } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';
import { urlLook } from '../scene/QualityTier';

/** art.faceLife's shipped value: 1 = blinks, eye looks, the effort face and the shout; 0 = the face holds still, as before. */
export const FACE_LIFE = 1;
export const readFaceLife = (): number => { const u = urlLook('art.faceLife'); return u !== null ? u : feel('art.faceLife', FACE_LIFE); };

export const BLINK_MIN_S = 2, BLINK_MAX_S = 6;
export const BLINK_CLOSE_S = 0.07, BLINK_HOLD_S = 0.04, BLINK_OPEN_S = 0.12, BLINK_LAG_S = 0.012, DOUBLE_BLINK = 1 / 6;
/** An expression's rise and fall (s), and how long a shout holds before it turns into the smile. */
export const EXPR_RISE_S = 0.1, EXPR_FALL_S = 0.35, SHOUT_HOLD_S = 0.75, SMILE_HOLD_S = 1.6, SURPRISE_HOLD_S = 0.5;
/** How long after its shot a body still owns the play the booth calls. */
export const SHOOTER_WINDOW_S = 4;

/** The expression set, as brief shape names → weight (additive with the blink and the look). */
export const FACE_EXPRESSIONS: Readonly<Record<'effort' | 'dunk' | 'shout' | 'smile' | 'surprise', Readonly<Record<string, number>>>> = {
  effort: { browDownLeft: 0.55, browDownRight: 0.55, eyeSquintLeft: 0.45, eyeSquintRight: 0.45, noseSneerLeft: 0.3, noseSneerRight: 0.3,
    mouthPressLeft: 0.55, mouthPressRight: 0.55, mouthStretchLeft: 0.2, mouthStretchRight: 0.2, cheekSquintLeft: 0.25, cheekSquintRight: 0.25 },
  dunk: { browDownLeft: 0.75, browDownRight: 0.75, eyeSquintLeft: 0.55, eyeSquintRight: 0.55, noseSneerLeft: 0.5, noseSneerRight: 0.5,
    mouthStretchLeft: 0.5, mouthStretchRight: 0.5, mouthUpperUpLeft: 0.45, mouthUpperUpRight: 0.45, jaw: 0.15, cheekSquintLeft: 0.35, cheekSquintRight: 0.35 },
  shout: { jaw: 0.85, mouthStretchLeft: 0.45, mouthStretchRight: 0.45, mouthUpperUpLeft: 0.4, mouthUpperUpRight: 0.4, mouthLowerDownLeft: 0.45,
    mouthLowerDownRight: 0.45, browDownLeft: 0.4, browDownRight: 0.4, browInnerUp: 0.25, eyeSquintLeft: 0.35, eyeSquintRight: 0.35,
    noseSneerLeft: 0.35, noseSneerRight: 0.35 },
  smile: { mouthSmileLeft: 0.65, mouthSmileRight: 0.65, cheekSquintLeft: 0.4, cheekSquintRight: 0.4, eyeSquintLeft: 0.15, eyeSquintRight: 0.15, jaw: 0.06 },
  surprise: { browInnerUp: 0.8, browOuterUpLeft: 0.7, browOuterUpRight: 0.7, eyeWideLeft: 0.6, eyeWideRight: 0.6, jaw: 0.3, mouthFunnel: 0.2 },
};
export type Expression = keyof typeof FACE_EXPRESSIONS;

/** Clip names (the hoops captures and the authored clips) that are an effort, a dunk, or a celebration. */
export const EFFORT_CLIP = /(jump_?shot|jumper|shoot|(^|_)shot($|_)|layup|floater|fadeaway|hook_shot|gather|pump_fake|block_reach|euro|hop_step)/i;
export const DUNK_CLIP = /dunk(?!_score_hang)/i;
export const CELEBRATE_CLIP = /(celebrat|score_hang|_cheer|fist_pump|flex)/i;

// ── pure (faceLife.test) ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** Pure: how shut an eye is `t` seconds into a blink (0 open … 1 shut), or 0 outside it. */
export function blinkCurve(t: number): number {
  if (t < 0) return 0;
  if (t < BLINK_CLOSE_S) { const x = t / BLINK_CLOSE_S; return x * x * (3 - 2 * x); }
  if (t < BLINK_CLOSE_S + BLINK_HOLD_S) return 1;
  const u = (t - BLINK_CLOSE_S - BLINK_HOLD_S) / BLINK_OPEN_S;
  return u >= 1 ? 0 : 1 - u * u * (3 - 2 * u);
}
export const BLINK_LEN_S = BLINK_CLOSE_S + BLINK_HOLD_S + BLINK_OPEN_S;

/** Pure: the wait until the next blink, from a uniform 0..1 draw. */
export const nextBlinkS = (r: number): number => BLINK_MIN_S + (BLINK_MAX_S - BLINK_MIN_S) * Math.max(0, Math.min(1, r));

/** Pure: the eye-look weights for a gaze (yaw + = toward the character's left, pitch + = up, radians), given how far each shape turns.
 *  The left eye looks OUT to the left, the right eye IN; each weight is the angle over its shape's own angle, clamped to 0..1. */
export function lookWeights(yaw: number, pitch: number, deg: Readonly<Record<string, number>>): Record<string, number> {
  const d = (n: string) => ((deg[n] ?? 25) * Math.PI) / 180;
  const c = (x: number) => Math.max(0, Math.min(1, x));
  const w: Record<string, number> = {};
  if (yaw >= 0) { w.eyeLookOutLeft = c(yaw / d('eyeLookOutLeft')); w.eyeLookInRight = c(yaw / d('eyeLookInRight')); }
  else { w.eyeLookInLeft = c(-yaw / d('eyeLookInLeft')); w.eyeLookOutRight = c(-yaw / d('eyeLookOutRight')); }
  if (pitch >= 0) { w.eyeLookUpLeft = c(pitch / d('eyeLookUpLeft')); w.eyeLookUpRight = c(pitch / d('eyeLookUpRight')); }
  else { w.eyeLookDownLeft = c(-pitch / d('eyeLookDownLeft')); w.eyeLookDownRight = c(-pitch / d('eyeLookDownRight')); }
  return w;
}

/** Pure: which face a clip asks for (null: none). */
export function clipExpression(clip: string | null | undefined): 'effort' | 'dunk' | 'shout' | null {
  if (!clip) return null;
  if (CELEBRATE_CLIP.test(clip)) return 'shout';
  if (DUNK_CLIP.test(clip)) return 'dunk';
  if (EFFORT_CLIP.test(clip) && !/shot_?clock/i.test(clip)) return 'effort';
  return null;
}

/** Pure: what a body that took the last shot does when the booth calls a play (null: nothing). */
export function momentExpression(kind: string, strength: number): Expression | null {
  if (kind === 'dunk' || kind === 'buzzer' || ((kind === 'make' || kind === 'cheer') && strength >= 0.8)) return 'shout';
  if (kind === 'make' || kind === 'cheer') return 'smile';
  if (kind === 'block') return 'surprise';
  return null;
}

// ── the scene's bodies, for the booth's calls ─────────────────────────────────────────────────────────────────────────────────
interface Driver { lastEffortAt: number; play(e: Expression): void }
const drivers = new WeakMap<Scene, Set<Driver>>();

/** The booth called a play on this scene (crowdLife's moment listeners): the body that shot last answers it. */
export function faceMoment(scene: Scene, kind: string, strength: number, now = performance.now() / 1000): boolean {
  const set = drivers.get(scene); if (!set?.size) return false;
  const e = momentExpression(kind, strength); if (!e) return false;
  let best: Driver | null = null;
  for (const d of set) if (now - d.lastEffortAt <= SHOOTER_WINDOW_S && (!best || d.lastEffortAt > best.lastEffortAt)) best = d;
  if (!best) return false;
  best.play(e);
  return true;
}

// ── the backends ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Where the weights go: the CC0 rig's array, or the file's own morph targets by name. */
export interface FaceSink { has(name: string): boolean; set(name: string, w: number): void; flush?(): void }

/** The CC0 rig as a sink (its weights array by name). */
export function rigSink(rig: { names: readonly string[]; weights: Float32Array }): FaceSink {
  const at = new Map(rig.names.map((n, i) => [n, i] as const));
  return { has: (n) => at.has(n), set: (n, w) => { const i = at.get(n); if (i !== undefined) rig.weights[i] = w; } };
}

type Mgr = { numTargets: number; getTarget(i: number): { name: string; influence: number } };
/** A body's own glTF morph targets as a sink. The value the Creator set (jawOpen on the kit) is kept under what this adds. */
export function morphSink(meshes: readonly AbstractMesh[]): FaceSink | null {
  const byName = new Map<string, { t: { influence: number }; base: number; last: number }[]>();
  for (const m of meshes) {
    const mgr = (m as AbstractMesh & { morphTargetManager?: Mgr | null }).morphTargetManager;
    if (!mgr) continue;
    for (let i = 0; i < mgr.numTargets; i++) { const t = mgr.getTarget(i); (byName.get(t.name) ?? byName.set(t.name, []).get(t.name)!).push({ t, base: t.influence, last: t.influence }); }
  }
  if (!byName.has('eyeBlinkLeft')) return null;   // a file without the performance set: nothing to drive
  return {
    has: (n) => byName.has(n),
    set: (n, w) => {
      for (const r of byName.get(n) ?? []) {
        if (r.t.influence !== r.last) r.base = r.t.influence;   // someone else (the Closet) moved it: that is the new base
        r.last = r.t.influence = Math.max(0, Math.min(1, r.base + w));
      }
    },
  };
}

export interface FaceLifeHandle {
  readonly blinks: number; readonly playing: Expression | null; play(e: Expression): void;
  /** Blink now (probes: the evidence strip). */
  blinkNow(): void;
  /** The skeleton's id this face rides (probes find the hero's face by it). */
  readonly skeletonId: number;
  dispose(): void;
}

/**
 * Drive a face. `clip()` is the body's current clip name; `gaze()` its eyes' yaw and pitch (eyeLife), or null; `eyeLookDeg` how far
 * each eye-look shape turns its eye. Never throws into a frame.
 */
export function mountFaceLife(scene: Scene, sink: FaceSink, o: {
  clip: () => string | null | undefined; gaze: () => { yaw: number; pitch: number } | null; eyeLookDeg?: Readonly<Record<string, number>>; seed?: number;
  /** the body's skeleton id (probes) */
  skeletonId?: number;
}): FaceLifeHandle {
  const jaw = sink.has('jawDrop') ? 'jawDrop' : 'jawOpen';
  let seed = ((o.seed ?? 1) * 2654435761) >>> 0;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  let t = 0, blinkAt = nextBlinkS(rnd()) * 0.6, blinkT = -1, doubleNext = false, blinks = 0;
  // expression envelopes
  const level: Record<Expression, number> = { effort: 0, dunk: 0, shout: 0, smile: 0, surprise: 0 };
  const until: Record<Expression, number> = { effort: 0, dunk: 0, shout: 0, smile: 0, surprise: 0 };
  let lastClipExpr: string | null = null;
  const self: Driver = {
    lastEffortAt: -1e9,
    play(e) {
      const now = t;
      if (e === 'shout') { until.shout = now + SHOUT_HOLD_S; until.smile = now + SHOUT_HOLD_S + SMILE_HOLD_S; }
      else if (e === 'smile') until.smile = now + SMILE_HOLD_S;
      else if (e === 'surprise') until.surprise = now + SURPRISE_HOLD_S;
      else until[e] = now + 0.4;
      if (e === 'shout' || e === 'surprise') { until.effort = 0; until.dunk = 0; }
    },
  };
  const set = drivers.get(scene) ?? new Set<Driver>(); drivers.set(scene, set); set.add(self);
  const out: Record<string, number> = {};
  const touched = new Set<string>();
  const obs: Observer<Scene> = scene.onBeforeRenderObservable.add(() => {
    try {
      const dt = Math.min(0.25, scene.getEngine().getDeltaTime() / 1000); t += dt;
      for (const k of touched) out[k] = 0;
      // the clip's face: held while the clip plays
      const ce = clipExpression(o.clip());
      if (ce === 'effort' || ce === 'dunk') { until[ce] = t + 0.15; if (lastClipExpr !== ce) self.lastEffortAt = performance.now() / 1000; }
      if (ce === 'shout' && lastClipExpr !== 'shout') self.play('shout');
      lastClipExpr = ce;
      // envelopes
      for (const e of Object.keys(level) as Expression[]) {
        const want = t < until[e] ? 1 : 0;
        level[e] += (want - level[e]) * Math.min(1, dt / (want > level[e] ? EXPR_RISE_S : EXPR_FALL_S));
        if (level[e] < 1e-3) continue;
        for (const [n, w] of Object.entries(FACE_EXPRESSIONS[e])) { const name = n === 'jaw' ? jaw : n; out[name] = Math.min(1, (out[name] ?? 0) + w * level[e]); touched.add(name); }
      }
      // the blink (not while the face is screwed up in a shout: the squint is enough)
      if (blinkT < 0 && t >= blinkAt) { blinkT = 0; blinks++; }
      if (blinkT >= 0) {
        blinkT += dt;
        const l = blinkCurve(blinkT), r = blinkCurve(blinkT - BLINK_LAG_S);
        out.eyeBlinkLeft = Math.max(out.eyeBlinkLeft ?? 0, l); out.eyeBlinkRight = Math.max(out.eyeBlinkRight ?? 0, r);
        touched.add('eyeBlinkLeft'); touched.add('eyeBlinkRight');
        if (blinkT > BLINK_LEN_S + BLINK_LAG_S) {
          blinkT = -1;
          if (doubleNext) { doubleNext = false; blinkAt = t + 0.12; } else { doubleNext = rnd() < DOUBLE_BLINK; blinkAt = t + (doubleNext ? 0.12 : nextBlinkS(rnd())); }
        }
      }
      // the look
      const g = o.gaze();
      if (g) for (const [n, w] of Object.entries(lookWeights(g.yaw, g.pitch, o.eyeLookDeg ?? {}))) { out[n] = w; touched.add(n); }
      for (const k of touched) sink.set(k, out[k] ?? 0);
      sink.flush?.();
    } catch { /* a face never breaks a frame */ }
  });
  const handle: FaceLifeHandle = {
    skeletonId: o.skeletonId ?? -1,
    blinkNow() { if (blinkT < 0) blinkAt = t; },
    get blinks() { return blinks; },
    get playing() { let best: Expression | null = null; for (const e of Object.keys(level) as Expression[]) if (level[e] > 0.5 && (!best || level[e] > level[best])) best = e; return best; },
    play: (e) => self.play(e),
    dispose() {
      scene.onBeforeRenderObservable.remove(obs); set.delete(self); for (const k of touched) sink.set(k, 0);
      const list = (scene.metadata as { felFaceLife?: FaceLifeHandle[] } | null)?.felFaceLife; const i = list ? list.indexOf(handle) : -1; if (i >= 0) list!.splice(i, 1);
    },
  };
  // the probes read every body's face here (the evidence strips)
  (((scene.metadata ??= {}) as { felFaceLife?: FaceLifeHandle[] }).felFaceLife ??= []).push(handle);
  return handle;
}
