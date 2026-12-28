// guide — DOES THIS CLIP MEET THE CAPTURE GUIDE? (docs/PROPOSAL-FOOTAGE-TO-MOTION.md). Each rule is one the 2026-12-26
// trial showed to matter, and each refusal is said in plain words the owner can act on. A clip that fails can still be
// looked at as a DRAFT; it cannot be exported.
import type { PoseFrame } from '@/lib/pose/landmarks';
import { SIZE_TO_STANDING, bodySizePx, median, type IntakeTake } from './types';
import type { Picked } from './pick';

/** The guide's numbers (fit: each is the trial's reading of where tracking stopped being usable). */
export const GUIDE = {
  /** Pictures a second, after repeats are taken out. */
  minFps: 50,
  /** More than this share of repeated pictures = a screen recording or a re-encoded copy. */
  maxRepeatShare: 0.1,
  /** The athlete's standing height in pixels (the trial's clips ran 190 to 440 and were all too coarse). */
  minStandingPx: 400,
  /** The share of the athlete's pictures on which an ankle may be outside the picture. */
  maxAnklesOutShare: 0.02,
  /** How near the bottom edge the lower ankle may come (share of the picture's height): the floor must be in view. */
  floorMargin: 0.02,
  /** The background may drift this share of the picture's width over the take… */
  maxDriftShare: 0.01,
  /** …and shake this share of the width a picture (median): 2 pixels on a 1920 picture. */
  maxShakeShare: 0.001,
  /** The athlete must be found on this share of the pictures between their first and last. */
  minTrackedShare: 0.9,
  /** The longest hole (s). */
  maxHoleS: 0.2,
} as const;

export interface GuideFacts {
  fileFps: number; uniqueFps: number; repeatShare: number; standingPx: number; anklesOutShare: number;
  driftShare: number; shakeShare: number; trackedShare: number; longestHoleS: number; candidates: number; seconds: number;
}
export interface GuideResult { ok: boolean; reasons: string[]; facts: GuideFacts }

export function checkGuide(take: IntakeTake, picked: Picked): GuideResult {
  const W = take.width, H = take.height, n = take.frames.length;
  const seconds = n > 1 ? (take.frames[n - 1].t - take.frames[0].t) / 1000 : 0;
  const repeats = take.frames.filter((f) => f.repeat).length;
  const repeatShare = n ? repeats / n : 0;
  const uniqueFps = seconds > 0 ? (n - repeats - 1) / seconds : 0;
  const seen = picked.frames.filter((f) => f.present);
  const standingPx = median(seen.map((f) => bodySizePx(f.image, W, H))) / SIZE_TO_STANDING;
  const out = (f: PoseFrame) => [27, 28].some((i) => f.image[i].x < 0 || f.image[i].x > 1 || f.image[i].y < 0 || f.image[i].y > 1 - GUIDE.floorMargin);
  const anklesOutShare = seen.length ? seen.filter(out).length / seen.length : 1;
  let dx = 0, dy = 0, drift = 0; const steps: number[] = [];
  for (const f of take.frames) { if (!f.shift || f.repeat) continue; dx += f.shift[0]; dy += f.shift[1]; drift = Math.max(drift, Math.hypot(dx, dy)); steps.push(Math.hypot(f.shift[0], f.shift[1])); }
  const first = picked.frames.findIndex((f) => f.present), last = picked.frames.length - 1 - [...picked.frames].reverse().findIndex((f) => f.present);
  const span = first >= 0 ? picked.frames.slice(first, last + 1) : [];
  let hole = 0, run = 0, runStart = 0;
  span.forEach((f, k) => { if (f.present) { run = 0; return; } if (!run) runStart = k; run++; hole = Math.max(hole, (span[Math.min(span.length - 1, k + 1)].t - span[Math.max(0, runStart - 1)].t) / 1000); });
  const facts: GuideFacts = {
    fileFps: take.fps, uniqueFps: Math.round(uniqueFps * 10) / 10, repeatShare: Math.round(repeatShare * 100) / 100, standingPx: Math.round(standingPx),
    anklesOutShare: Math.round(anklesOutShare * 100) / 100, driftShare: Math.round((drift / W) * 1000) / 1000, shakeShare: Math.round((median(steps) / W) * 10000) / 10000 || 0,
    trackedShare: span.length ? Math.round((span.filter((f) => f.present).length / span.length) * 100) / 100 : 0, longestHoleS: Math.round(hole * 100) / 100,
    candidates: picked.candidates.length, seconds: Math.round(seconds * 100) / 100,
  };
  const reasons: string[] = [];
  if (picked.why) reasons.push(picked.why);
  if (facts.repeatShare > GUIDE.maxRepeatShare) reasons.push(`${Math.round(facts.repeatShare * 100)}% of the pictures are repeats: this is a screen recording or a posted copy. Use the phone's own camera file.`);
  if (facts.uniqueFps < GUIDE.minFps) reasons.push(`The clip has ${Math.round(facts.uniqueFps)} pictures a second. Film at 60 or more.`);
  if (!picked.why) {
    if (facts.candidates > 1) reasons.push(`${facts.candidates} people in the video move like the athlete. Film alone, or click the athlete on the first picture.`);
    if (facts.standingPx < GUIDE.minStandingPx) reasons.push(`The athlete is about ${facts.standingPx} pixels tall. Move the camera closer or film in 4K: ${GUIDE.minStandingPx} pixels or more.`);
    if (facts.anklesOutShare > GUIDE.maxAnklesOutShare) reasons.push(`The feet leave the picture, or the floor under them is not in it, on ${Math.round(facts.anklesOutShare * 100)}% of the pictures. Keep the whole body and the floor in view.`);
    if (facts.trackedShare < GUIDE.minTrackedShare || facts.longestHoleS > GUIDE.maxHoleS) reasons.push(`The athlete was lost on ${Math.round((1 - facts.trackedShare) * 100)}% of the pictures (longest ${facts.longestHoleS} s). Check the light, the clothing against the wall, and that nobody crosses in front.`);
  }
  if (facts.driftShare > GUIDE.maxDriftShare || facts.shakeShare > GUIDE.maxShakeShare) reasons.push('The camera moves. Put it on a tripod and do not pan or zoom.');
  return { ok: reasons.length === 0, reasons, facts };
}
