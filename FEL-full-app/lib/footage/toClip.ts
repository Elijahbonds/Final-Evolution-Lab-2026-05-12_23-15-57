// toClip — a cleaned take → pose keys, THROUGH THE EXISTING PATH, unchanged: lib/motion-lesson/adapter.ts
// (framesToRecording → recordingToKeys) → lib/babylon/anim/mocapRetarget.ts → the keys lib/babylon/anim/poseClip.ts plays
// on any body. This file only chooses the window (a one-shot's active stretch, or a loop's whole cycles), asks for a
// mirror, and carries the root's travel and height beside the keys.
//
// FIVE THINGS ARE DONE HERE, BESIDE THE EXISTING CODE, which is not changed (flagged):
//   · THE FLIGHT. The adapter reads a jump's height from the picture with a 5 cm noise floor taken off (it serves a phone
//     held anywhere). With a fixed camera and the floor in view the lower ankle's height over the floor line is known, so
//     the keys are asked for without the adapter's flight (its own `noRise`) and cleanup's clearance is added. Measured on
//     the exact synthetic jump: the adapter's flight read the top 4.7 cm low; this reads it within 1 cm.
//   · THE LOOP'S SEAM. mocapRetarget's closeLoop blends the last FIFTH of the keys toward the first: right for a short
//     idle, but on three squats it flattened most of the last one (the fidelity check read 18% of body size at the worst
//     twentieth). loopWindow already ends the loop on the pose it starts on, so only the last LOOP.blendS is blended.
//
//   · THE ELBOWS' SIDE. Which way a nearly straight arm's elbow points is not in the picture, and the retarget keys it all
//     the same, so at the trial's noise the elbow of an arm hanging at the side jumped from picture to picture (the
//     clip-quality reading called it a pop on the female body). steadyPoles averages each elbow's direction over POLE.sigmaS,
//     trusting each key by how bent the arm is there. The keys' targets are not touched.
//   · THE STANDING KNEE. A leg one centimetre short of straight has its knee six centimetres forward (the square root at
//     full reach), and a person stands at exactly that point, so a centimetre of noise in the hips made the knees of a
//     standing body flick (the clip-quality reading called it a pop on both bodies). straightenLegs calls a leg within
//     STRAIGHT.within of its full reach straight, by lifting the hips that much: the feet stay where they were on the floor.
//     Cost: a crouch reads up to STRAIGHT.within shallower.
//   · THE CENTIMETRE. The retarget rounds every target to a centimetre, and near a straight arm or leg a centimetre is a
//     visible flick of the elbow or knee. steadyTargets runs the same order-2 filter cleanup uses over the keys' wrists
//     and ankles (TARGET_WINDOW keys), and keeps millimetres.
//
// What the existing retarget keeps: wrists and ankles as targets, the elbows' side, the trunk's lean and turn, the crouch,
// and the flight (in hipsY). What it does not carry, so a captured clip does not have it: the wrist's own bend and roll
// (a hand's direction), fingers, and travel — travel is the mode's, and rides here as a separate root track.
import type { PoseKey } from '@/lib/babylon/anim/poseClip';
import { framesToRecording, recordingToKeys } from '@/lib/motion-lesson/adapter';
import { savitzkyGolay, type Cleaned } from './cleanup';

/** (fit) Keys a second. The existing retarget's default is 20; a jump's take-off wants more. */
export const KEY_FPS = 30;
/** (fit) The retarget's own Gaussian (0.035 s by default) is turned down: cleanup has already smoothed, and it flattens a jump. */
export const RETARGET_SMOOTH_S = 0.012;
/** (fit) A one-shot's window: a joint moving faster than this (m/s) is the move; this much stillness is kept either side (s). */
export const ACTIVE = { speed: 0.35, padS: 0.2 } as const;
/** (fit) Elbow directions are averaged over this long (s, a Gaussian's sigma); a key counts by its arm's bend (sine) plus `floor`. */
export const POLE = { sigmaS: 0.12, floor: 0.02 } as const;
/** (fit) A leg within `within` (m, reference body) of its full reach is straight. `leg` is poseClip REF_LEG_LEN and `hipX` / `hipDown`
 *  where the reference body's hip joint sits from its pelvis (rig-measured on the kit: 0.105 across, 0.048 down); the test holds `leg`. */
export const STRAIGHT = { within: 0.015, leg: 0.82, hipX: 0.105, hipDown: 0.048, hipsY: 0.96 } as const;
/** (fit) Keys in the order-2 filter over the keys' wrist and ankle targets (5 keys at 30 a second = 0.17 s). */
export const TARGET_WINDOW = 5;
/** (fit) The take's first and last stretch that a clip does not use unless `from` / `to` ask (s). */
export const EDGE_S = 0.1;
/** (fit) A loop is at least this long (s), and its two ends may differ by this share of body size. */
export const LOOP = { minS: 0.6, slack: 0.01, blendS: 0.15 } as const;

export type ClipKind = 'one-shot' | 'loop';
export interface ClipOptions { kind: ClipKind; from?: number; to?: number; mirror?: boolean; keyFps?: number }
export interface RootKey { t: number; x: number; y: number }
export interface DraftClip {
  kind: ClipKind; duration: number; keys: PoseKey[];
  /** The root beside the keys, in the reference body's metres: x = travel in the picture's plane (the mode moves the body
   *  by it; depth travel is not recovered), y = the hips' height over the floor. */
  root: RootKey[];
  /** The stretch of the take the clip was cut from (s). */
  window: [number, number];
  mirrored: boolean;
  retarget: { scale: number; baseYawDeg: number; frontSign: number };
  /** [from, to] seconds of the clip built on points the tracker was unsure of. */
  weak: [number, number][];
}

const MOVERS = [15, 16, 27, 28, 23, 24, 11, 12];
/** How fast the fastest of the body's main points moves at each picture (m/s). */
export function activity(c: Cleaned): number[] {
  const n = c.frames.length, out = new Array<number>(n).fill(0);
  for (let k = 1; k < n; k++) for (const i of MOVERS) {
    const a = c.frames[k - 1].image[i], b = c.frames[k].image[i];
    out[k] = Math.max(out[k], Math.hypot((b.x - a.x) * c.width, (b.y - a.y) * c.height) * c.mPerPx * c.fps);
  }
  out[0] = out[1] ?? 0;
  // (a median of 5: one picture's spike is not the move starting)
  return out.map((_, k) => { const w = out.slice(Math.max(0, k - 2), Math.min(n, k + 3)).sort((x, y) => x - y); return w[w.length >> 1]; });
}
/** A one-shot's window (s): from just before the body starts to move to just after it stops. */
export function trimOneShot(c: Cleaned): [number, number] {
  const a = activity(c), n = a.length, pad = Math.round(ACTIVE.padS * c.fps);
  const first = a.findIndex((v) => v > ACTIVE.speed), last = n - 1 - [...a].reverse().findIndex((v) => v > ACTIVE.speed);
  if (first < 0) return [0, (n - 1) / c.fps];
  return [Math.max(0, first - pad) / c.fps, Math.min(n - 1, last + pad) / c.fps];
}
/** How unlike two pictures' poses are: the mean distance of the main points about the hips, as a share of body size. */
function unlike(c: Cleaned, a: number, b: number): number {
  const A = c.frames[a].image, B = c.frames[b].image; let s = 0;
  const hx = (I: typeof A) => (I[23].x + I[24].x) / 2, hy = (I: typeof A) => (I[23].y + I[24].y) / 2;
  for (const i of MOVERS) s += Math.hypot(((A[i].x - hx(A)) - (B[i].x - hx(B))) * c.width, ((A[i].y - hy(A)) - (B[i].y - hy(B))) * c.height);
  return s / MOVERS.length / c.sizePx + Math.abs(c.root.y[a] - c.root.y[b]) / (c.sizePx * c.mPerPx);
}
/** A loop's window (s): the longest stretch whose two ends are the same pose moving the same way. null when the take never repeats. */
export function loopWindow(c: Cleaned): [number, number] | null {
  const n = c.frames.length, min = Math.round(LOOP.minS * c.fps), lag = Math.max(1, Math.round(0.05 * c.fps));
  let best: { a: number; b: number; d: number } | null = null;
  const cost = (a: number, b: number) => unlike(c, a, b) + unlike(c, a + lag, b + lag);
  const all: { a: number; b: number; d: number }[] = [];
  const edge = Math.round(EDGE_S * c.fps);
  for (let a = edge; a < Math.min(n - min - lag, Math.round(n / 3) + 1); a++) for (let b = a + min; b < n - lag - edge; b++) all.push({ a, b, d: cost(a, b) });
  if (!all.length) return null;
  const least = Math.min(...all.map((x) => x.d));
  if (least > 0.08) return null;
  for (const x of all) if (x.d <= least + LOOP.slack && (!best || x.b - x.a > best.b - best.a)) best = x;
  return best ? [best.a / c.fps, best.b / c.fps] : null;
}

/** The clip. A one-shot is trimmed to its active stretch and a loop to its whole cycles unless `from` / `to` say otherwise. */
export function toClip(c: Cleaned, o: ClipOptions): DraftClip {
  const rec = framesToRecording(c.frames);
  if (!rec) throw new Error('Too little of the body to make a clip from.');
  const auto = o.kind === 'loop' ? loopWindow(c) : trimOneShot(c);
  if (o.kind === 'loop' && !auto && (o.from == null || o.to == null)) throw new Error('This take does not repeat, so it cannot be a loop. Film two or more repetitions, or export it as a one-shot.');
  // (the take's own first and last EDGE_S are not used unless asked for: nothing either side to steady them on, and on the
  // rig the squat's last frames read as a pop)
  const from = Math.max(0, o.from ?? Math.max(EDGE_S, auto![0])), to = Math.min(rec.seconds, o.to ?? Math.min(rec.seconds - EDGE_S, auto![1]));
  if (!(to - from > 0.2)) throw new Error('The stretch to export is shorter than 0.2 seconds.');
  // noRise + no loop: the two things taken over here, beside the existing code (header)
  const at = (v: number[], sec: number) => { const x = Math.max(0, Math.min(v.length - 1, sec * c.fps)), i = Math.floor(x), j = Math.min(v.length - 1, i + 1); return v[i] + (v[j] - v[i]) * (x - i); };
  const rep = recordingToKeys(rec, { from, to, keyFps: o.keyFps ?? KEY_FPS, mirror: o.mirror, smoothSec: RETARGET_SMOOTH_S, noRise: true });
  rep.keys = rep.keys.map((k) => { const up = at(c.clearance, from + k.t) * rep.scale; return up > 0 ? { ...k, hipsY: Math.round(((k.hipsY ?? 0) + up) * 1000) / 1000 } : k; });
  const bend = (sh: number, el: number, wr: number) => rep.keys.map((k) => {
    const w = c.frames[Math.max(0, Math.min(c.frames.length - 1, Math.round((from + k.t) * c.fps)))].world!;
    const a = [w[el].x - w[sh].x, w[el].y - w[sh].y, w[el].z - w[sh].z], b = [w[wr].x - w[el].x, w[wr].y - w[el].y, w[wr].z - w[el].z];
    const cr = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    return Math.hypot(cr[0], cr[1], cr[2]) / ((Math.hypot(a[0], a[1], a[2]) * Math.hypot(b[0], b[1], b[2])) || 1);
  });
  const bl = bend(11, 13, 15), br = bend(12, 14, 16);
  rep.keys = steadyPoles(rep.keys, o.mirror ? { Left: br, Right: bl } : { Left: bl, Right: br });
  rep.keys = straightenLegs(steadyTargets(rep.keys));
  if (o.kind === 'loop') rep.keys = closeSeam(rep.keys, LOOP.blendS);
  const x0 = at(c.root.x, from);
  const root = rep.keys.map((k) => ({ t: k.t, x: Math.round((at(c.root.x, from + k.t) - x0) * rep.scale * (o.mirror ? -1 : 1) * 1000) / 1000, y: Math.round(at(c.root.y, from + k.t) * rep.scale * 1000) / 1000 }));
  const weak = rec.weak.map(([a, b]) => [Math.max(0, a - from), Math.min(to - from, b - from)] as [number, number]).filter(([a, b]) => b > a);
  return { kind: o.kind, duration: rep.duration, keys: rep.keys, root, window: [Math.round(from * 1000) / 1000, Math.round(to * 1000) / 1000], mirrored: !!o.mirror, retarget: { scale: rep.scale, baseYawDeg: rep.baseYawDeg, frontSign: rep.frontSign }, weak };
}

/** Blend the last `blendS` seconds of a loop's keys toward its first key, so the seam is continuous (the last key IS the first). */
export function closeSeam(keys: PoseKey[], blendS: number): PoseKey[] {
  const n = keys.length; if (n < 3) return keys;
  const first = keys[0], end = keys[n - 1].t;
  type V = readonly number[] | undefined;
  const mix = (a: V, b: V, u: number) => (a && b ? (a.map((v, i) => Math.round((v + (b[i] - v) * u) * 1000) / 1000) as [number, number, number]) : (a as [number, number, number] | undefined));
  const pair = (a: { Left?: V; Right?: V } | undefined, b: { Left?: V; Right?: V } | undefined, u: number) => (a ? { Left: mix(a.Left, b?.Left, u), Right: mix(a.Right, b?.Right, u) } : a);
  return keys.map((k, i) => {
    const left = end - k.t; if (left > blendS) return k;
    const u = i === n - 1 ? 1 : 1 - left / blendS, e = u * u * (3 - 2 * u);
    return {
      ...k,
      bones: k.bones ? Object.fromEntries(Object.entries(k.bones).map(([b, v]) => [b, mix(v, first.bones?.[b] ?? v, e)!])) : k.bones,
      hands: pair(k.hands, first.hands, e), feet: pair(k.feet, first.feet, e), poles: pair(k.poles, first.poles, e),
      hipsY: k.hipsY != null && first.hipsY != null ? Math.round((k.hipsY + (first.hipsY - k.hipsY) * e) * 1000) / 1000 : k.hipsY,
    } as PoseKey;
  });
}

/** Each elbow's direction averaged over time, each key trusted by how bent its arm is (`bend`: the elbow angle's sine, per key). */
export function steadyPoles(keys: PoseKey[], bend: { Left: number[]; Right: number[] }): PoseKey[] {
  const n = keys.length; if (n < 2) return keys;
  const dt = (keys[n - 1].t - keys[0].t) / (n - 1) || 1 / KEY_FPS, reach = Math.ceil((3 * POLE.sigmaS) / dt);
  const side = (s: 'Left' | 'Right') => keys.map((_, i) => {
    let x = 0, y = 0, z = 0;
    for (let j = Math.max(0, i - reach); j <= Math.min(n - 1, i + reach); j++) {
      const p = keys[j].poles?.[s]; if (!p) continue;
      const w = Math.exp(-0.5 * (((j - i) * dt) / POLE.sigmaS) ** 2) * ((bend[s][j] ?? 0) ** 2 + POLE.floor);
      x += p[0] * w; y += p[1] * w; z += p[2] * w;
    }
    const l = Math.hypot(x, y, z);
    return l > 1e-6 ? ([Math.round((x / l) * 100) / 100, Math.round((y / l) * 100) / 100, Math.round((z / l) * 100) / 100] as [number, number, number]) : keys[i].poles?.[s];
  });
  const L = side('Left'), R = side('Right');
  return keys.map((k, i) => (k.poles ? { ...k, poles: { ...k.poles, ...(L[i] ? { Left: L[i] } : {}), ...(R[i] ? { Right: R[i] } : {}) } } : k));
}

/** A leg within STRAIGHT.within of full reach is made straight by lifting the hips; the feet keep their place over the floor. */
export function straightenLegs(keys: PoseKey[]): PoseKey[] {
  return keys.map((k) => {
    const lifts: number[] = [];
    for (const side of ['Left', 'Right'] as const) {
      const f = k.feet?.[side]; if (!f) return k;
      const v = [f[0] - (side === 'Left' ? -STRAIGHT.hipX : STRAIGHT.hipX), f[1] - (STRAIGHT.hipsY - STRAIGHT.hipDown), f[2]];
      const r = Math.hypot(v[0], v[1], v[2]), short = STRAIGHT.leg - r;
      if (short <= 0) { lifts.push(0); continue; }
      lifts.push(Math.min(short, STRAIGHT.within) / Math.max(0.5, -v[1] / r));
    }
    const h = Math.round(Math.min(...lifts) * 1000) / 1000;
    if (!(h > 0)) return k;
    const drop = (f: readonly number[]) => [f[0], Math.round((f[1] - h) * 1000) / 1000, f[2]] as [number, number, number];
    return { ...k, feet: { Left: drop(k.feet!.Left!), Right: drop(k.feet!.Right!) }, hipsY: Math.round(((k.hipsY ?? 0) + h) * 1000) / 1000 };
  });
}

/** The keys' wrist and ankle targets through cleanup's order-2 filter, kept to the millimetre. */
export function steadyTargets(keys: PoseKey[]): PoseKey[] {
  if (keys.length < TARGET_WINDOW) return keys;
  const col = (get: (k: PoseKey) => readonly number[] | undefined) => {
    if (!keys.every((k) => get(k))) return null;
    const axes = [0, 1, 2].map((a) => savitzkyGolay(keys.map((k) => get(k)![a]), TARGET_WINDOW));
    return keys.map((_, i) => axes.map((v) => Math.round(v[i] * 1000) / 1000) as [number, number, number]);
  };
  const hl = col((k) => k.hands?.Left), hr = col((k) => k.hands?.Right), fl = col((k) => k.feet?.Left), fr = col((k) => k.feet?.Right);
  return keys.map((k, i) => ({ ...k, hands: { Left: hl ? hl[i] : k.hands?.Left, Right: hr ? hr[i] : k.hands?.Right }, feet: { Left: fl ? fl[i] : k.feet?.Left, Right: fr ? fr[i] : k.feet?.Right } }));
}
