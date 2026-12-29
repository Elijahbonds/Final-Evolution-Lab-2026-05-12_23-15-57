// FIVE-ON-FIVE — "rec-run realism" (owner, decision card 2026-12-26/27: 5-on-5 AI team-mates play like a real rec run).
// Pure: no scene, no brain, no dice of its own. Read by the headless game (./fiveSim) behind SIM.REC_RUN_ON, which ships 0.
//
// assumption: what "rec-run realism" means was not spelled out. This file reads it as: ten ordinary players, not ten copies of one
// perfect one. People at a run differ in a few plain ways, and a team defends and picks its shots like people who play together
// sometimes:
//   · WHO HE IS (recPersona): a handful of habits, each a small number. Most are steady; one shoots too much, one runs hard and
//     crashes the glass, one jogs back, one would rather pass.
//   · HELP DEFENCE (recHelp): when the man with the ball has beaten his defender on a drive, the nearest team-mate off the ball
//     steps into his path in front of the rim, and leaves his own man open for the kick-out. Whether he bothers is his habit.
//   · GETTING BACK: his habit says whether he sprints or jogs (the sim reads `getsBack`).
//   · SHOT SELECTION (recTakesShot): off the catch a player shoots when the shot is worth taking (its chance times its points),
//     takes a worse one as the shot clock runs down, and his habit moves the bar.
//   · MOVING IT (recSwingStart): the man who brings the ball up does not start every possession himself. Often he gives it to an
//     open man on the perimeter and that man plays. (Measured without it: the point guard took 30 of his team's 60 shots.)
//     And a man who catches it without a shot often swings it on after a look (REC.SWING_AGAIN_P), so the ball changes sides.
//   · PACE: after a made basket or a whistle the ball is WALKED up, not run (REC.WALK_UP_MPS). A live rebound or steal still runs.
// No names: a persona is an id for code and tables. Nothing here is text a player sees.
import { SHOOT_MIN_RIM_M } from '../../modes/threevthreeRules';
import { PROTECT_OFF_RIM_M, rimProtectorSpot } from './roles';
import { RIM_LOCAL, type XZ } from './court';

/** assumption: every number here is a FIRST VALUE, measured in the headless game only; nobody has felt it. */
export const REC = Object.freeze({
  /** The ball brought up after a made basket or a whistle (m/s). fiveSim's run is 4.4; a walk-up dribble is about 3. */
  WALK_UP_MPS: 3.0,
  /** A drive is helped when the ball is inside this of the rim (m), moving at the rim at least this fast (m/s) … */
  HELP_INSIDE_M: 6.5, HELP_MIN_CLOSING_MPS: 2.0,
  /** … and the man guarding the ball is beaten: not at least this much nearer the rim than the ball (m). */
  HELP_BEATEN_M: 0.3,
  /** The helper comes from at most this far from the help spot (m), and is never the man guarding the ball. */
  HELP_FROM_M: 5.0,
  /** Off the catch: the shot is taken when its chance times its points is at least this … */
  SHOT_MIN_EV: 1.05,
  /** … or at least this once the shot clock is under SHOT_LATE_SEC (s). Under SHOT_HEAVE_SEC anything goes up. */
  SHOT_LATE_EV: 0.6, SHOT_LATE_SEC: 7, SHOT_HEAVE_SEC: 3,
  /** A shot worth taking is still passed up this often (he looks for something better): the 3-a-side PRO lets 60 % go. */
  SHOT_TAKE_P: 0.8,
  /** MOVE IT FIRST: the man who brought it up starts the half court with a pass to an open man on the perimeter this often,
   *  instead of going himself (his habit moves it: SWING_HABIT_K a point of his shot bar) … */
  SWING_START_P: 0.5, SWING_HABIT_K: 1.0,
  /** … to a team-mate at least this open (m: not smothered; a guarded man is fine, the SAFE LANE is the real test) and at least
   *  this far from the rim (m): a perimeter man, not the big under it. */
  SWING_OPEN_M: 1.0, SWING_MIN_RIM_M: 5.0,
  /** KEEP IT MOVING: a man who catches it and does not shoot swings it on this often (the same habit moves it), after holding it
   *  SWING_BEAT_SEC (s) to look; at most SWING_MAX a possession, and never with the shot clock under SWING_MIN_CLOCK_SEC (s). */
  SWING_AGAIN_P: 0.45, SWING_BEAT_SEC: 0.7, SWING_MAX: 3, SWING_MIN_CLOCK_SEC: 9,
});

export type RecPersonaId = 'steady' | 'gunner' | 'hustler' | 'jogger' | 'passer';
/** One player's habits. All are multipliers or shifts on the team rules above; 'steady' is the rules as written. */
export interface RecPersona {
  id: RecPersonaId;
  /** Added to the bar a shot must clear (points a shot): below 0 he shoots worse shots, above 0 he passes up good ones. */
  shotBar: number;
  /** How often he sprints back on defence (0–1); otherwise he jogs. */
  getsBack: number;
  /** How often he comes over to help on a drive (0–1). */
  helps: number;
  /** His weight on a rebound (1 = everybody's). */
  boards: number;
}
export const REC_PERSONAS: Readonly<Record<RecPersonaId, RecPersona>> = Object.freeze({
  steady: { id: 'steady', shotBar: 0, getsBack: 1, helps: 0.85, boards: 1 },
  gunner: { id: 'gunner', shotBar: -0.25, getsBack: 0.8, helps: 0.5, boards: 0.8 },
  hustler: { id: 'hustler', shotBar: 0.05, getsBack: 1, helps: 1, boards: 1.4 },
  jogger: { id: 'jogger', shotBar: 0, getsBack: 0.4, helps: 0.5, boards: 0.9 },
  passer: { id: 'passer', shotBar: 0.2, getsBack: 0.9, helps: 0.9, boards: 1 },
});
/** How common each is at a run, out of 100. */
export const REC_PERSONA_MIX: readonly (readonly [RecPersonaId, number])[] = Object.freeze([
  ['steady', 40], ['gunner', 15], ['hustler', 15], ['jogger', 15], ['passer', 15],
] as const);

/** A whole number scrambled to 0–1 (the same hash every time: a player's habits do not change between games). */
export function recHash01(key: number): number {
  let s = (key | 0) + 0x9E3779B9; s = Math.imul(s ^ (s >>> 16), 0x85EBCA6B); s = Math.imul(s ^ (s >>> 13), 0xC2B2AE35); s ^= s >>> 16;
  return (s >>> 0) / 4294967296;
}
/** The persona of player `key` (any whole number: a queue place, a seat). The same key is always the same player. */
export function recPersona(key: number): RecPersona {
  const total = REC_PERSONA_MIX.reduce((s, [, w]) => s + w, 0);
  let roll = recHash01(key) * total;
  for (const [id, w] of REC_PERSONA_MIX) { roll -= w; if (roll < 0) return REC_PERSONAS[id]; }
  return REC_PERSONAS.steady;
}
/** Ten players for one game from a seed: [team 0's five, team 1's five], by seat. */
export function recTeams(seed: number): [RecPersona[], RecPersona[]] {
  const five = (t: number) => Array.from({ length: 5 }, (_, seat) => recPersona(seed * 31 + t * 5 + seat));
  return [five(0), five(1)];
}

export interface RecHelpView {
  /** The ball (its handler), and how fast he is moving (m/s), in the attacked end's half-court frame. */
  ball: XZ; ballVel: XZ;
  /** The five defenders, and which of them guards the ball (an index, or −1). */
  defenders: readonly XZ[]; onBall: number;
  /** Which defenders will help this possession (their habit, rolled once a possession by the caller). */
  willing: readonly boolean[];
}
/** HELP DEFENCE: who steps over, and to where — or null (no drive, the on-ball man is still in front, or nobody near enough who will). */
export function recHelp(v: RecHelpView, rim: XZ = RIM_LOCAL): { helper: number; spot: XZ } | null {
  const toRimX = rim.x - v.ball.x, toRimZ = rim.z - v.ball.z, dist = Math.hypot(toRimX, toRimZ);
  if (dist > REC.HELP_INSIDE_M || dist < PROTECT_OFF_RIM_M) return null;
  const closing = (v.ballVel.x * toRimX + v.ballVel.z * toRimZ) / (dist || 1);
  if (closing < REC.HELP_MIN_CLOSING_MPS) return null;
  const on = v.defenders[v.onBall];
  if (on && Math.hypot(on.x - rim.x, on.z - rim.z) <= dist - REC.HELP_BEATEN_M) return null;   // he is still between the ball and the rim
  const spot = rimProtectorSpot(v.ball);
  let helper = -1, best: number = REC.HELP_FROM_M;
  v.defenders.forEach((d, i) => {
    if (i === v.onBall || !v.willing[i]) return;
    const far = Math.hypot(d.x - spot.x, d.z - spot.z);
    if (far < best) { best = far; helper = i; }
  });
  return helper >= 0 ? { helper, spot } : null;
}

export interface RecShotView {
  /** The shot's chance (0–1) under the contest it has now, and what it is worth (2 or 3). */
  make: number; points: number;
  /** How far from the rim (m), the shot clock (s), his habit, and one roll (0–1). */
  distToRim: number; shotClock: number; persona: RecPersona; roll: number;
}
/** SHOT SELECTION off the catch: does he let it go? Never from inside SHOOT_MIN_RIM_M (there he attacks: the 3-a-side rule). */
export function recTakesShot(v: RecShotView): boolean {
  if (v.distToRim < SHOOT_MIN_RIM_M) return false;
  if (v.shotClock <= REC.SHOT_HEAVE_SEC) return true;
  const ev = v.make * v.points;
  const bar = (v.shotClock <= REC.SHOT_LATE_SEC ? REC.SHOT_LATE_EV : REC.SHOT_MIN_EV) + v.persona.shotBar;
  return ev >= bar && v.roll < REC.SHOT_TAKE_P;
}

export interface RecSwingView {
  /** His habit, one roll (0–1), and each team-mate: how open he is (m), how far from the rim (m), whether the pass is safe.
   *  `base` (recSwingStart's second argument) is how often before his habit: SWING_START_P to start, SWING_AGAIN_P off a catch. */
  persona: RecPersona; roll: number;
  mates: readonly { open: number; distToRim: number; safe: boolean }[];
}
/** MOVE IT FIRST: the index of the team-mate who starts the half court instead of the man who brought it up, or −1 (he keeps it).
 *  The most open safe perimeter man gets it. A gunner keeps it more, a passer gives it up more. */
export function recSwingStart(v: RecSwingView, base: number = REC.SWING_START_P): number {
  const p = Math.max(0, Math.min(1, base + v.persona.shotBar * REC.SWING_HABIT_K));
  if (v.roll >= p) return -1;
  let best = -1, bestOpen = -Infinity;
  v.mates.forEach((m, i) => {
    if (!m.safe || m.open < REC.SWING_OPEN_M || m.distToRim < REC.SWING_MIN_RIM_M) return;
    if (m.open > bestOpen) { bestOpen = m.open; best = i; }
  });
  return best;
}
