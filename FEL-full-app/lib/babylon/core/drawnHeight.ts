// quality pass 9 (plan Phase 2, heights; docs/PASS-LEDGER.md). ONE DRAWN HEIGHT.
//
// A player has two heights. The Closet's (a look, 96 to 104 percent, with a build) arrives with the identity when the body
// spawns. The hoops builder's playing height arrives a moment later, and Venice and the Coast draw the body at it
// (owner 2026-11-12: "the body on screen follows the playing height"). Both go through applyProportions, and the second
// call was made with no base, so it multiplied the scale the first had already put on the root:
//   - a 104 percent Closet body at a 6 ft 8 playing height was drawn at 1.04 x 1.04 = 108.2 percent, and a 96 percent one at
//     6 ft 0 at 92.2 percent: outside the cosmetic range the owner set (playFrame.COSMETIC_CLAMP);
//   - the scale recorded for the play frame (playFramePoint) was overwritten with the second call's alone, with build 1,
//     while the root still carried the Closet's build: a point mapped back to the standard frame would be off.
// Nothing reads the play frame in those two places today, so this was a drawing fault, not a scoring one.
//
// `chars.heightOneSource` 1: the playing height REPLACES the Closet's height in a rated run (it does not multiply it), the
// Closet's build stays, and the recorded scale is the one on the root. 0 = the call exactly as before.
// `assumption:` the playing height wins over the Closet's height where both exist (the owner's line above). Flagged.
//
// Height here is drawn at the body's ROOT, never on a bone: bone scale is inherited down the chain and compounds (the
// 2026-09-14 finding in playerIdentity.ts). The root's origin is the floor point, so the feet stay where they were.

import { Vector3 } from '@babylonjs/core';
import type { TransformNode } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { clampCosmetic, rootMultiplier, type PlayScales } from './playFrame';

/** chars.heightOneSource: 1 = the playing height replaces the Closet height on the drawn body; 0 = they multiply, as before. */
export const CHARS_HEIGHT_ONE_SOURCE = 0;

export function heightOneSourceOn(): boolean {
  try { return feel('chars.heightOneSource', CHARS_HEIGHT_ONE_SOURCE) >= 0.5; } catch { return CHARS_HEIGHT_ONE_SOURCE >= 0.5; }
}

type Scales = Pick<PlayScales, 'heightScale' | 'buildScale'>;
export interface V3Like { x: number; y: number; z: number }

/** The scales to draw with, and the root scaling they are applied FROM (null: whatever the root carries now, as before). */
export interface DrawnHeightPlan { scales: Scales; base: V3Like | null }

/**
 * What to hand applyProportions when the playing height `k` arrives on a body whose root is at `current` and whose last
 * applied scale was `recorded` (null: never scaled). Pure.
 *   off: the old call: height k, build 1, no base (so it multiplies what is there).
 *   on:  height k, the recorded build, from the root's scaling with the recorded scale divided back out.
 */
export function drawnHeightPlan(current: V3Like, recorded: Scales | null | undefined, k: number, on: boolean = heightOneSourceOn()): DrawnHeightPlan {
  if (!on) return { scales: { heightScale: k, buildScale: 1 }, base: null };
  const rec: Scales = recorded ?? { heightScale: 1, buildScale: 1 };
  const m = rootMultiplier(rec);
  const div = (v: number, d: number): number => (Number.isFinite(d) && d !== 0 ? v / d : v);
  return {
    scales: { heightScale: clampCosmetic(k, 'height'), buildScale: clampCosmetic(rec.buildScale, 'build') },
    base: { x: div(current.x, m.x), y: div(current.y, m.y), z: div(current.z, m.z) },
  };
}

/** Whether the playing height should be applied at all: as before, only when it is not 1; with the switch on, in every
 *  rated run, so a standard playing height also replaces a Closet height. */
export function shouldDrawPlayingHeight(k: number, rated: boolean, on: boolean = heightOneSourceOn()): boolean {
  return k !== 1 || (on && rated);
}

/** The body as the modes hold it, and the function that scales it (playerIdentity.applyProportions, passed in so this file
 *  stays light and the test needs no character pipeline). */
type Body = { root: TransformNode };
type Apply<B extends Body> = (spawn: B, p: { heightScale?: number; buildScale?: number }, base?: Vector3) => void;

/** Draw a spawned body at the playing height `k`. */
export function applyDrawnHeight<B extends Body>(spawn: B, k: number, apply: Apply<B>, on: boolean = heightOneSourceOn()): void {
  const recorded = (spawn.root.metadata as { felPlayScale?: Scales } | null | undefined)?.felPlayScale ?? null;
  const plan = drawnHeightPlan(spawn.root.scaling, recorded, k, on);
  if (plan.base) apply(spawn, plan.scales, new Vector3(plan.base.x, plan.base.y, plan.base.z));
  else apply(spawn, plan.scales);
}
