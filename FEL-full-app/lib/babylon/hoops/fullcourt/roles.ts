// FULL COURT — five roles, where each stands, who gets back (five-on-five slice 1, 2026-12-25). Pure: no scene, no brain.
//
// The half-court game has three interchangeable bodies and five spacing spots on one 6 m ring (hoops/offballTeamwork SPOT_ANGLES:
// corners, wings, top). Five a side on a full floor needs three things that ring does not have:
//   · ROLES — PG / SG / SF / PF / C as plain ids (a position a player picks; no rating or body is tied to one here);
//   · a spot for each role in the HALF COURT (four out and one in: the centre plays the dunker spot, not the arc) and a LANE for each
//     on the way up the floor (the break: the point brings it up the middle, the wings run wide, the big man runs to the rim, the
//     other big trails);
//   · TRANSITION DEFENCE — who gets back first, who stops the ball, who picks up whom; and where the RIM PROTECTOR stands.
//
// All points are in the attacked end's HALF-COURT frame (./court toHalf: that end's rim at (0, −0.6), the floor toward +z), so the
// same spots serve both ends. offballTeamwork is not edited: `ringSpot` is its `spotAt` formula, restated, and a test holds the two
// equal on the shared spots. EVERY NUMBER HERE IS NEW and none has been felt by the owner.
import { BASELINE_LOCAL_Z, FULL_COURT, HALF_WIDTH_M, MID_LOCAL_Z, RIM_LOCAL, type XZ } from './court';

export const ROLE_IDS = ['PG', 'SG', 'SF', 'PF', 'C'] as const;
export type Role = (typeof ROLE_IDS)[number];
export const ROLE_NAMES: Readonly<Record<Role, string>> = { PG: 'Point guard', SG: 'Shooting guard', SF: 'Small forward', PF: 'Power forward', C: 'Centre' };
/** The role of seat `i` on a team of five (0 = the team's first body). */
export const roleOfSeat = (i: number): Role => ROLE_IDS[((i % 5) + 5) % 5];

const dist = (a: XZ, b: XZ): number => Math.hypot(a.x - b.x, a.z - b.z);

// ── HALF-COURT OFFENCE: four out, one in ─────────────────────────────────────────────────────────────────────────────────────────
/** The arc spots' radius from the rim (m): a step outside the three-point line at the top (core/BasketballCore THREE_TOP_R 7.24). */
export const ARC_SPOT_R_M = 7.7;
/** The corner spots: off the rim's line (m) and up the floor from the rim (m). The corner three is 6.71 m (THREE_CORNER_R); the
 *  sideline is 7.5 m out, so a corner shooter stands 6.95 m out: behind the line, 0.55 m inside the sideline. */
export const CORNER_X_M = 6.95;
export const CORNER_UP_M = 0.4;
/** The wing spots' angle off the rim's line up the floor (rad): offballTeamwork's wings (SPOT_ANGLES ±0.72). */
export const WING_ANGLE_RAD = 0.72;
/** The dunker spot: the centre's place, on the baseline side of the lane's edge, away from the ball (m off the rim's line, m up). */
export const DUNKER_X_M = 2.2;
export const DUNKER_UP_M = 0.5;

/** offballTeamwork.spotAt's formula (a spot at `angle` off the rim's line, `radius` out). */
export function ringSpot(rim: XZ, angle: number, radius: number): XZ {
  return { x: rim.x + Math.sin(angle) * radius, z: rim.z + Math.cos(angle) * radius };
}

/**
 * Each role's half-court spot (the attacked end's frame). `ballSide` is the side of the floor the ball is on (−1 / +1; 0 = middle,
 * treated as +1): the centre takes the dunker spot AWAY from the ball, the power forward the corner on the ball's side's opposite…
 *   PG top · SG wing (+x) · SF wing (−x) · PF weak-side corner · C dunker spot on the weak side
 */
export function halfCourtSpot(role: Role, ballSide: -1 | 0 | 1 = 1): XZ {
  const weak = ballSide < 0 ? 1 : -1;
  switch (role) {
    case 'PG': return ringSpot(RIM_LOCAL, 0, ARC_SPOT_R_M);
    case 'SG': return ringSpot(RIM_LOCAL, WING_ANGLE_RAD, ARC_SPOT_R_M);
    case 'SF': return ringSpot(RIM_LOCAL, -WING_ANGLE_RAD, ARC_SPOT_R_M);
    case 'PF': return { x: weak * CORNER_X_M, z: RIM_LOCAL.z + CORNER_UP_M };
    case 'C': return { x: weak * DUNKER_X_M, z: RIM_LOCAL.z + DUNKER_UP_M };
  }
}

// ── THE WAY UP THE FLOOR: lanes ──────────────────────────────────────────────────────────────────────────────────────────────────
/** The wide lanes' distance off the middle (m): 1.9 m inside the sideline. */
export const WIDE_LANE_X_M = HALF_WIDTH_M - 1.9;
/** The rim runner and the wide runners get this far AHEAD of the ball up the floor (m); the trailer this far BEHIND it. */
export const RUN_AHEAD_M = 7;
export const TRAIL_BEHIND_M = 3.5;
/** The break is over (everyone goes to his half-court spot) once the ball is this close to the rim up the floor (m): a step past
 *  the arc. */
export const BREAK_ENDS_Z_M = 9;

/**
 * Where a role runs while the ball comes up (the attacked end's frame; `ballZ` is the ball's z there, large in the backcourt).
 * PG: the middle, with the ball. SG / SF: the wide lanes, ahead of it, to the corners' side of the wings. C: the rim. PF: trails.
 * Never deeper than the role's half-court spot, so the lanes END at the spots.
 */
export function transitionSpot(role: Role, ballZ: number): XZ {
  const home = halfCourtSpot(role, 1);
  const ahead = Math.max(home.z, ballZ - RUN_AHEAD_M);
  switch (role) {
    case 'PG': return { x: 0, z: Math.max(home.z, ballZ) };
    case 'SG': return { x: WIDE_LANE_X_M, z: Math.max(RIM_LOCAL.z + CORNER_UP_M + 2.5, ahead) };
    case 'SF': return { x: -WIDE_LANE_X_M, z: Math.max(RIM_LOCAL.z + CORNER_UP_M + 2.5, ahead) };
    case 'C': return { x: -DUNKER_X_M * 0.4, z: Math.max(RIM_LOCAL.z + 1.2, ballZ - RUN_AHEAD_M * 1.6) };
    case 'PF': return { x: 2.4, z: Math.min(MID_LOCAL_Z + 6, ballZ + TRAIL_BEHIND_M) };
  }
}

/** Is the offence still coming up the floor (the ball's z in the attacked end's frame)? */
export const inTransition = (ballZ: number): boolean => ballZ > BREAK_ENDS_Z_M;

/** The spot a role wants now: its lane while the ball comes up, its half-court spot once it is over. */
export function offenceSpot(role: Role, ball: XZ): XZ {
  return inTransition(ball.z) ? transitionSpot(role, ball.z) : halfCourtSpot(role, ball.x < -0.5 ? -1 : 1);
}

// ── TRANSITION DEFENCE: get back ─────────────────────────────────────────────────────────────────────────────────────────────────
export type GetBackJob =
  /** First man back: the paint, between the ball and the rim. */
  | 'protect'
  /** Second: stop the ball before it gets to the arc. */
  | 'stop_ball'
  /** The rest: sprint back and take the most dangerous man nobody has. */
  | 'match';

export interface GetBack { job: GetBackJob; target: XZ; /** The attacker he takes (an index), or null (the paint). */ mark: number | null }

/** The ball is picked up this far up the floor from the rim (m): outside the arc. */
export const PICKUP_Z_M = 9.5;
/** The man in the paint stands this far off the rim toward the ball (m). */
export const PROTECT_OFF_RIM_M = 1.6;
/** A defender is "back" (the defence is set and ordinary man-to-man resumes) once he is this much closer to the rim up the floor
 *  than the ball (m). */
export const GOAL_SIDE_M = 0.5;

/**
 * Who does what while the defence gets back (the DEFENDED end's frame: its rim at RIM_LOCAL). Pure and stable:
 *   1. the defender nearest the rim PROTECTS it;
 *   2. of the rest, the one who can get in front of the ball soonest STOPS THE BALL (he meets it at PICKUP_Z_M or where it is);
 *   3. the others MATCH: the attackers still unguarded, most dangerous (nearest the rim) first, each to the nearest free defender.
 * `ballIdx` is the attacker with the ball (−1: nobody, a pass in the air — the ball stopper goes to the ball's point).
 */
export function getBackAssignments(defenders: readonly XZ[], attackers: readonly XZ[], ball: XZ, ballIdx: number): GetBack[] {
  const n = defenders.length;
  const out: (GetBack | null)[] = Array.from({ length: n }, () => null);
  if (!n) return [];
  const free = new Set(defenders.map((_, i) => i));
  // 1. the rim
  let prot = -1, best = Infinity;
  for (const i of free) { const d = dist(defenders[i], RIM_LOCAL); if (d < best) { best = d; prot = i; } }
  out[prot] = { job: 'protect', target: rimProtectorSpot(ball), mark: null };
  free.delete(prot);
  // 2. the ball
  const meet: XZ = { x: ball.x * 0.6, z: Math.min(ball.z, PICKUP_Z_M) };
  let stop = -1; best = Infinity;
  for (const i of free) { const d = dist(defenders[i], meet); if (d < best) { best = d; stop = i; } }
  if (stop >= 0) { out[stop] = { job: 'stop_ball', target: meet, mark: ballIdx >= 0 ? ballIdx : null }; free.delete(stop); }
  // 3. the rest, most dangerous first
  const open = attackers.map((_, i) => i).filter((i) => i !== ballIdx).sort((a, b) => dist(attackers[a], RIM_LOCAL) - dist(attackers[b], RIM_LOCAL));
  for (const a of open) {
    if (!free.size) break;
    let who = -1; best = Infinity;
    for (const i of free) { const d = dist(defenders[i], attackers[a]); if (d < best) { best = d; who = i; } }
    out[who] = { job: 'match', target: goalSideOf(attackers[a]), mark: a };
    free.delete(who);
  }
  for (const i of free) out[i] = { job: 'match', target: rimProtectorSpot(ball), mark: null };   // more defenders than attackers
  return out as GetBack[];
}

/** A point a step toward the rim from an attacker (where his defender wants to be). */
export function goalSideOf(attacker: XZ, off = 1.2): XZ {
  const dx = RIM_LOCAL.x - attacker.x, dz = RIM_LOCAL.z - attacker.z, l = Math.hypot(dx, dz) || 1;
  const k = Math.min(off, l);
  return { x: attacker.x + (dx / l) * k, z: attacker.z + (dz / l) * k };
}

/** Is the defence back? Every defender but at most `allow` is goal-side of the ball (closer to the rim up the floor). */
export function defenceIsSet(defenders: readonly XZ[], ball: XZ, allow = 0): boolean {
  let late = 0;
  for (const d of defenders) if (d.z > ball.z - GOAL_SIDE_M) late++;
  return late <= allow;
}

// ── THE RIM PROTECTOR ────────────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * Where the rim protector stands (the defended end's frame): PROTECT_OFF_RIM_M off the rim on the line to the ball, kept inside the
 * lane and in front of the end line. With the ball in a corner he shades that side but never leaves the paint.
 */
export function rimProtectorSpot(ball: XZ, off = PROTECT_OFF_RIM_M): XZ {
  const dx = ball.x - RIM_LOCAL.x, dz = ball.z - RIM_LOCAL.z, l = Math.hypot(dx, dz) || 1;
  const x = RIM_LOCAL.x + (dx / l) * off, z = RIM_LOCAL.z + (dz / l) * off;
  return {
    x: Math.max(-FULL_COURT.LANE_HALF_W_M + 0.3, Math.min(FULL_COURT.LANE_HALF_W_M - 0.3, x)),
    z: Math.max(RIM_LOCAL.z + 0.2, Math.min(BASELINE_LOCAL_Z + FULL_COURT.LANE_DEPTH_M - 0.3, z)),
  };
}

/** The half-court marks by role: defender i takes the attacker of the same role (seat order); the centre is the rim protector. */
export function roleMarks(n = 5): number[] { return Array.from({ length: n }, (_, i) => i); }
