// BOARD TRICKS — the vocabulary the board sports never had (2026-09-12).
//
// Owner: "board sports need huge mechanic upgrades", "surf, skateboarding, snowboarding — all should be as built out
// and developed as dunk".
//
// AUDITED FIRST, and the gap is specific. The boards are NOT missing their machine: ComboChain is a real THPS loop
// (links raise a multiplier, the pot banks on a clean stop, a bail burns it) and SkateRunMode already drives it. What
// they are missing is a VOCABULARY to feed it. Every link today is generic:
//
//     combo.add('GRAB', pts, 'air')      combo.add('GRIND', pts, 'grind')      combo.add('MANUAL', pts, 'manual')
//
// A skater can do "a grab". He cannot do a kickflip rather than a heelflip, and nothing distinguishes a 180 from a
// 900. Dunk, by contrast, has DUNK_TRICKS: named tricks with an input grammar (hold a direction, tap a button), a
// difficulty and a clip each. That table IS the difference in depth, so boards get the same thing.
//
// THE CLIP CONSTRAINT IS REAL AND SHAPES THIS DESIGN. Only eleven board clips are registered —
// board_air, board_carve_left/right, board_grab, board_grind, board_land, board_push, board_ride_idle, board_tuck,
// skate_bail, skate_kickflip — and exactly one of them is a named trick. Dunk has a dedicated set of authored dunk
// clips; the boards never got that investment. Inventing clip names here would render bodies in BIND POSE, which is
// the worst-looking bug in this engine and one this repo has already paid for twice.
//
// So variety comes from COMBINATION, which is also how real board games build their lists: a trick is a base clip
// plus a spin, plus a grab shape, plus a flip, plus a difficulty. A 360 kickflip indy is a different trick from a
// kickflip because the spin, the grab and the score all differ — and every one of them rides a clip that exists.

import { trickSeconds } from './TrickPose';

export type BoardDiscipline = 'skate' | 'snow' | 'surf';

/**
 * Who a trick belongs to. WIDER than BoardDiscipline on purpose: the kart borrows this whole vocabulary — the
 * shape of a trick, fitsAir, basePts, scoreTrick, heldTrickDir — for its air off a ramp, but it is not a board
 * discipline and must not appear in the board registries. Every `Record<BoardDiscipline, ...>` in the codebase
 * (TRICKS_BY_DISCIPLINE, VENUES_BY_DISCIPLINE, LEGACY_BOUND) therefore stays exactly as exhaustive as it was.
 */
export type TrickDiscipline = BoardDiscipline | 'kart';

/** Which kind of ComboChain link this trick lands as. */
export type TrickKind = 'air' | 'grind' | 'manual' | 'revert';

/** The grab shape the posture layer holds through the air. */
export type GrabShape = 'none' | 'indy' | 'melon' | 'method' | 'stalefish' | 'nose' | 'tail' | 'japan'
  | 'nosebone' | 'rocket' | 'tailbone' | 'roastbeef' | 'powermethod';   // 2026-12-16: the tweaked grabs a second tap reaches (boardTrickUps)

export interface BoardTrick {
  id: string;
  label: string;
  discipline: TrickDiscipline;
  kind: TrickKind;
  /** The held direction, matching the dunk's grammar. null = no direction (a bare button). */
  dir: 'up' | 'down' | 'left' | 'right' | null;
  btn: 'A' | 'B' | 'X' | 'Y';
  /** Board rotation in degrees about the rider's own up axis. 0 for a straight air. */
  spinDeg: number;
  /** Board flip about its long axis (a kickflip is 360). */
  flipDeg: number;
  grab: GrabShape;
  /** 1 = a straight air. Scales the score and the air-time it needs. */
  difficulty: number;
  /** Seconds of air this trick needs to land clean. A 900 cannot be thrown off a kerb. */
  airSec: number;
  /** A REGISTERED clip. Never invent one: a missing clip renders the body in bind pose. */
  clip: string;
  /** boards-fun (2026-12-21): a rung only the SPECIAL meter opens (core/boardStyle). Absent = always there. */
  special?: boolean;
}

const T = (t: Omit<BoardTrick, 'basePts'>): BoardTrick => t;

/** Points before the combo multiplier: difficulty is the score, so the table cannot drift from the feel. */
export function basePts(t: BoardTrick): number {
  // 2026-12-16: the size of the turn, not its sign: a HEELFLIP's -360 SUBTRACTED 29 points, so it paid less than the KICKFLIP
  return Math.round(40 * t.difficulty + Math.abs(t.spinDeg) * 0.18 + Math.abs(t.flipDeg) * 0.08);
}

// ── SKATE ────────────────────────────────────────────────────────────────────────────────────────────────
// The street list. Flips ride skate_kickflip (the one named clip there is); grabs and spins ride board_air and
// board_grab with the spin and the grab doing the distinguishing.
/**
 * AIR TIMES RESCALED (BOARD-10PHASE P5). They used to run 0.25-0.72 s against a pop giving 0.93-1.31 s of hang,
 * so every trick in the table fitted off flat ground and `fitsAir` gated nothing: the list was 15 long and
 * choosing from it was not a decision. The THPS benchmark asks that the longest trick need ~80% of maximum hang.
 *
 * Now, against skate's 0.93 s (no charge) / 1.12 s (half) / 1.31 s (full):
 *
 *   no charge   ollie, shuv-it, indy, melon, kickflip, heelflip, backside 180
 *   half        + japan air, frontside 360, 360 flip
 *   full        + the 540
 *
 * The 540 at 1.24 s is 95% of maximum hang, so it exists only off a fully charged pop off something. Nothing
 * here changes what a trick IS — only how much air it needs to finish, which is the number the landing already
 * grades against.
 */
export const SKATE_TRICKS: readonly BoardTrick[] = [
  T({ id: 'ollie', label: 'OLLIE', discipline: 'skate', kind: 'air', dir: null, btn: 'A', spinDeg: 0, flipDeg: 0, grab: 'none', difficulty: 1.0, airSec: 0.34, clip: 'board_air' }),
  T({ id: 'kickflip', label: 'KICKFLIP', discipline: 'skate', kind: 'air', dir: 'left', btn: 'A', spinDeg: 0, flipDeg: 360, grab: 'none', difficulty: 1.6, airSec: 0.58, clip: 'skate_kickflip' }),
  T({ id: 'heelflip', label: 'HEELFLIP', discipline: 'skate', kind: 'air', dir: 'right', btn: 'A', spinDeg: 0, flipDeg: -360, grab: 'none', difficulty: 1.7, airSec: 0.58, clip: 'skate_kickflip' }),
  T({ id: 'shuvit', label: 'SHUV-IT', discipline: 'skate', kind: 'air', dir: 'down', btn: 'A', spinDeg: 180, flipDeg: 0, grab: 'none', difficulty: 1.4, airSec: 0.46, clip: 'board_air' }),
  T({ id: 'tre', label: '360 FLIP', discipline: 'skate', kind: 'air', dir: 'down', btn: 'B', spinDeg: 360, flipDeg: 360, grab: 'none', difficulty: 3.2, airSec: 1.1, clip: 'skate_kickflip' }),
  T({ id: 'indy', label: 'INDY', discipline: 'skate', kind: 'air', dir: 'up', btn: 'B', spinDeg: 0, flipDeg: 0, grab: 'indy', difficulty: 1.5, airSec: 0.52, clip: 'board_grab' }),
  T({ id: 'melon', label: 'MELON', discipline: 'skate', kind: 'air', dir: 'left', btn: 'B', spinDeg: 0, flipDeg: 0, grab: 'melon', difficulty: 1.6, airSec: 0.52, clip: 'board_grab' }),
  T({ id: 'japan', label: 'JAPAN AIR', discipline: 'skate', kind: 'air', dir: 'up', btn: 'Y', spinDeg: 0, flipDeg: 0, grab: 'japan', difficulty: 2.6, airSec: 0.96, clip: 'board_grab' }),
  T({ id: 'bs180', label: 'BACKSIDE 180', discipline: 'skate', kind: 'air', dir: 'right', btn: 'B', spinDeg: 180, flipDeg: 0, grab: 'none', difficulty: 1.8, airSec: 0.66, clip: 'board_air' }),
  T({ id: 'fs360', label: 'FRONTSIDE 360', discipline: 'skate', kind: 'air', dir: 'right', btn: 'Y', spinDeg: 360, flipDeg: 0, grab: 'none', difficulty: 2.6, airSec: 1.04, clip: 'board_air' }),
  T({ id: 'spin540', label: '540', discipline: 'skate', kind: 'air', dir: 'left', btn: 'Y', spinDeg: 540, flipDeg: 0, grab: 'indy', difficulty: 3.6, airSec: 1.24, clip: 'board_grab' }),
  // 2026-12-16 (owner: "way more and way better tricks"): the empty slots. Both flips turn the deck only.
  T({ id: 'nosegrab', label: 'NOSE GRAB', discipline: 'skate', kind: 'air', dir: null, btn: 'B', spinDeg: 0, flipDeg: 0, grab: 'nose', difficulty: 1.4, airSec: 0.5, clip: 'board_grab' }),
  T({ id: 'varial', label: 'VARIAL KICKFLIP', discipline: 'skate', kind: 'air', dir: null, btn: 'Y', spinDeg: 180, flipDeg: 360, grab: 'none', difficulty: 2.2, airSec: 0.72, clip: 'skate_kickflip' }),
  T({ id: 'laser', label: 'LASER FLIP', discipline: 'skate', kind: 'air', dir: 'down', btn: 'Y', spinDeg: -360, flipDeg: -360, grab: 'none', difficulty: 3.4, airSec: 1.16, clip: 'skate_kickflip' }),
  // ground links
  T({ id: 'boardslide', label: 'BOARDSLIDE', discipline: 'skate', kind: 'grind', dir: null, btn: 'X', spinDeg: 90, flipDeg: 0, grab: 'none', difficulty: 1.6, airSec: 0, clip: 'board_grind' }),
  T({ id: 'noseslide', label: 'NOSESLIDE', discipline: 'skate', kind: 'grind', dir: 'up', btn: 'X', spinDeg: 90, flipDeg: 0, grab: 'nose', difficulty: 2.0, airSec: 0, clip: 'board_grind' }),
  T({ id: 'tailslide', label: 'TAILSLIDE', discipline: 'skate', kind: 'grind', dir: 'down', btn: 'X', spinDeg: 90, flipDeg: 0, grab: 'tail', difficulty: 2.2, airSec: 0, clip: 'board_grind' }),
  T({ id: 'nosemanual', label: 'NOSE MANUAL', discipline: 'skate', kind: 'manual', dir: 'up', btn: 'A', spinDeg: 0, flipDeg: 0, grab: 'nose', difficulty: 1.8, airSec: 0, clip: 'board_ride_idle' }),
];

// ── SNOW ─────────────────────────────────────────────────────────────────────────────────────────────────
// Bigger air, longer spins, and the grabs are the read. A cork is a spin thrown OFF axis, so it carries its own
// difficulty rather than a separate clip.
/**
 * P5: snow's hierarchy already worked — its pop gives 1.11-1.50 s and its longest trick wanted 1.15 s, which is
 * 77% of maximum hang against the SSX benchmark's 80%. The top two are nudged to 1.22 and 1.14 so the biggest
 * trick needs 81% of a full tuck and the floor no longer throws nine of ten. Deliberately a nudge and not a
 * rescale: snow was the discipline the other two were measured against, and it earned that by being right.
 */
export const SNOW_TRICKS: readonly BoardTrick[] = [
  T({ id: 'straight_air', label: 'STRAIGHT AIR', discipline: 'snow', kind: 'air', dir: null, btn: 'A', spinDeg: 0, flipDeg: 0, grab: 'none', difficulty: 1.0, airSec: 0.3, clip: 'board_air' }),
  T({ id: 'indy_snow', label: 'INDY', discipline: 'snow', kind: 'air', dir: 'up', btn: 'B', spinDeg: 0, flipDeg: 0, grab: 'indy', difficulty: 1.4, airSec: 0.4, clip: 'board_grab' }),
  T({ id: 'method', label: 'METHOD', discipline: 'snow', kind: 'air', dir: 'left', btn: 'B', spinDeg: 0, flipDeg: 0, grab: 'method', difficulty: 2.2, airSec: 0.55, clip: 'board_grab' }),
  T({ id: 'stalefish', label: 'STALEFISH', discipline: 'snow', kind: 'air', dir: 'right', btn: 'B', spinDeg: 0, flipDeg: 0, grab: 'stalefish', difficulty: 2.0, airSec: 0.5, clip: 'board_grab' }),
  T({ id: 'tailgrab', label: 'TAIL GRAB', discipline: 'snow', kind: 'air', dir: 'down', btn: 'B', spinDeg: 0, flipDeg: 0, grab: 'tail', difficulty: 1.8, airSec: 0.45, clip: 'board_grab' }),
  T({ id: 'snow360', label: '360', discipline: 'snow', kind: 'air', dir: 'right', btn: 'A', spinDeg: 360, flipDeg: 0, grab: 'none', difficulty: 2.4, airSec: 0.6, clip: 'board_air' }),
  T({ id: 'snow540', label: '540 MELON', discipline: 'snow', kind: 'air', dir: 'left', btn: 'A', spinDeg: 540, flipDeg: 0, grab: 'melon', difficulty: 3.4, airSec: 0.8, clip: 'board_grab' }),
  T({ id: 'snow720', label: '720', discipline: 'snow', kind: 'air', dir: 'right', btn: 'Y', spinDeg: 720, flipDeg: 0, grab: 'indy', difficulty: 4.4, airSec: 1.14, clip: 'board_grab' }),
  T({ id: 'cork720', label: 'CORK 720', discipline: 'snow', kind: 'air', dir: 'left', btn: 'Y', spinDeg: 720, flipDeg: 180, grab: 'melon', difficulty: 5.2, airSec: 1.22, clip: 'board_grab' }),
  T({ id: 'rodeo', label: 'RODEO 540', discipline: 'snow', kind: 'air', dir: 'down', btn: 'Y', spinDeg: 540, flipDeg: 180, grab: 'tail', difficulty: 4.6, airSec: 0.95, clip: 'board_grab' }),
  // 2026-12-16: the empty slots
  T({ id: 'nosegrab_snow', label: 'NOSEGRAB', discipline: 'snow', kind: 'air', dir: null, btn: 'B', spinDeg: 0, flipDeg: 0, grab: 'nose', difficulty: 1.5, airSec: 0.42, clip: 'board_grab' }),
  T({ id: 'snow_bs180', label: 'BACKSIDE 180', discipline: 'snow', kind: 'air', dir: 'down', btn: 'A', spinDeg: -180, flipDeg: 0, grab: 'none', difficulty: 1.6, airSec: 0.42, clip: 'board_air' }),
  T({ id: 'japan_snow', label: 'JAPAN AIR', discipline: 'snow', kind: 'air', dir: 'up', btn: 'Y', spinDeg: 0, flipDeg: 0, grab: 'japan', difficulty: 3.0, airSec: 0.9, clip: 'board_grab' }),
  T({ id: 'boardslide_snow', label: 'BOARDSLIDE', discipline: 'snow', kind: 'grind', dir: null, btn: 'X', spinDeg: 90, flipDeg: 0, grab: 'none', difficulty: 1.8, airSec: 0, clip: 'board_grind' }),
  T({ id: 'press', label: 'NOSE PRESS', discipline: 'snow', kind: 'manual', dir: 'up', btn: 'A', spinDeg: 0, flipDeg: 0, grab: 'nose', difficulty: 2.0, airSec: 0, clip: 'board_ride_idle' }),
];

// ── SURF ─────────────────────────────────────────────────────────────────────────────────────────────────
// A wave is not a ramp: most of the list happens ON the face, so most of these are 'manual' and 'revert' links rather
// than airs — a cutback is a direction change you hold, not a jump.
export const SURF_TRICKS: readonly BoardTrick[] = [
  // The BUTTONS here are chosen to fit SurfBreakMode as it already is, not to override it: A stays the pop, X stays the
  // grab hold, so the wave list lives on B and the airs on Y. A trick table that steals a mode's existing verbs is a
  // table that breaks the mode.
  T({ id: 'bottom_turn', label: 'BOTTOM TURN', discipline: 'surf', kind: 'manual', dir: null, btn: 'B', spinDeg: 0, flipDeg: 0, grab: 'none', difficulty: 1.0, airSec: 0, clip: 'board_carve_right' }),
  T({ id: 'cutback', label: 'CUTBACK', discipline: 'surf', kind: 'revert', dir: 'left', btn: 'B', spinDeg: 180, flipDeg: 0, grab: 'none', difficulty: 1.8, airSec: 0, clip: 'board_carve_left' }),
  T({ id: 'snap', label: 'SNAP', discipline: 'surf', kind: 'revert', dir: 'up', btn: 'B', spinDeg: 180, flipDeg: 0, grab: 'none', difficulty: 2.4, airSec: 0, clip: 'board_carve_right' }),
  T({ id: 'floater', label: 'FLOATER', discipline: 'surf', kind: 'manual', dir: 'right', btn: 'B', spinDeg: 0, flipDeg: 0, grab: 'none', difficulty: 2.0, airSec: 0, clip: 'board_tuck' }),
  T({ id: 'tube', label: 'TUBE RIDE', discipline: 'surf', kind: 'manual', dir: 'down', btn: 'B', spinDeg: 0, flipDeg: 0, grab: 'none', difficulty: 3.6, airSec: 0, clip: 'board_tuck' }),
  T({ id: 'air_reverse', label: 'AIR REVERSE', discipline: 'surf', kind: 'air', dir: 'right', btn: 'Y', spinDeg: 360, flipDeg: 0, grab: 'tail', difficulty: 4.0, airSec: 0.6, clip: 'board_grab' }),
  T({ id: 'alley_oop', label: 'ALLEY-OOP', discipline: 'surf', kind: 'air', dir: 'left', btn: 'Y', spinDeg: 180, flipDeg: 0, grab: 'indy', difficulty: 3.4, airSec: 0.5, clip: 'board_grab' }),
  T({ id: 'air_straight', label: 'STRAIGHT AIR', discipline: 'surf', kind: 'air', dir: null, btn: 'Y', spinDeg: 0, flipDeg: 0, grab: 'none', difficulty: 2.2, airSec: 0.35, clip: 'board_air' }),
  // P5: surf had three airs. ONE more, not two — and the reason is a test already in this suite: "a surf list is
  // mostly ON the wave, not in the air — a wave is not a ramp". My Phase 2 criterion asked for five airs, which
  // would have made surf 5 air against 5 carve and broken that claim. The codebase's existing design intent is
  // more specific than my number was, so the criterion moved instead of the design. Four airs, spread 0.35-0.78.
  T({ id: 'rodeo', label: 'RODEO FLIP', discipline: 'surf', kind: 'air', dir: 'down', btn: 'Y', spinDeg: 180, flipDeg: 360, grab: 'none', difficulty: 4.6, airSec: 0.78, clip: 'board_air' }),
];

export const TRICKS_BY_DISCIPLINE: Readonly<Record<BoardDiscipline, readonly BoardTrick[]>> = {
  skate: SKATE_TRICKS, snow: SNOW_TRICKS, surf: SURF_TRICKS,
};

/** Every trick, for a registry check or a trick list screen. */
export function allBoardTricks(): BoardTrick[] {
  return [...SKATE_TRICKS, ...SNOW_TRICKS, ...SURF_TRICKS];
}

/**
 * Resolve an input to a trick — the dunk's grammar exactly: a held direction plus a tapped button.
 *
 * A bare button with no direction is the discipline's simplest version of that button, which is what keeps the list
 * approachable: every button does SOMETHING before you learn the directions.
 */
export function trickFor(discipline: BoardDiscipline, dir: BoardTrick['dir'], btn: BoardTrick['btn']): BoardTrick | null {
  const list = TRICKS_BY_DISCIPLINE[discipline];
  return list.find((t) => t.btn === btn && t.dir === dir)
    ?? list.find((t) => t.btn === btn && t.dir === null)
    ?? null;
}

/** Could this trick have landed in the air the rider actually had? */
export function fitsAir(t: BoardTrick, airSec: number): boolean {
  return airSec >= t.airSec;
}

/**
 * The best version of a button the rider's air can actually hold.
 *
 * A 900 off a kerb is the classic way a trick list feels broken: the player throws it, the body cannot finish, and the
 * game calls it a bail. Asking for the best trick that FITS turns the air budget into the skill.
 */
export function bestFitting(discipline: BoardDiscipline, btn: BoardTrick['btn'], airSec: number): BoardTrick | null {
  const fits = TRICKS_BY_DISCIPLINE[discipline].filter((t) => t.btn === btn && fitsAir(t, airSec));
  if (!fits.length) return null;
  return fits.reduce((best, t) => (t.difficulty > best.difficulty ? t : best));
}

/**
 * The trick a button throws IN THE AIR: the held direction's air trick when this air can hold it, else the hardest air
 * trick on that button that fits, else nothing.
 *
 * ANIM-RESIDUAL (2026-09-14): the air branch used `trickFor` + `bestFitting`, which search the WHOLE list — ground links
 * included. Stick forward + A is the skate NOSE MANUAL (airSec 0, so it always "fits"), and it is also exactly what a
 * player holds to push into an ollie: every forward ollie flashed NOSE MANUAL mid-air and, because the manual carries a
 * nose grab, froze the body in the grab for the whole flight. A manual, a grind or a revert is never thrown in the air.
 */
export function airTrickFor(discipline: BoardDiscipline, dir: BoardTrick['dir'], btn: BoardTrick['btn'], airSec: number): BoardTrick | null {
  const airs = TRICKS_BY_DISCIPLINE[discipline].filter((t) => t.kind === 'air' && t.btn === btn);
  const want = airs.find((t) => t.dir === dir) ?? airs.find((t) => t.dir === null);
  if (want && fitsAir(want, airSec)) return want;
  const fits = airs.filter((t) => fitsAir(t, airSec));
  return fits.length ? fits.reduce((best, t) => (t.difficulty > best.difficulty ? t : best)) : null;
}

/**
 * The trick an AIR press throws, the GRAB hold included (HOTFIX 2026-09-24).
 *
 * X is the grab HOLD on every board (its release ends the grab), but snow names its grabs on B, so X has no air trick of its
 * own there — and the snowboard's whole-list search handed a mid-air X the only X trick snow has: the BOARDSLIDE, a rail link,
 * thrown over open air. So an X the table has no air for is the held direction's STRAIGHT grab (no spin, no flip: a hold is a
 * hold); a bare press, or a direction whose grab this air cannot hold, is the simplest grab that fits.
 */
export function airPressFor(discipline: BoardDiscipline, dir: BoardTrick['dir'], btn: BoardTrick['btn'], airSec: number): BoardTrick | null {
  const named = airTrickFor(discipline, dir, btn, airSec);
  if (named || btn !== 'X') return named;
  const grabs = TRICKS_BY_DISCIPLINE[discipline].filter((t) => t.kind === 'air' && t.grab !== 'none' && t.spinDeg === 0 && t.flipDeg === 0 && fitsAir(t, airSec));
  if (!grabs.length) return null;
  return (dir ? grabs.find((t) => t.dir === dir) : undefined) ?? grabs.reduce((easy, t) => (t.difficulty < easy.difficulty ? t : easy));
}

/**
 * Score a landed trick.
 *
 * `landed01` is how much of the spin the rider actually completed — a trick rotated 80% of the way is a sketchy land
 * and pays like one, which is what stops a spin being a free button.
 */
export function scoreTrick(t: BoardTrick, landed01 = 1): number {
  const clean = Math.max(0, Math.min(1, landed01));
  // under-rotation hurts more than it helps: a 0.8 land pays well under 80%
  return Math.round(basePts(t) * clean * clean);
}

/** Does this trick need a rail under it? For the modes' own gating. */
export function needsRail(t: BoardTrick): boolean { return t.kind === 'grind'; }

// ── ADAPTER to the existing TrickMachine ─────────────────────────────────────────────────────────────────
// boardCore's TrickMachine takes `{ name, pts, spinAxis, turns, clip }` and the snow and surf modes drive it. Returned
// structurally rather than importing boardCore's type, so this module stays free of a cycle (boardCore already reaches
// into the modes layer).

export interface TrickMachineDef {
  name: string; pts: number; spinAxis: 'y' | 'z' | 'x'; turns: number; clip?: string; sec?: number;
}

/**
 * A vocabulary trick as the TrickMachine wants it.
 *
 * The axis is what the trick IS: a spin turns about the rider's up axis (y), a flip about the board's long axis (z), a
 * grab is held rather than rotated (x, zero turns). `turns` is signed, so a heelflip's −360 stays a heelflip rather
 * than becoming a kickflip.
 */
export function asTrickDef(t: BoardTrick): TrickMachineDef {
  const spinAxis: 'y' | 'z' | 'x' = t.spinDeg !== 0 ? 'y' : t.flipDeg !== 0 ? 'z' : 'x';
  const turns = spinAxis === 'y' ? t.spinDeg / 360 : spinAxis === 'z' ? t.flipDeg / 360 : 0;
  return { name: t.label, pts: basePts(t), spinAxis, turns, clip: t.clip, sec: trickSeconds(t) };
}

/**
 * Which direction a stick is HOLDING, as the grammar wants it.
 *
 * Shared so skate, snow and surf read a held direction identically — three modes each rolling their own threshold is
 * how one discipline ends up needing a harder push than another for no reason a player could name.
 */
export function heldTrickDir(x: number, y: number, deadzone = 0.45): BoardTrick['dir'] {
  if (Math.hypot(x, y) < deadzone) return null;
  return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up');
}
