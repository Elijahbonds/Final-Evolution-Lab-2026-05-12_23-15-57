/**
 * QUALITY PASS 18 (audit Phase 13, last third: "roaming encounters and co-op challenges"; built 2026-12-23): the two switches
 * and the four numbers a hand can turn, alone in a file with nothing of the world behind it, so a page's HUD can read one
 * without pulling the roaming code into its bundle. Feel knobs, group "Adventure · roaming (pass 18)". BOTH SWITCHES SHIP 0,
 * and with both at 0 nothing in this folder is constructed: no listener on the host, no storage read, no body in the world
 * (roam/roam.test.ts replays the yard's scripted run and compares it step for step).
 *
 *   advRoam.encounters   a small group of restless foes may turn up, out of sight, in a world's roaming zones
 *   advRoam.challenges   challenge circles stand in a world: step in to start one with your partner
 *   advRoam.maxLive      the most roaming foes in the world at once (a phone holds fewer: ROAM_MAX_LIVE_PHONE)
 *   advRoam.spawnMinM    a group never turns up nearer the player than this
 *   advRoam.cooldownSec  the quiet after a group, so the world is not a gauntlet
 *   advRoam.groupsPerDay the most groups a day (the day's rewards and the day's fights are both bounded by it)
 *
 * assumption: every number here and in roam/data.ts is a starting value nobody has played.
 */

import { feel } from '@/lib/feel-panel/feel';

export const ROAM_ENCOUNTERS = 1;
export const ROAM_CHALLENGES = 1;

/** The most roaming foes in the world at once. */
export const ROAM_MAX_LIVE = 5;
/** A phone never holds more than this many, whatever the knob says. */
export const ROAM_MAX_LIVE_PHONE = 3;
/** A group never turns up nearer the player than this, metres. */
export const ROAM_SPAWN_MIN_M = 40;
/** The quiet after a group has gone, seconds. Its zone rests twice as long. */
export const ROAM_COOLDOWN_SEC = 120;
/** The most groups a day. */
export const ROAM_GROUPS_PER_DAY = 6;

export const roamEncountersOn = (): boolean => feel('advRoam.encounters', ROAM_ENCOUNTERS) >= 0.5;
export const roamChallengesOn = (): boolean => feel('advRoam.challenges', ROAM_CHALLENGES) >= 0.5;
export const roamMaxLive = (phone: boolean): number => {
  const n = Math.max(1, Math.round(feel('advRoam.maxLive', ROAM_MAX_LIVE)));
  return phone ? Math.min(n, ROAM_MAX_LIVE_PHONE) : n;
};
export const roamSpawnMinM = (): number => Math.max(20, feel('advRoam.spawnMinM', ROAM_SPAWN_MIN_M));
export const roamCooldownSec = (): number => Math.max(10, feel('advRoam.cooldownSec', ROAM_COOLDOWN_SEC));
export const roamGroupsPerDay = (): number => Math.max(1, Math.round(feel('advRoam.groupsPerDay', ROAM_GROUPS_PER_DAY)));

/** Every other number of the pass, in one table so the tests and the doc read the same values. assumption: all of them. */
export const ROAM = {
  /** The plan's body budget for a scene (docs/ADVENTURE-PLAN.md, "Performance budgets"): a phone 12, a desktop 24. */
  bodyCapPhone: 12,
  bodyCapDesktop: 24,
  /** Out of sight: outside this half angle of the camera, or behind something solid, or past `farSightM`. */
  viewHalfAngleDeg: 70,
  farSightM: 70,
  /** A group farther than this from the player is taken out of the world. */
  despawnM: 110,
  /** A resting group notices a player this near one of its members. */
  noticeM: 12,
  /** The tell: how long a group that has noticed you waits before it comes. Step back past `noticeM + tellBackoffM` and it rests. */
  tellSec: 1.6,
  tellBackoffM: 4,
  /** The leash: past this from where the group stood, the player has walked away and the group calms and goes back. */
  leashM: 28,
  /** A foe carried this far past the leash calms its whole group. */
  leashSlackM: 6,
  /** A group walking back rests after this long wherever it has got to. */
  returnMaxSec: 10,
  /** A walking-back foe is home within this, metres. */
  homeM: 1.2,
  /** Seconds a restored foe stays before it is cleared away. */
  clearAwaySec: 3,
  /** Quiet at the start of a visit, seconds. */
  firstQuietSec: 20,
  /** How often the spawner looks for a place, in ticks. */
  spawnEveryTicks: 30,
  /** Candidate places tried per look. */
  spawnTries: 12,
  /** Never within these of a named spawn point, a door or gate, a story fight's place, a challenge circle. */
  safeSpawnM: 16,
  safeGateM: 14,
  safeBeatM: 12,
  safeMarkerM: 10,
  /** A body below this has left the world. */
  fallY: -30,
  /** Challenges: seconds to stand in a circle before one starts; seconds a result stays up; walk this far and it ends. */
  startHoldSec: 2,
  resultSec: 5,
  abandonM: 45,
  /** Challenges started a day, all four together (a retry is free, and counts as a start). */
  challengeStartsPerDay: 12,
} as const;
