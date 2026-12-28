// BOARD TRICK UPGRADES (2026-12-16, owner: "For the board sports we need way more and way better tricks, it needs to be more fun").
//
// The tables (BoardTricks.ts) give one trick per direction + button, so the list could only grow by taking an input from
// something else, and a second press threw the same trick again for less. THPS's answer is the double tap: THE SAME PRESS
// AGAIN, IN THE SAME AIR, TAKES THE TRICK UP A RUNG — a kickflip becomes a double, then a triple; a 720 becomes a 900, then a
// 1080. No new buttons, and the air decides: a rung is only offered if the motion still left to turn finishes before the
// ground, so going for one more is the gamble that makes a big air worth setting up.
//
// The rungs live here and not in the tables because they have no input of their own ("one input, one trick" is the tables'
// rule and a test holds it). Every rung rides a clip that exists. Pure: no Babylon, no DOM.

import { basePts, TRICKS_BY_DISCIPLINE, type BoardDiscipline, type BoardTrick } from './BoardTricks';
import { trickEase, trickSeconds } from './TrickPose';

type Rung = Pick<BoardTrick, 'id' | 'label' | 'spinDeg' | 'flipDeg' | 'grab' | 'difficulty' | 'airSec' | 'special'>;
const r = (id: string, label: string, spinDeg: number, flipDeg: number, grab: BoardTrick['grab'], difficulty: number, airSec: number): Rung =>
  ({ id, label, spinDeg, flipDeg, grab, difficulty, airSec });
/** boards-fun (2026-12-21): a rung only a lit SPECIAL meter offers (core/boardStyle). Always the top of its ladder. */
const sp = (...a: Parameters<typeof r>): Rung => ({ ...r(...a), special: true });

/** The ladders, first rung first, under the id of the table trick that starts them. Air times are in the tables' own scale:
 *  skate's fullest pop hangs 1.31 s, snow's 1.50 s; a wave's lip gives under a second. [TUNE] */
const LADDERS: Readonly<Record<BoardDiscipline, Readonly<Record<string, readonly Rung[]>>>> = {
  skate: {
    kickflip: [r('kickflip2', 'DOUBLE KICKFLIP', 0, 720, 'none', 2.8, 0.8), r('kickflip3', 'TRIPLE KICKFLIP', 0, 1080, 'none', 4.2, 1.02), sp('kickflip4', 'QUAD KICKFLIP', 0, 1440, 'none', 5.6, 1.22)],
    heelflip: [r('heelflip2', 'DOUBLE HEELFLIP', 0, -720, 'none', 2.9, 0.8), r('heelflip3', 'TRIPLE HEELFLIP', 0, -1080, 'none', 4.3, 1.02), sp('heelflip4', 'QUAD HEELFLIP', 0, -1440, 'none', 5.7, 1.22)],
    shuvit: [r('shuvit360', '360 SHUV-IT', 360, 0, 'none', 2.3, 0.66), r('shuvit540', '540 SHUV-IT', 540, 0, 'none', 3.4, 0.88), r('shuvit720', '720 SHUV-IT', 720, 0, 'none', 4.4, 1.08)],
    varial: [r('nightmare', 'NIGHTMARE FLIP', 180, 720, 'none', 3.6, 0.96)],
    tre: [r('tre2', 'DOUBLE 360 FLIP', 360, 720, 'none', 4.6, 1.2)],
    laser: [r('laser2', 'DOUBLE LASER FLIP', -360, -720, 'none', 4.8, 1.24)],
    bs180: [r('bs360_body', 'BACKSIDE 360', 360, 0, 'none', 2.9, 1.0), r('bs540', 'BACKSIDE 540', 540, 0, 'none', 3.9, 1.25), sp('bs720', 'BACKSIDE 720', 720, 0, 'none', 5.2, 1.31)],
    fs360: [r('fs540', 'FRONTSIDE 540', 540, 0, 'none', 3.8, 1.24), sp('fs720', 'FRONTSIDE 720', 720, 0, 'none', 5.1, 1.31)],
    japan: [r('japan180', 'JAPAN 180', 180, 0, 'japan', 3.3, 1.08), r('japan360', 'JAPAN 360', 360, 0, 'japan', 4.2, 1.26)],
    spin540: [r('spin720', '720 INDY', 720, 0, 'indy', 5.0, 1.3), sp('spin900', '900 INDY', 900, 0, 'indy', 6.4, 1.31)],
    indy: [r('indy_bone', 'INDY NOSEBONE', 0, 0, 'nosebone', 2.3, 0.72)],
    melon: [r('method_skate', 'METHOD', 0, 0, 'method', 2.6, 0.8), r('method_power_skate', 'POWER METHOD', 0, 0, 'powermethod', 3.4, 0.96)],
    nosegrab: [r('rocket', 'ROCKET AIR', 0, 0, 'rocket', 2.5, 0.78)],
  },
  snow: {
    snow360: [r('snow_fs540', 'FRONTSIDE 540', 540, 0, 'none', 3.2, 0.82), r('snow_fs900', 'FRONTSIDE 900', 900, 0, 'none', 5.0, 1.24), sp('snow_fs1260', 'FRONTSIDE 1260', 1260, 0, 'none', 7.2, 1.5)],
    snow_bs180: [r('snow_bs360', 'BACKSIDE 360', -360, 0, 'none', 2.6, 0.64), r('snow_bs720', 'BACKSIDE 720', -720, 0, 'none', 4.2, 1.1), r('snow_bs1080', 'BACKSIDE 1080', -1080, 0, 'none', 6.2, 1.44)],
    snow540: [r('snow900m', '900 MELON', 900, 0, 'melon', 5.2, 1.28), r('snow1080m', '1080 MELON', 1080, 0, 'melon', 6.3, 1.43)],
    japan_snow: [r('japan360_snow', 'JAPAN 360', 360, 0, 'japan', 3.9, 1.04), r('japan720_snow', 'JAPAN 720', 720, 0, 'japan', 5.1, 1.3)],
    snow720: [r('snow900i', '900 INDY', 900, 0, 'indy', 5.4, 1.3), r('snow1080i', '1080 INDY', 1080, 0, 'indy', 6.4, 1.44), sp('snow1260i', '1260 INDY', 1260, 0, 'indy', 7.6, 1.5)],
    cork720: [r('cork900', 'CORK 900', 900, 180, 'melon', 6.0, 1.34), r('cork1080', 'CORK 1080', 1080, 180, 'melon', 7.0, 1.47), sp('cork1260', 'CORK 1260', 1260, 180, 'melon', 8.2, 1.5)],
    rodeo: [r('rodeo720', 'RODEO 720', 720, 180, 'tail', 5.6, 1.2), r('rodeo900', 'RODEO 900', 900, 180, 'tail', 6.6, 1.38)],
    indy_snow: [r('indy_bone_snow', 'INDY NOSEBONE', 0, 0, 'nosebone', 2.2, 0.6)],
    method: [r('method_power', 'POWER METHOD', 0, 0, 'powermethod', 3.2, 0.8)],
    stalefish: [r('roastbeef', 'ROAST BEEF', 0, 0, 'roastbeef', 2.8, 0.7)],
    tailgrab: [r('tailbone', 'TAILBONE', 0, 0, 'tailbone', 2.6, 0.65)],
    nosegrab_snow: [r('rocket_snow', 'ROCKET AIR', 0, 0, 'rocket', 2.6, 0.66)],
  },
  surf: {
    air_straight: [r('air_stale', 'STALEFISH AIR', 0, 0, 'stalefish', 3.0, 0.5), r('air_stale180', 'STALEFISH 180', 180, 0, 'stalefish', 3.9, 0.64)],
    alley_oop: [r('alley_oop360', 'ALLEY-OOP 360', 360, 0, 'indy', 4.4, 0.68), sp('alley_oop540', 'ALLEY-OOP 540', 540, 0, 'indy', 5.6, 0.86)],
    air_reverse: [r('full_rotation', 'FULL ROTATION 540', 540, 0, 'tail', 5.0, 0.84), sp('air720', '720 AIR', 720, 0, 'tail', 6.4, 0.9)],
  },
};

const CLIP = (x: Rung, d: BoardDiscipline): string => (x.grab !== 'none' ? 'board_grab' : d === 'skate' && x.flipDeg !== 0 ? 'skate_kickflip' : 'board_air');
const NEXT = new Map<string, BoardTrick>();
const BY_DISCIPLINE: Record<BoardDiscipline, BoardTrick[]> = { skate: [], snow: [], surf: [] };

const ROOT = new Map<string, BoardTrick>();
// a rung is thrown by the button that threw the trick under it
for (const d of ['skate', 'snow', 'surf'] as const) {
  for (const [from, rungs] of Object.entries(LADDERS[d])) {
    const base = TRICKS_BY_DISCIPLINE[d].find((t) => t.id === from);
    if (!base) throw new Error(`[FEL-TRICKS] a ladder starts at "${from}", which ${d} does not have`);
    let under = base;
    for (const x of rungs) {
      const t: BoardTrick = { ...x, discipline: d, kind: 'air', dir: base.dir, btn: base.btn, clip: CLIP(x, d) };
      NEXT.set(`${d}:${under.id}`, t); ROOT.set(`${d}:${t.id}`, base); BY_DISCIPLINE[d].push(t); under = t;
    }
  }
}

/** Every rung of a discipline (score ceilings, a trick list). */
export const upgradesOf = (d: BoardDiscipline): readonly BoardTrick[] => BY_DISCIPLINE[d];
/** The rung above a trick, or null at the top. */
export const nextRung = (t: BoardTrick): BoardTrick | null => NEXT.get(`${t.discipline}:${t.id}`) ?? null;

/** The table trick a rung grew from (a table trick is its own). */
export const rootTrick = (t: BoardTrick): BoardTrick => ROOT.get(`${t.discipline}:${t.id}`) ?? t;
/** The top of a trick's ladder. */
export const topRung = (t: BoardTrick): BoardTrick => { let x = t; for (let n = nextRung(x); n; n = nextRung(x)) x = n; return x; };

/** The top of a trick's ladder for a mode with no SPECIAL meter (Big Air): the SPECIAL rungs left out. */
export const topPlainRung = (t: BoardTrick): BoardTrick => { let x = t; for (let n = nextRung(x); n && !n.special; n = nextRung(x)) x = n; return x; };

/** A second tap later than this after the trick has come round is a new trick, not more of the old one (s). [TUNE] */
export const UPGRADE_GRACE_SEC = 0.3;
/** The frames a rung's motion must finish before the ground by (s): gateCrasher.fitsAirLeft's own headroom, doubled. */
export const UPGRADE_HEADROOM_SEC = 0.034;

/** x for a given eased share — trickPose's ease, inverted. */
export const easeInverse = (y: number): number => (y < 0.5 ? Math.sqrt(Math.max(0, y) / 2) : 1 - Math.sqrt(2 * (1 - Math.min(1, y))) / 2);

export interface Upgrade {
  trick: BoardTrick;
  /** Where in the rung's own motion the body already is, so the deck never jumps back (s). */
  elapsed: number;
  /** The motion still to come (s). */
  need: number;
  /** What the rung adds to the trick under it. */
  addPts: number;
}

/**
 * The rung this press takes the trick in the air up to, or null: another button, another direction, the top of the ladder, too
 * late, not enough air, or a SPECIAL rung with the meter unlit (`special`, core/boardStyle). `left` is the air left and `budget` the whole of this air, both seconds.
 */
export function upgradeFor(cur: BoardTrick | null, elapsed: number, dir: BoardTrick['dir'], btn: BoardTrick['btn'], left: number, budget: number, special = false): Upgrade | null {
  if (!cur || cur.kind !== 'air') return null;
  const sameButton = btn === cur.btn || (btn === 'X' && cur.grab !== 'none' && cur.spinDeg === 0 && cur.flipDeg === 0);   // X is the grab hold on every board
  if (!sameButton || (dir !== null && dir !== cur.dir)) return null;
  const trick = nextRung(cur);
  if (!trick || trick.airSec > budget || (trick.special && !special)) return null;
  const dur = trickSeconds(cur);
  if (elapsed > dur + UPGRADE_GRACE_SEC) return null;
  const main = (t: BoardTrick): number => (t.discipline === 'skate' && t.flipDeg ? Math.abs(t.flipDeg) : Math.abs(t.spinDeg));
  let at = Math.min(elapsed, trickSeconds(trick));
  if (main(trick) > 0) {
    const turned = main(cur) * trickEase(Math.min(1, elapsed / dur));
    at = easeInverse(Math.min(1, turned / main(trick))) * trickSeconds(trick);
  }
  const need = trickSeconds(trick) - at;
  if (need + UPGRADE_HEADROOM_SEC > left) return null;
  return { trick, elapsed: at, need, addPts: basePts(trick) - basePts(cur) };
}
