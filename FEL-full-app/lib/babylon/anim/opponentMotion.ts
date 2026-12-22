// opponentMotion — an AI body moves like a person who was captured, not like keyframes (EVERYONE-BODY-MOCAP-OPPONENTS,
// 2026-09-14).
//
// Owner: "improve what their AI opponent animations look like, can't be procedural. Make it look nice." The opponents
// played the same authored pose clips as the player (three keys for a crossover). The captured clips in
// authored/mocapOpponents.ts each name the authored clip they REPLACE; this installs them on an opponent's animator and
// swaps the name at play time. So no mode changes: the 1v1 foe's tree still asks for `bball_crossover_left`, and the
// body plays the capture.
//
// OPPONENTS FIRST, THEN THE HERO TOO. It began as opponent-only (the player's clips were tuned against his controls —
// the meter-paced shot, the dribble IK, the dunk hands). Since HOOPS MOVEMENT (2026-09-15) the hero installs the same
// captures for the hoops, fight and dunk sets (HERO_CAPTURE below), so the two bodies on one court move like one game;
// the football capture (football_mc_run) is still the opponents' until its own pass. CharacterLibrary installs this on
// every spawn, so it is one place, not N modes.
//
// Build cost is paid only for what the mode may play: a clip is built when its SCOPE allows it (a board mode's rival
// builds none of the hoops captures).

import type { Scene, Skeleton } from '@babylonjs/core';
import type { CharacterAnimator, PlayOpts } from './CharacterAnimator';
import { CLIP_ALIASES } from './clipAliases';
import { scopeAllows, scopeForScene, type ClipScope } from './clipScope';
import { MOCAP_OPPONENT_CLIPS, buildMocapOpponentClip } from './authored/mocapOpponents';
import { OWNER_CLIPS, buildOwnerClip } from './authored/mocapOwner';
import { feel } from '../../feel-panel/feel';

/** authored clip name → the captured clips that stand in for it, one per sport (a hoops rig builds `bball_mc_run`, a
 *  football rig `football_mc_run`; each plays whichever its scope built). */
export const OPPONENT_VARIANTS: ReadonlyMap<string, readonly string[]> = (() => {
  const m = new Map<string, string[]>();
  for (const c of MOCAP_OPPONENT_CLIPS) (m.get(c.replaces) ?? m.set(c.replaces, []).get(c.replaces)!).push(c.name);
  return m;
})();

/** THE OWNER'S OWN MOVES (2026-12-22, owner: "identify and appropriately place the dunks, dribbling etc."): authored clip name → the
 *  owner's capture that stands in for it, ahead of every other capture. Each keeps its slot's length and beats (authored/mocapOwner.ts).
 *  1 = on, 0 = every slot as it was. Knob `anim.ownerMoves`, read when a body spawns. */
export const OWNER_MOVES = 1;
export const OWNER_VARIANTS: ReadonlyMap<string, string> = new Map(OWNER_CLIPS.map((c) => [c.replaces, c.name]));

/** The name an opponent should really play for a request, given what its rig owns. Pure. */
export function variantFor(requested: string, owned: Set<string>): string {
  // the request itself, or the clip its ALIAS names — never the resolver's fuzzy fallback, which hands an unknown
  // name whatever the rig owns (measured: `idle_stand` on a rig without it swapped to a captured crossover)
  // — and an alias only when the rig does NOT own the requested clip itself: idle_stand, jump_land and fall_loop all alias to
  // `guard`, and a captured guard must not replace an idle the rig really has
  const pick = (name: string | undefined) => {
    if (!name) return undefined;
    const own = OWNER_VARIANTS.get(name);
    return own && owned.has(own) ? own : OPPONENT_VARIANTS.get(name)?.find((v) => owned.has(v));
  };
  return pick(requested) ?? (owned.has(requested) ? undefined : pick(CLIP_ALIASES[requested]?.[0])) ?? requested;
}

type Tagged = CharacterAnimator & { __opponentMotion?: string[] };

// THE PLAYER MOVES LIKE A CAPTURED PERSON TOO (HOOPS MOVEMENT, owner 2026-09-15: "real basketball like movements and
// animations happening consistently" · "the arm movement isn't natural"). The hero's hoops clips were three-key authored
// poses while the rival right beside him ran CMU captures — the two bodies on one court moved like two different games.
// Owner decisions: one shared hoops motion set, you and the AI, every body, every hoops mode. So the hero installs the
// same captures, limited to the hoops set (the fight, football and board captures stay the opponents' until their own
// passes), and every timing the modes read off a clip — its duration, its release frame — follows the clip that PLAYS.
export const HERO_CAPTURE = (name: string): boolean => name.includes('_own_') || name.startsWith('bball_mc_') || name.startsWith('karate_mc_') || name.startsWith('dunk_mc_');   // MOCAP DUNKS (2026-09-18, owner: "use those dunks for all the dunk and 1v1 and 3v3 modes"): the captured dunks play on the hero too
// THE HUNDRED (owner 2026-09-15, "mocap on disk… onto the HERO too"): the fighter's strikes, reactions and get-up are the
// captures as well, so a string you throw looks like a person throwing it — and like the partner and the horde beside you.

/** Where the ball leaves the hand, as a fraction of each shot clip. The authored `jumpshot` releases at 0.45
 *  (BallHandling.RELEASE_FRAME_01). The capture is CMU 124_05 (DEFENSE-LOOK 2026-09-17; the 06_15 window shot
 *  two-handed): its 2.45–3.62 s window dips 2.45–2.6, rises, and the shooting hand is extended with the guide hand
 *  dropping at 3.35 s (scripts/mocap/opponent-clips.json) — 0.77 of the window; the release key sits just ahead of
 *  that, at 0.75 of the clip. Subject 124 is a true 120-fps capture (scripts/mocap/fps-check.mts: its jumps fit 9.4 m/s²
 *  at 120), so the window is in real seconds; the clip plays it in 0.9 s, 1.31× real, until phase 7 re-cuts the jumper. */
export const CAPTURE_RELEASE_01: Readonly<Record<string, number>> = { bball_mc_jumpshot: 0.75, bball_own_jumpshot: 0.73 };

/** Where a shot clip's own LOAD ends and the RISE begins, as a fraction of the clip (HOOPS-10PHASE-2 phase 1, 2026-10-03).
 *  The 3PT shooter is already HELD in the pull-up gather's loaded pose when the press lands (the set IS the load), so a
 *  jumper played from frame 0 replays the dip under it — the second arm-raise that read as two shots from one press.
 *  bball_mc_jumpshot's window dips 2.45–2.6 of 2.45–3.62 s (scripts/mocap/opponent-clips.json): the rise starts
 *  0.15 / 1.17 ≈ 0.13 in. Clips not listed start at 0 (their load is their own). */
export const CAPTURE_RISE_START_01: Readonly<Record<string, number>> = { bball_mc_jumpshot: 0.13, bball_own_jumpshot: 0.1 };

/** The rise-start fraction of whatever clip a request for `name` really plays on this animator (0 = the first frame). */
export function riseStartOf(animator: CharacterAnimator, name: string, fallback = 0): number {
  const played = variantFor(name, animator.clipNames);
  return CAPTURE_RISE_START_01[played] ?? fallback;
}

/** The release fraction of whatever clip a request for `name` really plays on this animator. */
export function releaseFrameOf(animator: CharacterAnimator, name: string, fallback: number): number {
  const played = variantFor(name, animator.clipNames);
  return CAPTURE_RELEASE_01[played] ?? fallback;
}

/**
 * Build this scope's captured clips onto an opponent's rig and route its plays through them. Idempotent. Returns the
 * clip names installed. Call AFTER registerAuthoredClips / neverBindPose / installSafePlay so the swap is the outermost
 * wrapper (the name the inner wrappers see is already the captured one).
 */
export function installOpponentMotion(animator: CharacterAnimator, scene: Scene, skeleton: Skeleton, scope: ClipScope | null = scopeForScene(scene), only: (name: string) => boolean = () => true): string[] {
  const a = animator as Tagged;
  if (a.__opponentMotion) return a.__opponentMotion;
  const installed: string[] = [];
  for (const clip of MOCAP_OPPONENT_CLIPS) {
    if (!only(clip.name) || !scopeAllows(scope, clip.name)) continue;
    try {
      const g = buildMocapOpponentClip(scene, skeleton, clip);
      if (g) { animator.register(g); installed.push(clip.name); }
    } catch (e) {
      // a capture that cannot fit this rig must never cost the spawn its authored clip
      console.warn(`[FEL-ANIM] opponent capture "${clip.name}" failed to build: ${(e as Error)?.message ?? e}`);
    }
  }
  if (feel('anim.ownerMoves', OWNER_MOVES) >= 0.5) for (const clip of OWNER_CLIPS) {
    // without a scope (a lab, a portrait) a mode-only clip stays out: its slot plays what it played
    if ((clip.modes && !(scope && clip.modes.includes(scope.modeId))) || !only(clip.name) || !scopeAllows(scope, clip.name)) continue;
    try {
      const g = buildOwnerClip(scene, skeleton, clip);
      if (g) { animator.register(g); installed.push(clip.name); }
    } catch (e) {
      console.warn(`[FEL-ANIM] owner capture "${clip.name}" failed to build: ${(e as Error)?.message ?? e}`);
    }
  }
  a.__opponentMotion = installed;
  if (!installed.length) return installed;
  const rawPlay = animator.play.bind(animator);
  const rawScale = animator.setPlaybackScale.bind(animator);
  const rawDur = animator.durationOf.bind(animator);
  animator.play = (name: string, opts: PlayOpts = {}) => rawPlay(variantFor(name, animator.clipNames), opts);
  animator.setPlaybackScale = (name: string, scale: number) => rawScale(variantFor(name, animator.clipNames), scale);
  // a mode paces a shot off `durationOf('jumpshot')` — it must read the clip that will actually play
  animator.durationOf = (name: string) => rawDur(variantFor(name, animator.clipNames));
  // H-06-DRIBBLE-JOG (regrade 2026-10-20): …and the legs layer and the dip (MoveLegs / MoveDip, mounted with `groupFor`) read the group
  // that PLAYS. Unwrapped, a crossover on a drive bound its legs to `groupFor('bball_dribble_jog')` — no clip of that name, no alias:
  // `[FEL-ANIM] MISSING CLIP "bball_dribble_jog"` and the fighter's guard under the move (the walk too; the sprint got the generic run).
  if (typeof animator.groupFor === 'function') {
    const rawGroup = animator.groupFor.bind(animator);
    animator.groupFor = (name: string) => rawGroup(variantFor(name, animator.clipNames));
  }
  // HOOPS MOTION phase 3 (S1): …and a held beat parks the clip that PLAYED. BeatOwner's holdEnd freezes by the name it asked for, and
  // freezeAtEnd resolved that to the AUTHORED clip — so the capture ran to its end and the body snapped to the authored clip's last
  // pose in one frame (measured: the 3v3 spin, bball_mc_spin → bball_spin, the held ball 0.70–0.74 m in a frame).
  if (typeof animator.freezeAtEnd === 'function') {
    const rawFreeze = animator.freezeAtEnd.bind(animator);
    animator.freezeAtEnd = (name: string) => rawFreeze(variantFor(name, animator.clipNames));
  }
  console.info(`[FEL-ANIM] opponent captures: ${installed.join(', ')}`);
  return installed;
}
