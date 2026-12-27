// cleanup — the athlete's tracked frames → a clean, uniform take the existing retarget can read (owner tool, 2026-12-26).
//
// WHY IT IS BUILT ROUND THE PICTURE. The 2026-12-26 trial measured the tracker's 2D picture points as good (near rest:
// 0.9% of the body's size at the torso, 1.9% at the ankles) and its 3D points as not: through a dunk a thigh's length
// changed by up to a quarter and the body's facing flipped 9 to 11 times in 1.9 s. So the picture is trusted for
// everything IN its plane, and the 3D points are asked one question only: which way does each bone lean, toward the
// camera or away. How FAR it leans comes from the bone's own length, which does not change:
//     depth² = length² − (its length in the picture)²
// and a bone can only change its lean when it is nearly flat in the picture, so a lean that flips anywhere else is the
// tracker's mistake and is voted out. That one rule is the facing-flip repair and the bone-length normalisation together.
//
// THE STEPS, in order (each exported and tested alone):
//   1. dropRepeats     a screen recording's doubled pictures go
//   2. repairSwaps     a left and right limb that trade places for a picture are traded back (temporal continuity)
//   3. fillGaps        a point the tracker was unsure of (confidence under GAP_CONFIDENCE) is bridged from its sure
//                      neighbours when the hole is short; a long hole keeps the tracker's guess and is counted
//   4. rejectOutliers  a Hampel filter: a point far off its neighbours' median is put on it
//   5. smooth          Savitzky–Golay, a local quadratic: it follows a parabola exactly, so a jump's top is not flattened
//   6. lockFeet        foot contact by height and speed (the foot planter's own rule and numbers, read here, not changed
//                      there), and a planted foot held on one point
//   7. lift            the picture's plane + bone lengths + the voted lean → 3D; the root's height and travel
//
// WHAT ONE VIEW CANNOT GIVE, said plainly: travel toward or away from the camera is not recovered (the root moves in the
// picture's plane only); a turn the body makes while a bone is not flat in the picture is a guess; hands and fingers are
// not read.
//
// Pure: numbers in, numbers out.
import type { Lm, PoseFrame, Wm } from '@/lib/pose/landmarks';
import { LANDMARK_COUNT } from '@/lib/pose/landmarks';
import { DEFAULT_CONTACT } from '@/lib/babylon/anim/FootPlanting';
import { median, percentile } from './types';

// ── the fit numbers (all new, all flagged) ─────────────────────────────────────────────────────────────────────────
/** (fit) A point under this confidence is a guess (the tracker's own half-way mark, as lib/motion-lesson uses it). */
export const GAP_CONFIDENCE = 0.5;
/** (fit) The longest hole that is bridged (s). Longer: the tracker's guess is kept and counted. */
export const MAX_FILL_S = 0.25;
/** (fit) Hampel: half-window in pictures, the MAD multiple, and the least a point must be off (share of body size). */
export const HAMPEL = { half: 3, mads: 3, minShare: 0.05, minDepthM: 0.1 } as const;
/** (fit) Savitzky–Golay, order 2: 7 pictures at 50 a second or more (±50 ms at 60), 5 below (±67 ms at 30). */
export const SMOOTH = { fastFps: 50, windowFast: 7, windowSlow: 5 } as const;
/** (fit) A swap is repaired when trading the sides back is this much nearer the last picture, by at least this share of body size. */
export const SWAP = { ratio: 0.6, minShare: 0.1 } as const;
/** (fit) A bone may change its lean only while its depth is under this share of its length (it is nearly flat in the picture);
 *  the same share is the depth's noise floor (see `depth` in cleanTake). */
export const LEAN_FLAT_SHARE = 0.45;
/** Foot contact: the planter's own speeds (FootPlanting DEFAULT_CONTACT); heights are over the resting ankle, so its 0.09 / 0.15 over the root become 0.03 / 0.08 here (fit). */
export const CONTACT = { downAt: 0.03, upAt: 0.08, plantSpeed: DEFAULT_CONTACT.plantSpeed ?? 0.6, liftSpeed: DEFAULT_CONTACT.liftSpeed ?? 1.5, minRunS: 0.05, rampFrames: 2, speedOverS: 0.1 } as const;
/** (fit) The floor is where the lower foot rests: this share of the way up its sorted heights in the picture. */
export const FLOOR_PERCENTILE = 0.75;
/** (fit) A bone's length in the picture is its 95th-percentile length: it is flat to the camera at some moment of a side-on move. */
export const BONE_PERCENTILE = 0.95;

const ARM = { L: [13, 15, 17, 19, 21], R: [14, 16, 18, 20, 22] } as const;
const LEG = { L: [25, 27, 29, 31], R: [26, 28, 30, 32] } as const;

/** A take as columns: one row a point, one entry a picture. x, y in pixels; z and wx, wy the 3D points (m); v confidence. */
export interface Columns { n: number; fps: number; width: number; height: number; x: number[][]; y: number[][]; z: number[][]; iz: number[][]; v: number[][]; seen: boolean[] }

export interface CleanReport {
  pictures: number; repeatsDropped: number; fps: number;
  swapsRepaired: number; pointsBridged: number; pointsLeftUnsure: number; longestHoleS: number; outliersRejected: number;
  leanFlipsRepaired: number; bonesOverLength: number; footRuns: number; flightS: number;
  /** The legs' length in the picture at the take's end over its start (1 = the same). A body that stays at one distance from
   *  the camera keeps its size; one that comes nearer grows and one that goes away shrinks. */
  sizeChange: number;
}
export interface Cleaned {
  fps: number; width: number; height: number;
  /** One frame a picture, every one present: the picture's points cleaned, the 3D points rebuilt (hips-centred, y down, z away). */
  frames: PoseFrame[];
  /** The root (the hips' centre): travel across the picture (m, + toward the picture's right, 0 at the first picture) and height over the floor (m). */
  root: { x: number[]; y: number[] };
  /** How far the LOWER ankle is over its resting height (m, never under 0): the flight, read from the fixed camera's floor line. */
  clearance: number[];
  contacts: { Left: boolean[]; Right: boolean[] };
  /** Metres a pixel at the athlete, the floor's line in the picture (px), the body's size (px), each bone (m). */
  mPerPx: number; floorPx: number; sizePx: number; bones: Record<string, number>;
  report: CleanReport;
}

// ── 1 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Leave out the pictures flagged as repeats. Returns the frames kept and the rate they run at. */
export function dropRepeats(frames: readonly PoseFrame[], repeat: readonly (boolean | undefined)[] = []): { frames: PoseFrame[]; fps: number; dropped: number } {
  const kept = frames.filter((_, k) => !repeat[k]);
  const steps: number[] = [];
  for (let k = 1; k < kept.length; k++) steps.push(kept[k].t - kept[k - 1].t);
  const step = median(steps);
  return { frames: kept, fps: step > 0 ? Math.round((1000 / step) * 100) / 100 : 0, dropped: frames.length - kept.length };
}

export function toColumns(frames: readonly PoseFrame[], width: number, height: number, fps: number): Columns {
  const n = frames.length, col = () => Array.from({ length: LANDMARK_COUNT }, () => new Array<number>(n).fill(NaN));
  const c: Columns = { n, fps, width, height, x: col(), y: col(), z: col(), iz: col(), v: col(), seen: frames.map((f) => f.present && f.image.length === LANDMARK_COUNT && !!f.world && f.world.length === LANDMARK_COUNT) };
  frames.forEach((f, k) => {
    if (!c.seen[k]) return;
    for (let i = 0; i < LANDMARK_COUNT; i++) { c.x[i][k] = f.image[i].x * width; c.y[i][k] = f.image[i].y * height; c.iz[i][k] = f.image[i].z; c.v[i][k] = f.image[i].v ?? 0; c.z[i][k] = f.world![i].z; }
  });
  return c;
}
const sizeAt = (c: Columns, k: number): number => {
  const d = (a: number, b: number) => Math.hypot(c.x[a][k] - c.x[b][k], c.y[a][k] - c.y[b][k]);
  return (d(11, 23) + d(23, 25) + d(25, 27) + d(12, 24) + d(24, 26) + d(26, 28)) / 2;
};
export const sizeOf = (c: Columns): number => median(c.seen.map((s, k) => (s ? sizeAt(c, k) : NaN)));

// ── 2 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Trade back a left and right arm or leg that swapped for a picture. Returns how many were traded. */
export function repairSwaps(c: Columns): number {
  const size = sizeOf(c); let fixed = 0, last = -1;
  for (let k = 0; k < c.n; k++) {
    if (!c.seen[k]) continue;
    if (last >= 0) for (const limb of [ARM, LEG]) {
      const d = (a: number, b: number) => Math.hypot(c.x[a][k] - c.x[b][last], c.y[a][k] - c.y[b][last]);
      const keep = d(limb.L[0], limb.L[0]) + d(limb.L[1], limb.L[1]) + d(limb.R[0], limb.R[0]) + d(limb.R[1], limb.R[1]);
      const swap = d(limb.L[0], limb.R[0]) + d(limb.L[1], limb.R[1]) + d(limb.R[0], limb.L[0]) + d(limb.R[1], limb.L[1]);
      if (swap < SWAP.ratio * keep && keep - swap > SWAP.minShare * size) {
        limb.L.forEach((a, j) => { const b = limb.R[j]; for (const col of [c.x, c.y, c.z, c.iz, c.v]) { const t = col[a][k]; col[a][k] = col[b][k]; col[b][k] = t; } });
        fixed++;
      }
    }
    last = k;
  }
  return fixed;
}

// ── 3 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Bridge one series over the pictures marked `hole`, a cubic through the sure neighbours and their slopes. */
function bridge(v: number[], hole: boolean[], maxRun: number): { filled: number; left: number; longest: number } {
  const n = v.length; let filled = 0, left = 0, longest = 0;
  for (let k = 0; k < n; k++) {
    if (!hole[k]) continue;
    let e = k; while (e + 1 < n && hole[e + 1]) e++;
    const a = k - 1, b = e + 1, run = e - k + 1; longest = Math.max(longest, run);
    // (ANY picture of the run without the body, not only its first: a run that began as an unsure point and went on into
    // pictures with no body kept its not-a-numbers, and the owner's own take ended on ten of them)
    let missing = false; for (let j = k; j <= e; j++) if (!Number.isFinite(v[j])) missing = true;
    if (a < 0 || b >= n) {
      if (missing) for (let j = k; j <= e; j++) if (!Number.isFinite(v[j])) { let q = j - 1; while (q >= 0 && !Number.isFinite(v[q])) q--; let w = j + 1; while (w < n && !Number.isFinite(v[w])) w++; v[j] = q >= 0 ? v[q] : w < n ? v[w] : 0; }
      left += run;
    }
    else if (run <= maxRun || missing) {
      const ma = a - 1 >= 0 && !hole[a - 1] ? v[a] - v[a - 1] : (v[b] - v[a]) / (b - a);
      const mb = b + 1 < n && !hole[b + 1] ? v[b + 1] - v[b] : (v[b] - v[a]) / (b - a);
      const h = b - a;
      for (let j = k; j <= e; j++) {
        const u = (j - a) / h, u2 = u * u, u3 = u2 * u;
        v[j] = (2 * u3 - 3 * u2 + 1) * v[a] + (u3 - 2 * u2 + u) * h * ma + (-2 * u3 + 3 * u2) * v[b] + (u3 - u2) * h * mb;
      }
      if (run <= maxRun) filled += run; else left += run;
    } else left += run;
    k = e;
  }
  return { filled, left, longest };
}
/** Bridge every point over the pictures it was unsure on (or the athlete was not found on). */
export function fillGaps(c: Columns): { bridged: number; leftUnsure: number; longestHoleS: number; unsure: boolean[][] } {
  const maxRun = Math.max(1, Math.round(MAX_FILL_S * c.fps));
  let bridged = 0, leftUnsure = 0, longest = 0;
  const unsure: boolean[][] = [];
  for (let i = 0; i < LANDMARK_COUNT; i++) {
    const hole = c.seen.map((s, k) => !s || !(c.v[i][k] >= GAP_CONFIDENCE));
    const r = bridge(c.x[i], hole, maxRun); bridge(c.y[i], hole, maxRun); bridge(c.z[i], hole, maxRun); bridge(c.iz[i], hole, maxRun);
    bridged += r.filled; leftUnsure += r.left;
    // a hole too long to bridge keeps its mark; a bridged point is sure again
    const still = hole.map(() => false);
    for (let k = 0; k < c.n; k++) { if (!hole[k]) continue; let e = k; while (e + 1 < c.n && hole[e + 1]) e++; const keep = e - k + 1 > maxRun || k === 0 || e === c.n - 1; for (let j = k; j <= e; j++) still[j] = keep; k = e; }
    unsure.push(still);
  }
  const bodyHole = c.seen.map((s) => !s); let run = 0;
  for (const h of bodyHole) { run = h ? run + 1 : 0; longest = Math.max(longest, run); }
  return { bridged, leftUnsure, longestHoleS: longest / c.fps, unsure };
}

// ── 4 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
function hampel(v: number[], floor: number): number {
  const n = v.length, src = [...v]; let hit = 0;
  for (let k = 0; k < n; k++) {
    const w = src.slice(Math.max(0, k - HAMPEL.half), Math.min(n, k + HAMPEL.half + 1));
    const m = median(w), mad = median(w.map((x) => Math.abs(x - m)));
    if (Math.abs(src[k] - m) > Math.max(HAMPEL.mads * 1.4826 * mad, floor)) { v[k] = m; hit++; }
  }
  return hit;
}
/** Put a point that is far off its neighbours' median on that median. Returns how many were moved. */
export function rejectOutliers(c: Columns): number {
  const floor = HAMPEL.minShare * sizeOf(c); let hit = 0;
  for (let i = 0; i < LANDMARK_COUNT; i++) {
    // x and y are judged together: a point is wild if either is
    const bx = [...c.x[i]], by = [...c.y[i]];
    const hx = hampel(bx, floor), hy = hampel(by, floor);
    if (hx || hy) for (let k = 0; k < c.n; k++) if (bx[k] !== c.x[i][k] || by[k] !== c.y[i][k]) { c.x[i][k] = bx[k]; c.y[i][k] = by[k]; hit++; }
    hampel(c.z[i], HAMPEL.minDepthM);
  }
  return hit;
}

// ── 5 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
const SG: Record<number, number[]> = { 5: [-3, 12, 17, 12, -3].map((x) => x / 35), 7: [-2, 3, 6, 7, 6, 3, -2].map((x) => x / 21) };
/** Savitzky–Golay (order 2) over `window` pictures; the ends, where the window does not fit, are left as they are. */
export function savitzkyGolay(v: readonly number[], window: number): number[] {
  const w = SG[window], h = (window - 1) / 2, out = [...v];
  if (!w) throw new Error(`no Savitzky–Golay window of ${window}`);
  for (let k = h; k < v.length - h; k++) { let s = 0; for (let j = -h; j <= h; j++) s += w[j + h] * v[k + j]; out[k] = s; }
  return out;
}
export const smoothWindow = (fps: number): number => (fps >= SMOOTH.fastFps ? SMOOTH.windowFast : SMOOTH.windowSlow);
/** (fit) The hips' and the shoulders' own line (left point to right point) is averaged over this long (s, a Gaussian's sigma). */
export const WIDTH_SIGMA_S = 0.12;
/**
 * From the side the two hips are nearly one point in the picture, and the line between them is mostly the tracker's noise: a
 * few millimetres of it tilts the pelvis, and a tilted pelvis puts one foot a centimetre or two higher than the other from
 * picture to picture. The CENTRE of each pair is kept as tracked; only the line across is averaged over WIDTH_SIGMA_S.
 */
export function steadyWidths(c: Columns): void {
  const reach = Math.ceil(3 * WIDTH_SIGMA_S * c.fps), w = Array.from({ length: 2 * reach + 1 }, (_, i) => Math.exp(-0.5 * ((i - reach) / (WIDTH_SIGMA_S * c.fps)) ** 2));
  const avg = (v: number[]) => v.map((_, k) => { let a = 0, t = 0; for (let j = -reach; j <= reach; j++) { const i = k + j; if (i < 0 || i >= v.length) continue; a += v[i] * w[j + reach]; t += w[j + reach]; } return a / t; });
  for (const [L, R] of [[23, 24], [11, 12]] as const) for (const col of [c.x, c.y]) {
    const half = avg(col[L].map((v, k) => (v - col[R][k]) / 2));
    for (let k = 0; k < c.n; k++) { const mid = (col[L][k] + col[R][k]) / 2; col[L][k] = mid + half[k]; col[R][k] = mid - half[k]; }
  }
}
export function smooth(c: Columns): void {
  const w = smoothWindow(c.fps);
  for (let i = 0; i < LANDMARK_COUNT; i++) { c.x[i] = savitzkyGolay(c.x[i], w); c.y[i] = savitzkyGolay(c.y[i], w); c.z[i] = savitzkyGolay(c.z[i], w); }
}

// ── 6 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Where the lower foot rests in the picture (px): the ankles' line and the soles' line. */
export function floorOf(c: Columns): { anklePx: number; solePx: number } {
  const ank: number[] = [], sole: number[] = [];
  for (let k = 0; k < c.n; k++) { ank.push(Math.max(c.y[27][k], c.y[28][k])); sole.push(Math.max(c.y[29][k], c.y[30][k], c.y[31][k], c.y[32][k])); }
  return { anklePx: percentile(ank, FLOOR_PERCENTILE), solePx: percentile(sole, FLOOR_PERCENTILE) };
}
/** Each foot's contact, picture by picture: down when the ankle is at its resting height and not swinging (the planter's rule). */
export function contactsOf(c: Columns, mPerPx: number, anklePx: number): { Left: boolean[]; Right: boolean[] } {
  const one = (a: number): boolean[] => {
    const out: boolean[] = []; let down = false;
    for (let k = 0; k < c.n; k++) {
      const h = (anklePx - c.y[a][k]) * mPerPx, r = Math.max(1, Math.round(CONTACT.speedOverS * c.fps / 2)), j0 = Math.max(0, k - r), j1 = Math.min(c.n - 1, k + r);
      // (the speed is read over speedOverS, not one picture: one picture's jitter at 60 a second reads as a metre a second)
      const speed = (Math.hypot(c.x[a][j1] - c.x[a][j0], c.y[a][j1] - c.y[a][j0]) * mPerPx * c.fps) / Math.max(1, j1 - j0);
      down = down ? !(h > CONTACT.upAt || speed > CONTACT.liftSpeed) : h <= CONTACT.downAt && speed <= CONTACT.plantSpeed;
      out.push(down);
    }
    // a contact shorter than minRunS is a flicker, not a step
    const min = Math.max(2, Math.round(CONTACT.minRunS * c.fps));
    for (let k = 0; k < c.n; k++) { if (!out[k]) continue; let e = k; while (e + 1 < c.n && out[e + 1]) e++; if (e - k + 1 < min) for (let j = k; j <= e; j++) out[j] = false; k = e; }
    return out;
  };
  return { Left: one(27), Right: one(28) };
}
/** Hold each planted foot on one point for the length of its contact (its median), eased in and out. Returns the runs held. */
export function lockFeet(c: Columns, contacts: { Left: boolean[]; Right: boolean[] }): number {
  let runs = 0;
  for (const [flags, leg] of [[contacts.Left, LEG.L], [contacts.Right, LEG.R]] as const) {
    const a = leg[1];
    for (let k = 0; k < c.n; k++) {
      if (!flags[k]) continue;
      let e = k; while (e + 1 < c.n && flags[e + 1]) e++;
      const px = median(c.x[a].slice(k, e + 1)), py = median(c.y[a].slice(k, e + 1));
      for (let j = k; j <= e; j++) {
        const edge = Math.min(j - k, e - j), w = Math.min(1, (edge + 1) / (CONTACT.rampFrames + 1));
        const dx = (px - c.x[a][j]) * w, dy = (py - c.y[a][j]) * w;
        for (const i of leg.slice(1)) { c.x[i][j] += dx; c.y[i][j] += dy; }
      }
      runs++; k = e;
    }
  }
  return runs;
}

// ── 7 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** A bone's lean (the sign of its depth) for every picture: the raw 3D points' vote, held between the moments the bone is flat. */
export function leanOf(depthMag: readonly number[], rawDz: readonly number[], length: number): { sign: number[]; repaired: number } {
  const n = depthMag.length, sign = new Array<number>(n).fill(1); let repaired = 0;
  const flat = depthMag.map((m) => m < LEAN_FLAT_SHARE * length);
  let k = 0, prev = 0;
  while (k < n) {
    if (flat[k]) { sign[k] = Math.sign(rawDz[k]) || prev || 1; k++; continue; }
    let e = k, vote = 0; while (e + 1 < n && !flat[e + 1]) e++;
    for (let j = k; j <= e; j++) vote += rawDz[j];
    const s = Math.sign(vote) || prev || 1;
    for (let j = k; j <= e; j++) { sign[j] = s; if ((Math.sign(rawDz[j]) || s) !== s) repaired++; }
    prev = s; k = e + 1;
  }
  return { sign, repaired };
}

/** The whole cleanup. `repeat`: the intake's repeat flags, one a frame. */
export function cleanTake(picked: readonly PoseFrame[], dims: { width: number; height: number }, repeat: readonly (boolean | undefined)[] = []): Cleaned {
  const first = picked.findIndex((f) => f.present), lastIdx = picked.length - 1 - [...picked].reverse().findIndex((f) => f.present);
  if (first < 0) throw new Error('The athlete was not found in any picture.');
  const uniq = dropRepeats(picked.slice(first, lastIdx + 1), repeat.slice(first, lastIdx + 1));
  if (uniq.frames.length < 8 || !(uniq.fps > 0)) throw new Error('Too few pictures of the athlete to clean.');
  // a repeat can be the only picture the athlete was found on: the frames kept start and end on a found one
  const c = toColumns(uniq.frames, dims.width, dims.height, uniq.fps);
  const swapsRepaired = repairSwaps(c);
  const gaps = fillGaps(c);
  const outliersRejected = rejectOutliers(c);
  smooth(c);
  steadyWidths(c);
  const size = sizeOf({ ...c, seen: c.seen.map(() => true) });

  // the body's bones in the picture, and the scale
  // (a bone's length series is median-filtered over 9 pictures first, or the percentile reads the noise's top and every bone comes out long)
  const steady = (v: number[]) => v.map((_, k) => median(v.slice(Math.max(0, k - 4), Math.min(v.length, k + 5))));
  const lenPx = (a: number, b: number) => percentile(steady(c.x[a].map((_, k) => Math.hypot(c.x[a][k] - c.x[b][k], c.y[a][k] - c.y[b][k]))), BONE_PERCENTILE);
  const both = (l: [number, number], r: [number, number]) => (lenPx(...l) + lenPx(...r)) / 2;
  const mid = (col: number[][], a: number, b: number, k: number) => (col[a][k] + col[b][k]) / 2;
  const torsoPx = percentile(steady(c.x[0].map((_, k) => Math.hypot(mid(c.x, 11, 12, k) - mid(c.x, 23, 24, k), mid(c.y, 11, 12, k) - mid(c.y, 23, 24, k)))), BONE_PERCENTILE);
  const px = { thigh: both([23, 25], [24, 26]), shin: both([25, 27], [26, 28]), upperArm: both([11, 13], [12, 14]), foreArm: both([13, 15], [14, 16]), torso: torsoPx };
  // metres: the tracker's own 3D leg, by its median over the take (one number, so its noise does not matter)
  const world = (a: number, b: number) => median(uniq.frames.map((f) => (f.present && f.world ? Math.hypot(f.world[a].x - f.world[b].x, f.world[a].y - f.world[b].y, f.world[a].z - f.world[b].z) : NaN)));
  const legM = (world(23, 25) + world(25, 27) + world(24, 26) + world(26, 28)) / 2;
  const mPerPx = legM / (px.thigh + px.shin);
  const bones = { thigh: px.thigh * mPerPx, shin: px.shin * mPerPx, upperArm: px.upperArm * mPerPx, foreArm: px.foreArm * mPerPx, torso: px.torso * mPerPx, hipHalf: world(23, 24) / 2, shoulderHalf: world(11, 12) / 2 };

  const floor = floorOf(c);
  const contacts = contactsOf(c, mPerPx, floor.anklePx);
  const footRuns = lockFeet(c, contacts);
  // the legs' length in the picture, at their longest in the take's first third and in its last
  const legPx = steady(c.x[0].map((_, k) => (Math.hypot(c.x[23][k] - c.x[25][k], c.y[23][k] - c.y[25][k]) + Math.hypot(c.x[25][k] - c.x[27][k], c.y[25][k] - c.y[27][k]) + Math.hypot(c.x[24][k] - c.x[26][k], c.y[24][k] - c.y[26][k]) + Math.hypot(c.x[26][k] - c.x[28][k], c.y[26][k] - c.y[28][k])) / 2));
  const third = Math.max(1, Math.floor(c.n / 3));
  const sizeChange = Math.round((percentile(legPx.slice(c.n - third), 0.9) / (percentile(legPx.slice(0, third), 0.9) || 1)) * 100) / 100;

  // the lift: P[i][k] = [x right, y up, z away] in metres from the hips' centre
  const n = c.n, P: [number, number, number][][] = Array.from({ length: LANDMARK_COUNT }, () => Array.from({ length: n }, () => [0, 0, 0] as [number, number, number]));
  const hx = c.x[0].map((_, k) => mid(c.x, 23, 24, k)), hy = c.y[0].map((_, k) => mid(c.y, 23, 24, k));
  const sx = c.x[0].map((_, k) => mid(c.x, 11, 12, k)), sy = c.y[0].map((_, k) => mid(c.y, 11, 12, k));
  let leanFlipsRepaired = 0, bonesOverLength = 0;
  /** The depth a child sits beyond its parent: |depth| from the bone's length, the sign voted. inPlane: the bone in the picture (m). */
  const depth = (inPlane: number[], rawDz: number[], length: number): number[] => {
    // LEAN_FLAT_SHARE is taken off (in quadrature): a bone measured 4% long in the picture would otherwise lean 28% of its
    // length, in whichever direction the vote fell. So a lean under about 27° reads as flat, and a larger one a little small. (At 0.3 the synthetic takes' feet sat 8 to 9 cm off in depth at the trial's noise; at 0.45, 3 to 4 cm.)
    const floor2 = (LEAN_FLAT_SHARE * length) ** 2;
    // (and the bone's length in the picture is steadied over 9 pictures first: its lean changes slowly, its noise does not)
    const mag = steady(inPlane).map((p) => { if (p > length * 1.02) bonesOverLength++; return Math.sqrt(Math.max(0, length * length - p * p - floor2)); });
    const { sign, repaired } = leanOf(mag, rawDz, length); leanFlipsRepaired += repaired;
    return mag.map((m, k) => m * sign[k]);
  };
  const plane = (ax: number[], ay: number[], bx: number[], by: number[]) => ax.map((_, k) => Math.hypot(ax[k] - bx[k], ay[k] - by[k]) * mPerPx);
  const rz = c.z;   // the 3D points' depth, bridged, de-spiked and smoothed: the vote
  const zHipMid = new Array<number>(n).fill(0);
  // the hip line and the shoulder line: each side half a width from the middle
  // (a width is known, not measured from the picture, so it keeps its whole depth: no floor taken off)
  const halfLine = (L: number, R: number, cx: number[], cy: number[], half: number): number[] => {
    const mag = plane(c.x[L], c.y[L], cx, cy).map((p) => Math.sqrt(Math.max(0, half * half - p * p)));
    const { sign, repaired } = leanOf(mag, rz[L].map((v, k) => (v - rz[R][k]) / 2), half); leanFlipsRepaired += repaired;
    return mag.map((m, k) => m * sign[k]);
  };
  const zHipL = halfLine(23, 24, hx, hy, bones.hipHalf);
  const zNeck = depth(plane(sx, sy, hx, hy), rz[11].map((_, k) => (rz[11][k] + rz[12][k]) / 2 - (rz[23][k] + rz[24][k]) / 2), bones.torso);
  const zShL = halfLine(11, 12, sx, sy, bones.shoulderHalf);
  const Z: number[][] = Array.from({ length: LANDMARK_COUNT }, () => new Array<number>(n).fill(0));
  for (let k = 0; k < n; k++) { Z[23][k] = zHipMid[k] + zHipL[k]; Z[24][k] = zHipMid[k] - zHipL[k]; Z[11][k] = zNeck[k] + zShL[k]; Z[12][k] = zNeck[k] - zShL[k]; }
  const chain = (parent: number, child: number, length: number) => {
    const d = depth(plane(c.x[child], c.y[child], c.x[parent], c.y[parent]), rz[child].map((v, k) => v - rz[parent][k]), length);
    for (let k = 0; k < n; k++) Z[child][k] = Z[parent][k] + d[k];
  };
  chain(23, 25, bones.thigh); chain(25, 27, bones.shin); chain(24, 26, bones.thigh); chain(26, 28, bones.shin);
  chain(11, 13, bones.upperArm); chain(13, 15, bones.foreArm); chain(12, 14, bones.upperArm); chain(14, 16, bones.foreArm);
  // the rest ride on their parent with the tracker's own (smoothed) offset, held small
  const ride = (i: number, parent: number, cap: number) => { for (let k = 0; k < n; k++) Z[i][k] = Z[parent][k] + Math.max(-cap, Math.min(cap, rz[i][k] - rz[parent][k])); };
  for (const i of [17, 19, 21]) ride(i, 15, 0.1);
  for (const i of [18, 20, 22]) ride(i, 16, 0.1);
  for (const i of [29, 31]) ride(i, 27, 0.15);
  for (const i of [30, 32]) ride(i, 28, 0.15);
  for (let i = 0; i <= 10; i++) for (let k = 0; k < n; k++) Z[i][k] = zNeck[k] + Math.max(-0.15, Math.min(0.15, rz[i][k] - (rz[11][k] + rz[12][k]) / 2));
  for (let i = 0; i < LANDMARK_COUNT; i++) for (let k = 0; k < n; k++) P[i][k] = [(c.x[i][k] - hx[k]) * mPerPx, (hy[k] - c.y[i][k]) * mPerPx, Z[i][k]];

  const frames: PoseFrame[] = [];
  for (let k = 0; k < n; k++) {
    const image: Lm[] = [], w: Wm[] = [];
    for (let i = 0; i < LANDMARK_COUNT; i++) {
      image.push({ x: c.x[i][k] / dims.width, y: c.y[i][k] / dims.height, z: Number.isFinite(c.iz[i][k]) ? c.iz[i][k] : 0, v: gaps.unsure[i][k] ? 0.3 : 0.9 });
      w.push({ x: P[i][k][0], y: -P[i][k][1], z: P[i][k][2] });
    }
    frames.push({ t: (k * 1000) / uniq.fps, present: true, image, world: w });
  }
  const rootY = hy.map((y) => (floor.solePx - y) * mPerPx), rootX = hx.map((x) => (x - hx[0]) * mPerPx);
  const clearance = c.y[27].map((_, k) => Math.max(0, (floor.anklePx - Math.max(c.y[27][k], c.y[28][k])) * mPerPx));
  const air = contacts.Left.map((l, k) => !l && !contacts.Right[k] && (floor.anklePx - Math.max(c.y[27][k], c.y[28][k])) * mPerPx > CONTACT.upAt).filter(Boolean).length;
  return {
    fps: uniq.fps, width: dims.width, height: dims.height, frames, root: { x: rootX, y: rootY }, clearance, contacts, mPerPx, floorPx: floor.solePx, sizePx: size, bones,
    report: {
      pictures: n, repeatsDropped: uniq.dropped, fps: uniq.fps, swapsRepaired, pointsBridged: gaps.bridged, pointsLeftUnsure: gaps.leftUnsure, longestHoleS: Math.round(gaps.longestHoleS * 100) / 100,
      outliersRejected, leanFlipsRepaired, bonesOverLength, footRuns, flightS: Math.round((air / uniq.fps) * 100) / 100, sizeChange,
    },
  };
}
