// BIG PLAYS (lane/cam-impact, owner card 2026-12-03, 1v1 on a phone): "Slow-motion on the biggest plays: Yes."
//
// The 1v1's three biggest moments — a POSTER (a dunk on a body: mine or his), a BLOCK AT THE RIM (a dunk sent back: mine or his) and an
// ANKLE-BREAKER THAT DROPS HIM (`broke === 'hard'`) — already get sound, a hit-stop, a shake, the crowd and a banner. What a phone was
// missing (docs/CONSOLE-1V1-AUDIT.md §5, gap #8):
//   · a beat of SLOW MOTION: about a quarter second at 0.4× of the whole game (the mode's dt through gameFeel's slow beat, so the bodies,
//     the ball and the clock slow together, and the scene's animation clock through JuiceKit so the clips slow with them). The player's
//     next press ends it at once (the harness), so it never eats a press or bends a shot window; one at a time, at most one a second;
//   · a PHONE BUZZ that is its own (a longer pattern than a make's tick) where `navigator.vibrate` exists (Android), and where it does not
//     (iOS Safari has no vibration API) the audit's fallback: a soft white edge flash on the frame (the sound and the banner already play).
// The camera punch for the high view is `hoops.highCamPunchBoost` (core/HighSidelineCam). Reduced motion: none of this (no slow beat, no
// new buzz, no flash) — the owner's "all of it is OFF when reduced motion is on". Every switch ships ON (the owner chose it); 0 = before.
//
// Pure policy here (unit-tested); the mode calls `bigPlay(ctx, kind)` at the moment. It lives in core/ beside gameFeel, not in hoops/:
// it moves the GAME clock, and lib/babylon/hoops/ holds presentation only (hoopsWiring.test.ts forbids a timing import there).

import { feel } from '../../feel-panel/feel';
import { motionPolicy } from '../../a11y/reducedMotion';
import { slowBeat } from './gameFeel';

/** `hoops.bigPlaySlowMo`: 1 = a slow beat on the biggest 1v1 plays (owner 2026-12-03: "Yes"); 0 = none, as before. */
export const BIG_PLAY_SLOW_MO = 1;
/** `hoops.bigPlaySlowSec`: how long the slow beat lasts, in real seconds (the owner's card: about 0.25 s). */
export const BIG_PLAY_SLOW_SEC = 0.25;
/** `hoops.bigPlaySlowScale`: the game's speed during it (0.4 = the audit's recommendation, CONSOLE-1V1-AUDIT §10 item 7). */
export const BIG_PLAY_SLOW_SCALE = 0.4;
/** Two slow beats closer than this (s) play once: a block that becomes a poster in one flight is one moment. Not a knob. */
export const BIG_PLAY_GAP_SEC = 1.0;
/** `hoops.bigPlayBuzz`: 1 = the biggest plays and the handle cues (a cross's catch, an ankle-breaker) buzz the PHONE too (they buzzed a
 *  gamepad only), and a phone with no vibration (iOS Safari) gets a soft edge flash on the biggest plays instead; 0 = as before. */
export const BIG_PLAY_BUZZ = 1;

/** The phone patterns (ms on / off / on): a cross's catch is a tick, an ankle-breaker a double, the biggest plays a long double. */
export const BUZZ = { catch: 12, ankles: [24, 40, 36], big: [40, 50, 70] } as const;

export type BigPlayKind = 'poster' | 'rimBlock' | 'ankles';

/** What a big play does right now (pure): the slow beat to run (null: none), and whether the phone buzz / its fallback may fire. */
export function bigPlayPlan(o: { reduced: boolean; slowOn: boolean; buzzOn: boolean; sinceLastSec: number; slowSec: number; slowScale: number }):
  { slow: { ms: number; scale: number } | null; buzz: boolean } {
  if (o.reduced) return { slow: null, buzz: false };
  const slow = o.slowOn && o.sinceLastSec >= BIG_PLAY_GAP_SEC && o.slowSec > 0 && o.slowScale < 1
    ? { ms: Math.round(Math.min(0.6, o.slowSec) * 1000), scale: Math.max(0.1, o.slowScale) }
    : null;
  return { slow, buzz: o.buzzOn };
}

/** Whether this device can vibrate (the Vibration API: Android Chrome; never iOS Safari). */
export function canVibrate(): boolean {
  try { return typeof navigator !== 'undefined' && typeof (navigator as { vibrate?: unknown }).vibrate === 'function'; } catch { return false; }
}

/**
 * Buzz the phone where it can; where it cannot, run `fallback` (a visual cue). Off (`hoops.bigPlayBuzz` 0) or under reduced motion:
 * nothing. Returns what happened, for the probes and tests.
 */
export function phoneBuzz(pattern: number | readonly number[], fallback?: () => void): 'buzz' | 'fallback' | 'off' {
  if (!(feel('hoops.bigPlayBuzz', BIG_PLAY_BUZZ) >= 0.5) || motionPolicy().reduced) return 'off';
  if (canVibrate()) {
    try { navigator.vibrate(pattern as number | number[]); } catch { /* unsupported after all */ }
    return 'buzz';
  }
  if (fallback) { try { fallback(); } catch { /* a cue never throws into play */ } return 'fallback'; }
  return 'off';
}

/** The part of the mode context a big play uses. */
export interface BigPlayCtx {
  juice: { slowMo(scale: number, ms: number, opts?: { gameplay?: boolean }): (() => void) | void; flash(color?: string, ms?: number, strength?: number): void };
  scene: { metadata: unknown };
}

let lastAt = -Infinity;
/** Forget the last big play (a new game, a test). */
export function resetBigPlays(): void { lastAt = -Infinity; }

/**
 * A big play happened, now: the slow beat (game clock and animation clock together; the next press ends both) and the phone buzz or
 * its flash. Counted on `scene.metadata.felBigPlays` for the probes. Returns whether a slow beat started.
 */
export function bigPlay(ctx: BigPlayCtx, kind: BigPlayKind): boolean {
  const now = performance.now();
  const plan = bigPlayPlan({
    reduced: motionPolicy().reduced,
    slowOn: feel('hoops.bigPlaySlowMo', BIG_PLAY_SLOW_MO) >= 0.5,
    buzzOn: feel('hoops.bigPlayBuzz', BIG_PLAY_BUZZ) >= 0.5,
    sinceLastSec: (now - lastAt) / 1000,
    slowSec: feel('hoops.bigPlaySlowSec', BIG_PLAY_SLOW_SEC),
    slowScale: feel('hoops.bigPlaySlowScale', BIG_PLAY_SLOW_SCALE),
  });
  const md = ((ctx.scene.metadata as Record<string, unknown> | null) ?? {}) as { felBigPlays?: { slow: number; buzz: number; fallback: number; kinds: string[] } };
  if (ctx.scene.metadata == null) (ctx.scene as { metadata: unknown }).metadata = md;
  const tally = (md.felBigPlays ??= { slow: 0, buzz: 0, fallback: 0, kinds: [] });
  tally.kinds.push(kind);
  if (plan.slow) {
    lastAt = now;
    const s = plan.slow;
    const endAnim = ctx.juice.slowMo(s.scale, s.ms, { gameplay: true });   // the clips slow with the bodies (ended with the beat)
    slowBeat(s.ms, s.scale, typeof endAnim === 'function' ? endAnim : undefined);
    tally.slow++;
    console.info(`[1V1-BIGPLAY] ${kind}: slow ${s.scale}× for ${s.ms} ms`);
  }
  if (plan.buzz) {
    const r = phoneBuzz(BUZZ.big, () => ctx.juice.flash('#ffffff', 110, 0.7));
    if (r === 'buzz') tally.buzz++; else if (r === 'fallback') tally.fallback++;
  }
  return plan.slow !== null;
}
