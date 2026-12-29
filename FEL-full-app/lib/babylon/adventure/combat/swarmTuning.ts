/**
 * lane/lock-swarm: the switches and numbers for the lock-on and for how a crowd of enemies behaves. Pure data and knob reads.
 * The lock, its view and the arrow are on since 2026-12-29 (the owner: docs/OWNER-DECISIONS.md); the crowd's turns and roles are built, off by default
 * (the owner, later the same day). 0 = exactly as before. LOCK_FEET_ON waits at 0 for its clips.
 */
import { feel } from '@/lib/feel-panel/feel';

/** A fresh lock goes where the stick (else the view) points, then to what is near and about to strike; a flick goes by the screen; the lock
 *  passes to the next enemy after a knock-out; a soft lock is held on the likely enemy while none is chosen, so a spell has an aim. */
export const LOCK_AIM_ON = 1;
/** The fight view: keeps you and the enemy in the picture on wide and upright screens, comes in rather than through walls, holds still when
 *  the lock changes hands, and a flick of the stick no longer swings it. */
export const LOCK_CAM_ON = 1;
/** Footwork while locked: side steps, a step back, and the body turned to the enemy in the air and in flight as well. */
export const LOCK_FEET_ON = 0;
/** Enemies take turns, hold rings, close the gaps round you, and rush together only after a call. */
export const SWARM_ON = 0;
/** Roles in a crowd: runners, throwers, a guard in front of them, and a leader whose fall shakes the rest. Needs SWARM_ON. */
export const SWARM_ROLES_ON = 0;
/** A small arrow at the edge of the screen (and a sound from that side) for an enemy about to strike from outside the picture. */
export const EDGE_WARN_ON = 1;

/** Headless sims and tests have no page, so no panel overrides: they set a switch here. `null` = read the knob. */
type SwitchId = 'lockAim' | 'lockCam' | 'lockFeet' | 'swarm' | 'swarmRoles' | 'edgeWarn';
const forced: Partial<Record<SwitchId, boolean>> = {};
export function forceLockSwarmForTests(on: Partial<Record<SwitchId, boolean>> | null): void {
  for (const k of Object.keys(forced) as SwitchId[]) delete forced[k];
  if (on) Object.assign(forced, on);
}
export const lockAimOn = (): boolean => forced.lockAim ?? feel('combat.lockAim', LOCK_AIM_ON) >= 0.5;
export const lockCamOn = (): boolean => forced.lockCam ?? feel('combat.lockCam', LOCK_CAM_ON) >= 0.5;
export const lockFeetOn = (): boolean => forced.lockFeet ?? feel('combat.lockFeet', LOCK_FEET_ON) >= 0.5;
export const swarmOn = (): boolean => forced.swarm ?? feel('combat.swarm', SWARM_ON) >= 0.5;
export const swarmRolesOn = (): boolean => swarmOn() && (forced.swarmRoles ?? feel('combat.swarmRoles', SWARM_ROLES_ON) >= 0.5);
export const edgeWarnOn = (): boolean => forced.edgeWarn ?? feel('combat.edgeWarn', EDGE_WARN_ON) >= 0.5;

/** Room between enemies. A repair, always on: two bodies kept walking into the same spot. [TUNE] */
export const ROOM = {
  /** Air kept between two bodies' edges, metres (their radii are added). */
  gapM: 0.35,
  /** How hard they push apart: the stick per metre of overlap. */
  push: 1.6,
} as const;

/** The crowd, all [TUNE], all new. Distances are from the player's centre in metres, times in seconds. */
export const SWARM = {
  /** A crowd is thought about every so many steps of 1/60 s (cost, not feel). */
  thinkEvery: 3,
  /** A crowd starts here; one or two enemies fight exactly as before. */
  minCrowd: 3,
  /** How many may hold a turn at once from 3, 6, 10 and 14 enemies on, before the tier is added. A turn starts on the ring, so fewer are really
   *  striking. Ten hold fewer than six: they bring twice the heavy ones and throwers. 2026-12-29, measured on the new strikes and dodges
   *  against the shipped game: 3/5/5/6 > 3/5/3/6. */
  turnsAt: [3, 6, 10, 14], turns: [3, 5, 3, 6],
  /** How many of those may be throwing or diving from a distance (under 12, and from 12 on). */
  throwers: [1, 2],
  /** A small crowd (under turnsAt[1]) moves this much faster than each would alone: the lock now goes to the dangerous one first, which made three too easy. */
  smallPace: 1.15,
  /** Added per difficulty tier (0 = the Adventure's one tier). */
  turnsPerTier: 1,
  /** A turn is given up when no attack came of it in this long. */
  turnMaxSec: 3.2,
  /** After an attack a body steps back and waits at least this long before its next turn; the spread is by its place in the crowd. */
  coolSec: 0.3, coolSpreadSec: 0.5,
  /** Walked up to while waiting: inside this it stands its ground, and answers after this long. */
  pressM: 2.4, pressSec: 0.6,
  /** The shortest time between two attackers starting: two blows never land on the same beat. */
  startGapSec: 0.3,
  /** The rings the waiting ones hold, and how many fit on the first. */
  ringM: [3.4, 5.8], firstRing: 6, ringBandM: 0.5,
  /** They circle at this share of their speed, and hurry when further than hurryM from their place. */
  circle: 0.32, hurryM: 1.6,
  /** A feint: in and out again, so a waiting body is never a statue. */
  feintEverySec: 2.6, feintSpreadSec: 2.4, feintSec: 0.42, feintInM: 1.3,
  /** Out of the picture, an attacker shows its edge arrow for this long before its wind-up may begin. */
  warnSec: 0.55,
  /** The rush: the first one, the gap between two, the call that announces it, how far apart the runners set off, the breather after it. */
  rushFirstSec: 9, rushEverySec: 17, rushCallSec: 1.15, rushMaxSec: 3.4, rushStaggerSec: 0.3, rushMin: 4, rushExtra: 0, lullSec: 2.2,
  /** One strike on this many bodies scatters the rest within scatterM for scatterSec. */
  crowdHit: 3, scatterM: 8, scatterSec: 1.1, scatterToM: 6.5,
  /** Roles: how long a leader's fall shakes them, how large a crowd has a leader, the guard's place in front of a thrower. */
  leaderMin: 5, brokenSec: 2.6, guardFrontM: 1.8,
  /** Half of the view across, radians, and where the eye is behind the player: what the sim takes as "in the picture". */
  viewHalfRad: 0.6, viewBackM: 5.5, viewNearM: 2.5,
} as const;
