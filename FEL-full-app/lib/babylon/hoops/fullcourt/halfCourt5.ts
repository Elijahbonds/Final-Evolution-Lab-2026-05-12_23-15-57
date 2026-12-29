// FIVE-ON-FIVE — the half-court offence for five (2026-12-29). Pure: no scene, no dice of its own, no shared brain edited.
//
// docs/FIVE-ON-FIVE-PLAN.md, "What the rec-run sim still gets wrong": about 9 s a possession, under one pass, and the point guard
// taking over a third of the shots. All three came from one place: the only handler brain the headless game had was 3-a-side's
// (hoops/teamOffense3v3), which probes for a second and a half and is at the rim inside ten, every touch, from the man who brought
// the ball up.
//
// Five-a-side plays a possession in three parts, and this file is the first two:
//   1. SET. The man who brought it up holds it at the top while the other four get to their spots (FIVE_OFF.SET_SEC).
//   2. MOVE IT. The ball goes round the perimeter a few times (2 to 4, drawn a possession). Each man holds it a moment to look,
//      then passes to a team-mate who GETS OPEN FOR IT: the receiver steps off his defender and toward the passer
//      (FIVE_OFF.MEET_STEP_M), which is what opens a lane his defender was standing in. The pass is thrown only when the 5-on-5 read (./passRead) holds it safe at the
//      strict lane (FIVE_OFF.SWING_LANE_M); a swing is optional, so it never has to be forced. The ball is not passed straight back to the man it came from while anybody else is there to take it.
//   3. ATTACK. When the swings are done, or the shot clock says so (FIVE_OFF.ATTACK_BY_SEC), or nobody can be found, WHOEVER HAS IT
//      attacks. That part is still the 3-a-side handler brain, unedited, started by ./fiveSim. So the attack starts from a different
//      man and a different side each time, which is what spreads the shots.
// A good shot off any catch still goes up first (the sim asks ./recRun or the 3-a-side catch-and-shoot before this brain is asked).
// Behind fiveSim's SIM.FIVE_OFFENSE_ON, which ships 0.
import { fiveLeadPoint, fivePassSafe, type MovingBody } from './passRead';
import { BASELINE_LOCAL_Z, HALF_WIDTH_M, RIM_LOCAL, type XZ } from './court';

/** assumption: every number here is a FIRST VALUE, measured in the headless game only; nobody has felt it. */
export const FIVE_OFF = Object.freeze({
  /** The first man holds it this long at the top while his team sets up (s). */
  SET_SEC: 1.6,
  /** A man who catches a swing holds it at least this long to look (s), and gives up on his pass after this long (s). */
  HOLD_MIN_SEC: 0.9, HOLD_MAX_SEC: 3.6,
  /** Swings wanted a possession: SWINGS_MIN … SWINGS_MIN + SWINGS_SPREAD − 1, by one roll. */
  SWINGS_MIN: 3, SWINGS_SPREAD: 3,
  /** With the shot clock at or under this (s), whoever has it attacks. The 3-a-side brain's own budget is ten seconds. */
  ATTACK_BY_SEC: 9,
  /** A swing is thrown only inside this lane (m) on the 5-on-5 read (./passRead's own lane is 1.0). A defender stands 1.2 m off his
   *  man, so at 1.25 almost no swing was ever safe; at 1.1 a pass is picked off on 2–3 % of possessions, no more than before. */
  SWING_LANE_M: 1.1,
  /** A swing goes to a man on the perimeter (at least this far from the rim, m) who is not smothered (his defender at least this far, m). */
  PERIMETER_M: 5.0, MIN_OPEN_M: 0.9,
  /** The receiver gets open: this far from where he stood (m), away from his defender and MEET_BALL_K of the way toward the passer,
   *  never nearer the passer than MEET_MIN_M. */
  MEET_STEP_M: 2.0, MEET_MIN_M: 3.5, MEET_BALL_K: 0.5,
  /** He looks at the nearer of his two nearest choices first this often (else the other); it goes to the first one who is open. */
  NEAR_P: 0.5,
  /** PATIENCE: while the possession is still moving the ball, a shot off the catch must be worth this much more (points a shot) than
   *  rec-run's bar (./recRun REC.SHOT_MIN_EV). Without it every swing ended in the first open three (58 % of shots were threes). */
  PATIENT_BAR: 0.2,
  /** Nobody gets open, and no swing is thrown to a catch, nearer a side line or the end line than this (m). */
  LINE_MARGIN_M: 1.0,
  /** Nobody gets open further from the rim than this (m): the role spots are 7.7 m out and the centre line is 12.4. */
  OUT_MAX_M: 9.3,
});

export interface FiveMate extends MovingBody {
  /** His defender's distance (m), his own from the rim (m), and whether he is over the centre line (a pass back over it is a violation). */
  open: number; distToRim: number; front: boolean;
  /** Who he is (his seat): the offence remembers who has had the ball this possession. */
  id: number;
}
export interface FiveOffView {
  handler: XZ;
  /** The handler's own seat. */
  handlerId: number;
  /** The other four, in a fixed order (the sim's seat order without the handler). */
  mates: readonly FiveMate[];
  defenders: readonly MovingBody[];
  /** Which of `mates` passed it to the handler (−1: nobody, he brought it up or won it). */
  from: number;
  shotClock: number;
  passMps: number;
}
export type FiveOffStep =
  /** Keep it. `meet`: every man he might swing it to, and the point each should go to to get open (the sim walks them there). */
  | { act: 'hold'; meet: { idx: number; to: XZ }[] }
  | { act: 'pass'; to: number }
  | { act: 'attack' };

/** Where receiver `m` goes to get open for the ball: MEET_STEP_M AWAY FROM HIS OWN DEFENDER and a little toward the passer
 *  (MEET_BALL_K), never inside MEET_MIN_M of the passer. Stepping only toward the ball did not open anything: his defender stands
 *  1.2 m off him and came along; stepping off the defender is what lengthens the gap at the catch. */
export function fiveMeetPoint(handler: XZ, m: XZ, defenders: readonly XZ[] = [], home: XZ | null = null): XZ {
  let near: XZ | null = null, nd = Infinity;
  for (const d of defenders) { const dd = Math.hypot(d.x - m.x, d.z - m.z); if (dd < nd) { nd = dd; near = d; } }
  const bx = handler.x - m.x, bz = handler.z - m.z, bd = Math.hypot(bx, bz) || 1;
  let ux = bx / bd * FIVE_OFF.MEET_BALL_K, uz = bz / bd * FIVE_OFF.MEET_BALL_K;
  if (near && nd > 1e-6) { ux += (m.x - near.x) / nd; uz += (m.z - near.z) / nd; } else { ux = bx / bd; uz = bz / bd; }
  const ul = Math.hypot(ux, uz) || 1;
  const to = { x: m.x + ux / ul * FIVE_OFF.MEET_STEP_M, z: m.z + uz / ul * FIVE_OFF.MEET_STEP_M };
  const td = Math.hypot(to.x - handler.x, to.z - handler.z);
  if (td < FIVE_OFF.MEET_MIN_M) {
    // not on top of the passer: no nearer than MEET_MIN_M, or than he already is if he is nearer than that
    const keep = Math.min(FIVE_OFF.MEET_MIN_M, Math.hypot(bx, bz)), far = td > 1e-6;
    const rx = far ? (to.x - handler.x) / td : -bx / bd, rz = far ? (to.z - handler.z) / td : -bz / bd;
    to.x = handler.x + rx * keep; to.z = handler.z + rz * keep;
  }
  // never more than MEET_STEP_M from where he stood when this touch began (`home`): asked every frame, he would otherwise keep
  // backing away, the whole team would end up nine metres out with the lane empty, and every drive was a layup (twos went in 62 %)
  if (home) { const hd = Math.hypot(to.x - home.x, to.z - home.z); if (hd > FIVE_OFF.MEET_STEP_M) { to.x = home.x + (to.x - home.x) / hd * FIVE_OFF.MEET_STEP_M; to.z = home.z + (to.z - home.z) / hd * FIVE_OFF.MEET_STEP_M; } }
  // never off the floor: the first version walked the wings out of bounds to get away from their men
  to.x = Math.max(-HALF_WIDTH_M + FIVE_OFF.LINE_MARGIN_M, Math.min(HALF_WIDTH_M - FIVE_OFF.LINE_MARGIN_M, to.x));
  to.z = Math.max(BASELINE_LOCAL_Z + FIVE_OFF.LINE_MARGIN_M, to.z);
  // nor away up the floor: he is asked again every frame, so without a limit he backed over the centre line (measured: 50 over-and-backs a game)
  const rd = Math.hypot(to.x - RIM_LOCAL.x, to.z - RIM_LOCAL.z);
  if (rd > FIVE_OFF.OUT_MAX_M) { to.x = RIM_LOCAL.x + (to.x - RIM_LOCAL.x) / rd * FIVE_OFF.OUT_MAX_M; to.z = RIM_LOCAL.z + (to.z - RIM_LOCAL.z) / rd * FIVE_OFF.OUT_MAX_M; }
  return to;
}
/** Is a swing to `m` safe right now: the 5-on-5 read, to where he will be, at the strict lane. */
export function fiveSwingSafe(v: FiveOffView, m: FiveMate): boolean {
  const at = fiveLeadPoint(v.handler, m, { x: m.vx, z: m.vz }, v.passMps), edge = FIVE_OFF.LINE_MARGIN_M * 0.6;
  if (Math.abs(at.x) > HALF_WIDTH_M - edge || at.z < BASELINE_LOCAL_Z + edge) return false;   // he would catch it on the line
  return fivePassSafe(v.handler, at, v.passMps, v.defenders, FIVE_OFF.SWING_LANE_M);
}
/** Who a swing can go to, in the order he looks: perimeter men who are not smothered; never straight back unless he is the only
 *  one; those who have not had the ball this possession (`had`, by seat) first, then the nearest. */
export function fiveSwingChoices(v: FiveOffView, had: ReadonlySet<number> = new Set()): number[] {
  const ok = v.mates.map((m, i) => ({ i, m })).filter(({ m }) => m.front && m.distToRim >= FIVE_OFF.PERIMETER_M && m.open >= FIVE_OFF.MIN_OPEN_M);
  const fwd = ok.filter(({ i }) => i !== v.from);
  const far = (m: XZ) => Math.hypot(m.x - v.handler.x, m.z - v.handler.z);
  // a man who has not had it this possession comes before one who has (the ball goes ROUND, not back and forth); then the nearer
  return (fwd.length ? fwd : ok).sort((a, b) => (had.has(a.m.id) ? 1 : 0) - (had.has(b.m.id) ? 1 : 0) || far(a.m) - far(b.m)).map(({ i }) => i);
}

/** One team's half-court offence. One object a team; the sim tells it when a possession and a touch begin. */
export class FiveHalfCourt {
  /** Swings thrown this possession, and how many it wants. */
  swings = 0; wanted = 0;
  private t = 0; private first = true; private order: number[] = []; private attacked = false; private had = new Set<number>(); private home: XZ[] = [];

  /** A new possession. `roll` (0–1) draws how many swings it wants. */
  beginPossession(roll: number): void {
    this.swings = 0; this.attacked = false; this.first = true; this.order = []; this.had.clear();
    this.wanted = FIVE_OFF.SWINGS_MIN + Math.min(FIVE_OFF.SWINGS_SPREAD - 1, Math.floor(roll * FIVE_OFF.SWINGS_SPREAD));
  }
  /** A man has the ball and is not shooting. `roll` (0–1) says which of his two nearest choices he looks at first. */
  beginTouch(v: FiveOffView, roll: number): void {
    this.t = 0; this.had.add(v.handlerId); this.home = v.mates.map((m) => ({ x: m.x, z: m.z }));
    const c = fiveSwingChoices(v, this.had);
    this.order = roll < FIVE_OFF.NEAR_P || c.length < 2 ? c : [c[1], c[0], ...c.slice(2)];
  }
  /** Is this possession still moving the ball (false once it has attacked, run out of swings or run short of clock)? */
  moving(shotClock: number): boolean { return !this.attacked && this.swings < this.wanted && shotClock > FIVE_OFF.ATTACK_BY_SEC; }

  step(dt: number, v: FiveOffView): FiveOffStep {
    this.t += dt;
    if (!this.moving(v.shotClock) || !this.order.length) return this.attack();
    const holdFor = this.first ? FIVE_OFF.SET_SEC : FIVE_OFF.HOLD_MIN_SEC;
    if (this.t >= holdFor) {
      // the man he looked at first if he is open; any of the others who has got open, in the order he looks at them
      for (const i of this.order) { const m = v.mates[i]; if (m && fiveSwingSafe(v, m)) { this.swings++; this.first = false; return { act: 'pass', to: i }; } }
      if (this.t >= holdFor + FIVE_OFF.HOLD_MAX_SEC - FIVE_OFF.HOLD_MIN_SEC) return this.attack();
    }
    return { act: 'hold', meet: this.order.filter((i) => v.mates[i]).map((i) => ({ idx: i, to: fiveMeetPoint(v.handler, v.mates[i], v.defenders, this.home[i] ?? null) })) };
  }
  private attack(): FiveOffStep { this.attacked = true; this.first = false; return { act: 'attack' }; }
}
