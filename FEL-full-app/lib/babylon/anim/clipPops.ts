// clipPops — the hard pops INSIDE a clip's own keys, eased where they are (lane/motion-bar, 2026-12-24).
//
// WHERE THE POPS COME FROM. Every authored clip put on the hero and read at 60 frames a second (scripts/probes/motion-bar/clip-sheet.mts
// "scan:"): 37 of the 158 hoops clips and 36 of the 942 workout loops carry a hard pop in their own keys, before any blend, foot lock
// or hand reach touches the body. The stepping defensive slide has six in a 0.4 s loop, so a defender who slides pops all the time.
// clipDesnap.ts fixes snaps over 1500°/s in a list of named clips; these are under that, or not on the list.
//
// THE EASE. A pop is the rig's own rule (POP_*). Only the frames round one are touched: the bone's path there is averaged over a few
// frames either side, a little wider if it still pops. It is the same before and after the pop, so nothing starts later (a slower blend
// would make the controls feel late), the clip keeps its length, and a clip without a pop is returned as it came, key for key.
import { Quaternion } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';

/** Pops in a clip's own keys: played as they are (0) / eased (1). Knob `anim.clipPopsOn`. Read when a clip is built. */
export const CLIP_POPS_ON = 0;
export const clipPopsOn = (): boolean => feel('anim.clipPopsOn', CLIP_POPS_ON) >= 0.5;
export type Track = [number, Quaternion][];
/** The rig's hard pop: this fast in one 60 fps frame, this many times the frames round it, and this many times three frames away. */
export const POP_DEG_S = 600, POP_OVER_MEDIAN = 3.5, POP_OVER_NEAR = 3, POP_WIN = 6, POP_NEAR = 3;
const FPS = 60;
/** The ease looks for this much of the rule: the game's frames fall anywhere between a clip's, and a step just under the rule here is over it there. */
export const EASE_MARGIN = 0.8;
/** The frames either side of a pop that may move, and how wide the average may get (frames). */
export const EASE_REACH = 6;
const WIDTHS = [1.2, 1.8, 2.5, 3.3] as const;

const angleDeg = (a: Quaternion, b: Quaternion): number => (2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(a, b)))) * 180) / Math.PI;
const median = (a: number[]): number => { const s = a.sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };

function sampleAt(track: Track, t: number, from: number): [Quaternion, number] {
  let i = from; while (i < track.length - 2 && track[i + 1][0] <= t) i++;
  const [ta, a] = track[i], [tb, b] = track[Math.min(track.length - 1, i + 1)], u = tb > ta ? Math.max(0, Math.min(1, (t - ta) / (tb - ta))) : 0;
  return [Quaternion.Slerp(a, b, u), i];
}
/** The frames (into `f`) whose step from the frame before is a pop. `loop`: the frames wrap. `k`: how much of the rule is enough. */
export function popFrames(f: readonly Quaternion[], loop: boolean, k0 = 1): number[] {
  const n = f.length - 1, v: number[] = []; for (let i = 0; i < n; i++) v.push(angleDeg(f[i], f[i + 1]) * FPS);
  const at = (i: number) => (loop ? v[((i % n) + n) % n] : v[i]); const out: number[] = [];
  for (let i = 0; i < n; i++) {
    if (v[i] < POP_DEG_S * k0 || (!loop && (i < POP_NEAR || i >= n - POP_NEAR))) continue;
    const near: number[] = []; for (let k = -POP_WIN; k <= POP_WIN; k++) { const x = k ? at(i + k) : undefined; if (x !== undefined) near.push(x); }
    if (v[i] >= POP_OVER_MEDIAN * k0 * Math.max(1, median(near)) && v[i] >= POP_OVER_NEAR * k0 * Math.max(1, at(i - POP_NEAR), at(i + POP_NEAR))) out.push(i + 1);
  }
  return out;
}
/** One bone's track with its pops eased; the same array when it has none. */
export function easeTrackPops(track: Track, durationSec: number): Track {
  let fast = false; for (let i = 0; i + 1 < track.length && !fast; i++) { const dt = track[i + 1][0] - track[i][0]; fast = dt > 1e-6 && angleDeg(track[i][1], track[i + 1][1]) / dt >= POP_DEG_S * EASE_MARGIN; }
  const n = Math.round(durationSec * FPS); if (!fast || n < 2 * POP_NEAR + 1) return track;
  const loop = angleDeg(track[0][1], track[track.length - 1][1]) < 1.5, time = (k: number) => (k / n) * durationSec;
  const src: Quaternion[] = []; let c = 0; for (let k = 0; k <= n; k++) { const [q, i] = sampleAt(track, time(k), c); c = i; src.push(q); }
  let pops = popFrames(src, loop, EASE_MARGIN); if (!pops.length) return track;
  const wrap = (k: number) => (loop ? ((k % n) + n) % n : Math.max(0, Math.min(n, k))), cur = src.map((q) => q.clone()), moved = new Set<number>();
  for (let pass = 0; pass < WIDTHS.length * 2 && pops.length; pass++) {
    const w = WIDTHS[Math.min(WIDTHS.length - 1, pass)], from = cur.map((q) => q.clone()), weight = new Map<number, number>();
    for (const p of pops) for (let d = -EASE_REACH; d <= EASE_REACH; d++) { const k = p + d - (d <= 0 ? 0 : 1); if (!loop && (k <= 0 || k >= n)) continue; const u = 1 - Math.abs(d) / (EASE_REACH + 1), i = wrap(k); weight.set(i, Math.max(weight.get(i) ?? 0, Math.min(1, u * 1.6))); }
    for (const [i, u] of weight) {
      let x = 0, y = 0, z = 0, s = 0; const R = Math.ceil(w * 2.5);
      for (let d = -R; d <= R; d++) { const q = from[wrap(i + d)], g = Math.exp(-0.5 * (d / w) ** 2) * (Quaternion.Dot(q, from[i]) < 0 ? -1 : 1); x += q.x * g; y += q.y * g; z += q.z * g; s += q.w * g; }
      cur[i] = Quaternion.Slerp(from[i], new Quaternion(x, y, z, s).normalize(), u); moved.add(i);
    }
    if (loop) cur[n] = cur[0].clone();
    pops = popFrames(cur, loop, EASE_MARGIN);
  }
  // The keys away from a pop stay the clip's own; the eased stretch is written frame by frame.
  const near = (t: number) => { const k = Math.round((t / durationSec) * n); for (let d = -1; d <= 1; d++) if (moved.has(wrap(k + d))) return true; return false; };
  const out: Track = track.filter(([t]) => !near(t)); for (let k = 0; k <= n; k++) { const i = wrap(k); if ([i - 1, i, i + 1].some((j) => moved.has(wrap(j)))) out.push([time(k), cur[k]]); }
  out.sort((a, b) => a[0] - b[0]);
  if (out[0][0] > 1e-6) out.unshift(track[0]); if (out[out.length - 1][0] < durationSec - 1e-6) out.push(track[track.length - 1]);
  return out;
}
