// pick — WHICH BODY IS THE ATHLETE (the 2026-12-26 trial's failure: with one body asked for, the tracker followed a
// seated person on 119 of 660 pictures, and a crop that followed the athlete made it worse).
//
// The intake asks the tracker for several bodies a picture. Here each body is strung into a TRACK by continuity (the
// nearest body to where a track was heading, within the reach a running athlete has), and the athlete is the largest
// track that MOVES: a seated or standing bystander is still, so its hips cover no ground. When two tracks could both be
// the athlete the take is not guessed at: the caller gets both and the owner clicks one on the first picture (`seed`).
//
// Nothing about the other bodies leaves this function but a count.
import type { PoseFrame } from '@/lib/pose/landmarks';
import { bodySizePx, hipCentrePx, median, type IntakeTake, type TrackedBody } from './types';

/** (fit) The fastest a body crosses the picture, in its own sizes a second. A sprint is about 6 (8 m/s on a 1.35 m body). */
export const MAX_SPEED_SIZES_PER_S = 9;
/** (fit) A track is carried over a hole of up to this long (s). */
export const MAX_HOLE_S = 0.5;
/** (fit) A body MOVES when its hips cover this share of its own size (a squat drops them about 0.3; a seated person 0.02). */
export const MOVES_SHARE = 0.2;
/** (fit) A second track this strong against the best (size × pictures) and alive at the same time is a second candidate. */
export const RIVAL_SHARE = 0.5;

interface Track { at: number[]; bodies: TrackedBody[]; x: number[]; y: number[]; size: number[] }
export interface Candidate { firstFrame: number; frames: number; sizePx: number; moves: number; at: [number, number] }
export interface Picked {
  /** The athlete alone, one PoseFrame a picture (present: false where they were not found). */
  frames: PoseFrame[];
  tracked: number;
  /** The tracks that could be the athlete, the chosen one first. More than one = the owner should click. */
  candidates: Candidate[];
  /** How many pictures had other people in them (a count, nothing else). */
  picturesWithOthers: number;
  /** Why nobody was picked (null when someone was). */
  why: string | null;
}

function tracksOf(take: IntakeTake): Track[] {
  const W = take.width, H = take.height, tracks: Track[] = [];
  take.frames.forEach((f, k) => {
    const free = new Set(f.bodies.map((_, i) => i));
    const cand: { d: number; tr: Track; i: number }[] = [];
    for (const tr of tracks) {
      const last = tr.at.length - 1, gap = (f.t - take.frames[tr.at[last]].t) / 1000;
      if (gap <= 0 || gap > MAX_HOLE_S) continue;
      f.bodies.forEach((b, i) => {
        const [x, y] = hipCentrePx(b.image, W, H), size = bodySizePx(b.image, W, H);
        const d = Math.hypot(x - tr.x[last], y - tr.y[last]), reach = MAX_SPEED_SIZES_PER_S * gap * tr.size[last] + 0.15 * tr.size[last];
        if (d <= reach && size > 0.5 * tr.size[last] && size < 2 * tr.size[last]) cand.push({ d, tr, i });
      });
    }
    const taken = new Set<Track>();
    for (const c of cand.sort((a, b) => a.d - b.d)) {
      if (taken.has(c.tr) || !free.has(c.i)) continue;
      taken.add(c.tr); free.delete(c.i);
      const b = f.bodies[c.i], [x, y] = hipCentrePx(b.image, W, H);
      c.tr.at.push(k); c.tr.bodies.push(b); c.tr.x.push(x); c.tr.y.push(y); c.tr.size.push(bodySizePx(b.image, W, H));
    }
    for (const i of free) {
      const b = f.bodies[i], [x, y] = hipCentrePx(b.image, W, H), size = bodySizePx(b.image, W, H);
      if (Number.isFinite(size) && size > 0) tracks.push({ at: [k], bodies: [b], x: [x], y: [y], size: [size] });
    }
  });
  return tracks;
}
const movesOf = (tr: Track): number => {
  // the ground the hips cover, with single-picture jumps left out (the 5th to 95th percentile of each axis)
  const span = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor((s.length - 1) * 0.95)] - s[Math.floor((s.length - 1) * 0.05)]; };
  return Math.hypot(span(tr.x), span(tr.y)) / median(tr.size);
};

/**
 * The athlete's own frames. `seed`: a point on the FIRST picture a body is in (0..1 of the picture), from the owner's
 * click: the track whose hips are nearest it is the athlete, whatever moves.
 */
export function pickAthlete(take: IntakeTake, seed?: { x: number; y: number }): Picked {
  const W = take.width, H = take.height;
  const tracks = tracksOf(take).filter((t) => t.at.length >= 3);
  const empty = (why: string): Picked => ({ frames: take.frames.map((f) => ({ t: f.t, present: false, image: [] })), tracked: 0, candidates: [], picturesWithOthers: 0, why });
  if (!tracks.length) return empty('No body was found in the video.');
  const info = tracks.map((tr) => ({ tr, moves: movesOf(tr), size: median(tr.size), weight: median(tr.size) * tr.at.length }));
  let ranked = info.filter((i) => i.moves >= MOVES_SHARE).sort((a, b) => b.weight - a.weight);
  if (seed) {
    const near = (i: typeof info[number]) => Math.hypot(i.tr.x[0] - seed.x * W, i.tr.y[0] - seed.y * H) / i.size;
    const first = Math.min(...info.map((i) => i.tr.at[0]));
    const chosen = [...info].filter((i) => i.tr.at[0] <= first + 2).sort((a, b) => near(a) - near(b))[0];
    ranked = [chosen];
  } else if (!ranked.length) return { ...empty('Nobody in the video moves. Film the move, or click the athlete on the first picture.'), candidates: info.sort((a, b) => b.weight - a.weight).slice(0, 4).map(toCandidate(W, H)) };
  const best = ranked[0];
  // the athlete's later tracks (they left the picture and came back, or a hole was too long): the same size, never at the same time
  const mine = [best.tr];
  if (!seed) for (const o of ranked.slice(1)) {
    const overlaps = mine.some((m) => o.tr.at[0] <= m.at[m.at.length - 1] && m.at[0] <= o.tr.at[o.tr.at.length - 1]);
    if (!overlaps && o.size > 0.6 * best.size && o.size < 1.6 * best.size) mine.push(o.tr);
  }
  const rivals = seed ? [] : ranked.slice(1).filter((o) => !mine.includes(o.tr) && o.weight >= RIVAL_SHARE * best.weight);
  const byFrame = new Map<number, TrackedBody>();
  for (const m of mine) m.at.forEach((k, j) => byFrame.set(k, m.bodies[j]));
  const frames: PoseFrame[] = take.frames.map((f, k) => { const b = byFrame.get(k); return b ? { t: f.t, present: true, image: b.image, world: b.world } : { t: f.t, present: false, image: [] }; });
  return {
    frames, tracked: byFrame.size, candidates: [best, ...rivals].map(toCandidate(W, H)),
    picturesWithOthers: take.frames.filter((f, k) => f.bodies.length > (byFrame.has(k) ? 1 : 0)).length, why: null,
  };
}
const toCandidate = (W: number, H: number) => (i: { tr: Track; moves: number; size: number }): Candidate =>
  ({ firstFrame: i.tr.at[0], frames: i.tr.at.length, sizePx: Math.round(i.size), moves: Math.round(i.moves * 100) / 100, at: [Math.round((i.tr.x[0] / W) * 100) / 100, Math.round((i.tr.y[0] / H) * 100) / 100] });
