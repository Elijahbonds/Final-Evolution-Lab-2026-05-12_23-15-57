/**
 * WHAT THE TRAVERSAL KIT LOOKS LIKE, AS A PURE CHOICE (quality pass 12). Only clips that exist (anim/clipRegistry.REAL_CLIPS) and
 * that the city's and the hub's clip scope allows (freerun, board and core): traverseLook.test.ts checks every name.
 *
 * OWNER RULE (2026-12-17): "Not doing sonic flips anywhere." Nothing here spins, flips or balls up. The library has NO climb,
 * mantle, ledge-hang or vault clip in the open world's scope (the captured `pk_vault` belongs to the parkour fighting style and is
 * not in the city's scope), so each move borrows the nearest held pose from the free-runner's air set:
 *   climb, up the face   'freerun_rise'        the drive up, one arm reaching
 *   climb, over the edge 'freerun_land_light'  the soft knee as the feet come onto the top
 *   vault                'freerun_leap'        the long stride over
 *   super-jump, charging 'jump_land'           the landing crouch, held (the nearest thing to a coil)
 *   super-jump, the air  nothing of the kit's: the movement view's own air clips (jump_up off two feet, the rise, the fall, the
 *                        hand-down landing from a height)
 *   hover board          'board_ride_idle'     the city board's own stance (the kit only asks for it through a glide the board's
 *                        own view has let go of)
 * A real mantle and a real vault are an art ask (the lane report).
 */

import type { TraverseState } from './traverseModel';

export const TRAVERSE_CLIPS = {
  climbRise: 'freerun_rise', climbTop: 'freerun_land_light', vault: 'freerun_leap', charge: 'jump_land', glide: 'board_ride_idle',
} as const;

export interface TraverseClip { clip: string; loop: boolean; fadeSec: number }
export const traverseClip = (): TraverseClip => ({ clip: '', loop: false, fadeSec: 0.1 });

/** A charge shorter than this shows nothing (a brush of the dash button while standing is not a coil). */
export const CHARGE_SHOWS_SEC = 0.06;

/**
 * The clip the kit wants now, written into `out`; null when it wants none (the movement view's own clip stands).
 * `glideLatched`: the body is on the hover board in the air and the city's own board view is no longer posing it.
 */
export function traverseClipFor(s: Readonly<TraverseState>, glideLatched: boolean, out: TraverseClip = traverseClip()): TraverseClip | null {
  const set = (clip: string, loop: boolean, fadeSec: number): TraverseClip => { out.clip = clip; out.loop = loop; out.fadeSec = fadeSec; return out; };
  if (s.move === 'climb') return s.t < s.riseSec ? set(TRAVERSE_CLIPS.climbRise, true, 0.08) : set(TRAVERSE_CLIPS.climbTop, false, 0.05);
  if (s.move === 'vault') return set(TRAVERSE_CLIPS.vault, true, 0.06);
  if (glideLatched) return set(TRAVERSE_CLIPS.glide, true, 0.15);
  if (s.charge >= CHARGE_SHOWS_SEC) return set(TRAVERSE_CLIPS.charge, false, 0.12);
  return null;
}
