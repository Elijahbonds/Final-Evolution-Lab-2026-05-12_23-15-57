// FULL COURT — the rules of a full-court game, as one pure state machine (five-on-five slice 1, 2026-12-25). No scene, no clock of
// its own: the caller (a headless sim today, a Babylon mode next) feeds it a frame's dt and what the ball is doing, and tells it the
// events it alone can see (a make, a rim touch, a board, a steal, a ball out). It answers with the whistle.
//
// What it rules on (reference: the public rules of basketball; FIBA Official Basketball Rules article numbers in brackets):
//   · the SHOT CLOCK: 24 s; back to 14 s when the offence rebounds its own shot off the rim [29, 50]
//   · EIGHT SECONDS to bring the ball over the centre line [28]
//   · the BACKCOURT violation ("over and back") once the ball has been brought over [30]
//   · OUT OF BOUNDS, and the throw-in spot [23, 17]
//   · the THROW-IN: five seconds to release it [17]; after a made basket, from behind that end line
//   · the GAME: to a target score, or on a game clock in halves or quarters with overtime on a tie [8]
//   · who has the ball and what state the ball is in: LIVE / DEAD / INBOUND / FREE THROWS / OVER
//   · FOULS (five-on-five foundations, owner 2026-12-25; ./fouls): the count, the bonus from the fifth team foul in a quarter, the
//     foul-out at six, and the FREE THROWS as a ball state — `foul()` rules, `freeThrow(made)` is each shot, a miss of the last one
//     is a live ball for the rebound [34, 41, 43]
//
// NOT here: three seconds, five-second closely guarded, travelling, goaltending, substitutions, timeouts, the alternating-possession
// arrow, technical and unsportsmanlike fouls, a loose-ball foul, a free-throw violation (stepping in early, an air ball).
// core/Ref.ts has several of these for the half court.
//
// core/ShotClock.ts (the 1v1 / 3v3 player's clock) is NOT reused: it is a one-sided, ELITE-only HUD clock keyed on "ours" and a
// possession token, with one length a mode; a 24 / 14 clock for both teams would have meant changing it under 3v3. It is untouched.
//
// EVERY NUMBER HERE IS NEW. THE GAME'S LENGTH IS DECIDED (owner 2026-12-25): four 5-minute quarters, REC_LENGTH below. It is still
// config: a caller may pass another, and the target-score game is kept as an option.
import type { RuleId } from '../../core/Ref';
import { attackEnd, inFrontcourt, isOutOfBounds, type End, type Team, type XZ } from './court';
import { inboundAfterMake, inboundSpotFor, INBOUND_SEC, type InboundSpot } from './inbound';
import { FoulBook, type FoulCall, type FoulKind } from './fouls';

/** The shot clock (s). FIBA art. 29.1.1; the same in every major rule set. */
export const SHOT_CLOCK_SEC = 24;
/** The shot clock after the OFFENCE rebounds a shot that touched the rim (s). FIBA art. 29.2.1 / 50. */
export const SHOT_CLOCK_OFF_REBOUND_SEC = 14;
/** Seconds to bring the ball into the frontcourt. FIBA art. 28.1.1. */
export const BACKCOURT_SEC = 8;
/** Points. */
export const POINTS = Object.freeze({ two: 2, three: 3, freeThrow: 1 });

export type GameLength =
  /** First to `target` (win by `winBy`, capped at `cap` when set): the 1v1 / 3v3 shape, one period, no game clock. */
  | { kind: 'target'; target: number; winBy?: number; cap?: number }
  /** A game clock: `periods` of `periodSec` (2 = halves, 4 = quarters), ends changed at half time, `overtimeSec` periods on a tie. */
  | { kind: 'clock'; periods: 2 | 4; periodSec: number; overtimeSec: number };

/** OVERTIME (owner, decision card 2026-12-26: "2 minutes 30 seconds"). Half a quarter: the same share of the game as the real
 *  rules' five minutes after forty (FIBA art. 8.7). It was the assumed value until the owner chose it. */
export const REC_OVERTIME_SEC = 150;
/** THE GAME (owner 2026-12-25: "Four 5-minute quarters"; 2026-12-26: an overtime of 2 minutes 30 seconds): 20 minutes of clock. */
export const REC_LENGTH: GameLength = { kind: 'clock', periods: 4, periodSec: 300, overtimeSec: REC_OVERTIME_SEC };
/** Slice 1's stand-in from before the owner chose (four 3-minute quarters, a 90-second overtime). NOT the game's length any more:
 *  kept because slice 1's tests and probe name it. The default is REC_LENGTH. */
export const DEFAULT_LENGTH: GameLength = { kind: 'clock', periods: 4, periodSec: 180, overtimeSec: 90 };
/** assumption: the target-score variant's default (first to 21, win by 2, capped at 25). */
export const DEFAULT_TARGET: GameLength = { kind: 'target', target: 21, winBy: 2, cap: 25 };

export interface FullCourtConfig {
  length: GameLength;
  shotClockSec: number;
  offReboundSec: number;
  backcourtSec: number;
  inboundSec: number;
  /** The team with the ball first. assumption: the opening tip is not simulated; a caller draws it (a coin, a real jump later). */
  firstBall: Team;
}
export const DEFAULT_CONFIG: FullCourtConfig = {
  length: REC_LENGTH, shotClockSec: SHOT_CLOCK_SEC, offReboundSec: SHOT_CLOCK_OFF_REBOUND_SEC, backcourtSec: BACKCOURT_SEC,
  inboundSec: INBOUND_SEC, firstBall: 0,
};

export type BallState =
  /** In play. */
  | 'live'
  /** The whistle has gone; nothing counts until `readyInbound` (or free throws). */
  | 'dead'
  /** An inbounder holds it out of bounds: the five-second count runs, the game clock and the shot clock do not. */
  | 'inbound'
  /** At the line: nothing runs. The caller reports each shot with `freeThrow(made)`; a miss of the last one makes the ball live. */
  | 'freeThrows'
  | 'over';

/** What the ball is doing this frame, as the caller sees it. */
export type BallStatus = 'held' | 'pass' | 'shot' | 'loose';

export type Violation = 'shot_clock' | 'eight_seconds' | 'backcourt' | 'out_of_bounds' | 'five_seconds_inbound';
export type Whistle =
  | { t: 'violation'; kind: Violation; by: Team; ballTo: Team; spot: InboundSpot }
  | { t: 'made'; by: Team; points: number; ballTo: Team; spot: InboundSpot }
  /** A foul, counted and ruled. `shots` > 0: free throws for seat `on` of the other team (the state is 'freeThrows'); 0: `ballTo`
   *  throws in at `spot`. `counted`: the points of a basket that went in under the foul (an and-one), already on the score. */
  | { t: 'foul'; rule: RuleId; kind: FoulKind; by: Team; seat: number; on: number; personal: number; teamFouls: number; bonus: boolean; shots: number; counted: number; ballTo: Team; spot: InboundSpot | null }
  /** His sixth: the seat is an AI's from here. */
  | { t: 'foul_out'; team: Team; seat: number }
  /** One free throw. After the last: made → `spot` (the other team throws in, as after any basket); missed → `live` (rebound it). */
  | { t: 'free_throw'; by: Team; seat: number; made: boolean; n: number; of: number; last: boolean; live: boolean; spot: InboundSpot | null }
  | { t: 'period_end'; period: number }
  | { t: 'game_over'; winner: Team | null };

export interface Frame {
  /** The ball's floor point (world). */
  ball: XZ;
  status: BallStatus;
}

export class FullCourtGame {
  readonly cfg: FullCourtConfig;
  state: BallState = 'dead';
  /** The team in control (the offence). During 'inbound' / 'dead': the team that will throw it in. */
  offence: Team;
  score: [number, number] = [0, 0];
  period = 1;
  /** Seconds left in the period ('clock' games; Infinity for a target game). */
  periodLeft: number;
  shotClock: number;
  /** The eight-second count so far (s). */
  backcourtSec = 0;
  /** The five-second throw-in count so far (s). */
  inboundSec = 0;
  /** The ball has been brought into the frontcourt this possession (so going back is a violation). */
  frontcourtEstablished = false;
  /** The pending throw-in. */
  spot: InboundSpot | null = null;
  /** A shot is in the air and has not touched the rim yet. */
  private shotUp = false;
  private rimTouched = false;
  /** How many possessions each team has had (a possession starts at `startPossession`). */
  possessions: [number, number] = [0, 0];
  /** The possession the offence holds was won live (a steal, a defensive board), not from a throw-in: the sim's fast-break read. */
  liveStart = false;
  elapsed = 0;
  /** The foul count: personal by seat, team by quarter, who has fouled out. */
  readonly fouls = new FoulBook();
  /** The trip to the line in progress: who shoots, how many, how many taken and made. */
  ft: { team: Team; seat: number; total: number; taken: number; made: number } | null = null;

  constructor(cfg: Partial<FullCourtConfig> = {}) {
    this.cfg = { ...DEFAULT_CONFIG, ...cfg };
    this.offence = this.cfg.firstBall;
    this.periodLeft = this.cfg.length.kind === 'clock' ? this.cfg.length.periodSec : Infinity;
    this.shotClock = this.cfg.shotClockSec;
  }

  /** How many periods the game has (1 for a target game). */
  get periods(): number { return this.cfg.length.kind === 'clock' ? this.cfg.length.periods : 1; }
  /** The end `team` attacks now (overtime keeps the second half's ends). */
  attackEndOf(team: Team): End { return attackEnd(team, Math.min(this.period, this.periods), this.periods); }
  get defence(): Team { return (1 - this.offence) as Team; }
  get over(): boolean { return this.state === 'over'; }

  // ── starting play ────────────────────────────────────────────────────────────────────────────────────────────────

  /** The opening possession (or a period's): `team` throws in at the centre line's sideline. */
  tipOff(team: Team = this.cfg.firstBall): InboundSpot {
    const spot = inboundSpotFor({ x: 99, z: 0 });
    this.award(team, spot);
    return spot;
  }

  /** The inbounder has the ball out of bounds at the spot: the five-second count starts. */
  readyInbound(): void {
    if (this.state !== 'dead' || !this.spot) return;
    this.state = 'inbound'; this.inboundSec = 0;
  }

  /** The throw-in was touched in bounds by a player of `by`: the ball is live and the clocks run. */
  inboundTouched(by: Team, at: XZ): void {
    if (this.state !== 'inbound') return;
    this.state = 'live'; this.spot = null;
    if (by !== this.offence) { this.startPossession(by, true); return; }
    this.liveStart = false;
    // a throw-in caught in the frontcourt is already "over": no eight-second count, and going back is a violation
    this.frontcourtEstablished = inFrontcourt(this.attackEndOf(by), at);
  }

  // ── the frame ────────────────────────────────────────────────────────────────────────────────────────────────────

  /** One frame. Returns the whistles it blew (usually none). After a whistle the ball is dead: place the throw-in, `readyInbound`. */
  tick(dt: number, f: Frame): Whistle[] {
    const out: Whistle[] = [];
    if (this.state === 'over' || this.state === 'dead' || this.state === 'freeThrows') return out;
    const d = Math.max(0, dt);
    if (this.state === 'inbound') {
      this.inboundSec += d;
      if (this.inboundSec >= this.cfg.inboundSec) out.push(this.violation('five_seconds_inbound', this.offence, this.spot!.at));
      return out;
    }
    // LIVE
    this.elapsed += d;
    if (this.cfg.length.kind === 'clock') {
      this.periodLeft = Math.max(0, this.periodLeft - d);
      // the horn does not kill a shot already in the air: the period ends when it is settled (made / rimTouch+rebound / airball)
      if (this.periodLeft <= 0 && !this.shotUp) { this.endPeriod(out); return out; }
    }
    const controlled = f.status === 'held' || f.status === 'pass';
    if (f.status === 'held' && isOutOfBounds(f.ball)) { out.push(this.violation('out_of_bounds', this.offence, f.ball)); return out; }
    if ((f.status === 'loose' || f.status === 'pass') && isOutOfBounds(f.ball)) { out.push(this.violation('out_of_bounds', this.offence, f.ball)); return out; }
    const end = this.attackEndOf(this.offence);
    const front = inFrontcourt(end, f.ball);
    if (controlled) {
      // EIGHT SECONDS: while the offence controls the ball in its backcourt
      if (!this.frontcourtEstablished) {
        if (front && f.status === 'held') { this.frontcourtEstablished = true; this.backcourtSec = 0; }
        else {
          this.backcourtSec += d;
          if (this.backcourtSec >= this.cfg.backcourtSec) { out.push(this.violation('eight_seconds', this.offence, f.ball)); return out; }
        }
      } else if (!front && f.status === 'held') {
        // OVER AND BACK: brought over, then held by the same team in the backcourt
        out.push(this.violation('backcourt', this.offence, f.ball)); return out;
      }
    }
    // THE SHOT CLOCK runs while the offence controls the ball, and under a shot until it touches the rim
    if (controlled || f.status === 'shot' || f.status === 'loose') {
      if (!(f.status === 'shot' && this.rimTouched)) this.shotClock = Math.max(0, this.shotClock - d);
      // a shot released in time may still go in or hit the rim: the horn waits for it (FIBA art. 29.1.2)
      if (this.shotClock <= 0 && f.status !== 'shot') { out.push(this.violation('shot_clock', this.offence, f.ball)); return out; }
    }
    return out;
  }

  // ── the events only the caller sees ──────────────────────────────────────────────────────────────────────────────

  /** A shot left the shooter's hand. */
  shotReleased(): void { if (this.state === 'live') { this.shotUp = true; this.rimTouched = false; } }
  /** The shot touched the rim: the shot clock is satisfied (it is reset for whoever comes up with the ball). */
  rimTouch(): void { if (this.state === 'live' && this.shotUp) this.rimTouched = true; }

  /** The shot went in. `points` 2 or 3 (1 for a free throw). The other team throws in from behind that end line. */
  made(points: number, side: -1 | 1 = 1): Whistle[] {
    if (this.state !== 'live') return [];
    const by = this.offence, out: Whistle[] = [];
    this.score[by] += points;
    this.shotUp = false; this.rimTouched = false;
    const won = this.winnerNow();
    if (won !== undefined) { this.state = 'over'; out.push({ t: 'made', by, points, ballTo: (1 - by) as Team, spot: inboundAfterMake(this.attackEndOf(by), side) }, { t: 'game_over', winner: won }); return out; }
    const to = (1 - by) as Team;
    const spot = inboundAfterMake(this.attackEndOf(by), side);
    out.push({ t: 'made', by, points, ballTo: to, spot });
    if (this.cfg.length.kind === 'clock' && this.periodLeft <= 0) { this.endPeriod(out); return out; }
    this.award(to, spot);
    return out;
  }

  /** A player of `by` came up with a missed shot (or a loose ball after one). Offence: 14 if the rim was touched, else the clock runs on. */
  rebound(by: Team, at: XZ = { x: 0, z: 0 }): Whistle[] {
    if (this.state !== 'live') return [];
    const out: Whistle[] = [];
    const touched = this.rimTouched;
    this.shotUp = false; this.rimTouched = false;
    if (this.cfg.length.kind === 'clock' && this.periodLeft <= 0) { this.endPeriod(out); return out; }
    if (by !== this.offence) { this.startPossession(by, true); return out; }
    if (touched) this.shotClock = this.cfg.offReboundSec;
    // an air ball the offence recovers: the same clock; if it had run out under the shot, that is the violation
    else if (this.shotClock <= 0) out.push(this.violation('shot_clock', this.offence, at));
    return out;
  }

  /** A defender knocked the ball loose without winning it (a deflection): if the offence gets it back in its backcourt that is NOT
   *  over-and-back (FIBA art. 30.1.2: the violation needs the offence to be the last to touch it in the frontcourt).
   *  assumption: it also starts a fresh eight seconds (the NBA reading; FIBA continues the count). */
  deflectedByDefence(): void { if (this.state === 'live') { this.frontcourtEstablished = false; this.backcourtSec = 0; } }

  /** A live change of possession: a steal, an interception, a loose ball won by the other team. */
  turnover(to: Team): void { if (this.state === 'live' && to !== this.offence) this.startPossession(to, true); }

  /** The ball went out of bounds, last touched by `lastTouch`, at `at`: the other team throws it in. (The frame's own check assumes
   *  the OFFENCE touched it last; call this instead when a defender did.) */
  outOfBounds(lastTouch: Team, at: XZ): Whistle[] {
    if (this.state !== 'live') return [];
    if (lastTouch === this.offence) return [this.violation('out_of_bounds', lastTouch, at)];
    // the defence put it out: the offence keeps it. FIBA art. 29.2.1: the shot clock stays, or goes up to 14 in the frontcourt.
    const spot = inboundSpotFor(at);
    const front = inFrontcourt(this.attackEndOf(this.offence), at);
    const keep = front ? Math.max(this.shotClock, this.cfg.offReboundSec) : this.shotClock;
    this.state = 'dead'; this.spot = spot; this.shotUp = false; this.rimTouched = false; this.shotClock = keep;
    return [{ t: 'violation', kind: 'out_of_bounds', by: lastTouch, ballTo: this.offence, spot }];
  }

  // ── fouls and the line (./fouls) ────────────────────────────────────────────────────────────────────────────────

  /**
   * A FOUL, at `at` (world). Counts it (personal, team this quarter), rules on it and stops play:
   *   · on a shot → free throws for the shooter (2, 3 on a three, 1 if it went in: then `points` count first);
   *   · by the defence, not on a shot → the offence throws it in — or two free throws once the team is in the bonus;
   *   · by the offence (a charge) → the other team's ball, never free throws.
   * A sixth personal foul adds a `foul_out` whistle. Returns [] for a rule that is not a foul, or when the ball is not live.
   */
  foul(call: FoulCall & { at: XZ; points?: number }): Whistle[] {
    if (this.state !== 'live') return [];
    const r = this.fouls.record(call);
    if (!r) return [];
    const out: Whistle[] = [];
    const fouled = (1 - call.by) as Team;
    this.shotUp = false; this.rimTouched = false;
    const counted = r.kind === 'shooting' && call.shot?.made ? Math.max(0, call.points ?? POINTS.two) : 0;
    if (counted) this.score[fouled] += counted;
    const say = (ballTo: Team, spot: InboundSpot | null) => {
      out.push({ t: 'foul', rule: call.rule, kind: r.kind, by: call.by, seat: call.seat, on: call.on, personal: r.personal, teamFouls: r.teamFouls, bonus: r.bonus, shots: r.shots, counted, ballTo, spot });
      if (r.fouledOut) out.push({ t: 'foul_out', team: call.by, seat: call.seat });
    };
    const won = counted ? this.winnerNow() : undefined;
    if (won !== undefined) { say(fouled, null); this.state = 'over'; out.push({ t: 'game_over', winner: won }); return out; }
    if (r.shots > 0) {
      if (this.offence !== fouled) this.startPossession(fouled, false);   // (a foul on a team without the ball: it shoots, so it is the offence)
      this.state = 'freeThrows'; this.spot = null;
      this.ft = { team: fouled, seat: call.on, total: r.shots, taken: 0, made: 0 };
      say(fouled, null);
      return out;
    }
    if (r.kind === 'offensive') { const spot = inboundSpotFor(call.at); this.award(fouled, spot); say(fouled, spot); return out; }
    // the defence fouled and it is not shots: the offence keeps the ball. FIBA art. 29.2.1 / 50: a new 24 in the backcourt; in the
    // frontcourt the clock stays, or goes up to 14.
    const spot = inboundSpotFor(call.at);
    const front = inFrontcourt(this.attackEndOf(this.offence), call.at);
    this.shotClock = front ? Math.max(this.shotClock, this.cfg.offReboundSec) : this.cfg.shotClockSec;
    this.state = 'dead'; this.spot = spot; this.inboundSec = 0;
    say(this.offence, spot);
    return out;
  }

  /**
   * One FREE THROW was taken. A make is one point. After the LAST one: made → the other team throws in from behind that end line,
   * as after any basket; missed → the ball is LIVE off the rim (report who comes up with it with `rebound`).
   * assumption: a missed free throw touches the rim (an air ball, a violation in the real rules, is not built).
   */
  freeThrow(made: boolean): Whistle[] {
    const ft = this.ft;
    if (this.state !== 'freeThrows' || !ft) return [];
    const out: Whistle[] = [];
    ft.taken++;
    if (made) { ft.made++; this.score[ft.team] += POINTS.freeThrow; }
    const last = ft.taken >= ft.total;
    const w: Whistle = { t: 'free_throw', by: ft.team, seat: ft.seat, made, n: ft.taken, of: ft.total, last, live: false, spot: null };
    out.push(w);
    const won = made ? this.winnerNow() : undefined;
    if (won !== undefined) { this.ft = null; this.state = 'over'; out.push({ t: 'game_over', winner: won }); return out; }
    if (!last) return out;
    this.ft = null;
    if (made) {
      const to = (1 - ft.team) as Team;
      const spot = inboundAfterMake(this.attackEndOf(ft.team));
      w.spot = spot;
      if (this.cfg.length.kind === 'clock' && this.periodLeft <= 0) { this.endPeriod(out); return out; }
      this.award(to, spot);
      return out;
    }
    // missed: live off the rim. The shot clock is satisfied (the rim was touched); `rebound` resets it for whoever gets the ball.
    w.live = true;
    this.state = 'live'; this.shotUp = true; this.rimTouched = true;
    return out;
  }

  /** The older hook (slice 1), kept: stop play for free throws the CALLER runs whole; `freeThrowsDone` restarts it. */
  freeThrows(): void { if (this.state === 'live' || this.state === 'dead') this.state = 'freeThrows'; }
  /** The free throws are over: `made` points to `by`, then `ballTo` throws in (or rebounds it, the caller's call next slice). */
  freeThrowsDone(by: Team, points: number, ballTo: Team): Whistle[] {
    if (this.state !== 'freeThrows') return [];
    this.score[by] += points;
    const won = this.winnerNow();
    if (won !== undefined) { this.state = 'over'; return [{ t: 'game_over', winner: won }]; }
    this.award(ballTo, inboundAfterMake(this.attackEndOf(by)));
    return [];
  }

  // ── inside ───────────────────────────────────────────────────────────────────────────────────────────────────────

  private violation(kind: Violation, by: Team, at: XZ): Whistle {
    const to = (1 - by) as Team;
    const spot = inboundSpotFor(at);
    this.award(to, spot);
    return { t: 'violation', kind, by, ballTo: to, spot };
  }

  /** Dead ball, `team` to throw in at `spot`. */
  private award(team: Team, spot: InboundSpot): void {
    this.startPossession(team, false);
    this.state = 'dead'; this.spot = spot; this.shotUp = false; this.rimTouched = false; this.inboundSec = 0;
  }

  private startPossession(team: Team, live: boolean): void {
    this.offence = team;
    this.possessions[team]++;
    this.shotClock = this.cfg.shotClockSec;
    this.backcourtSec = 0;
    this.frontcourtEstablished = false;
    this.shotUp = false; this.rimTouched = false;
    this.liveStart = live;
  }

  /** The winner if the game is decided by the score alone (a target game), `undefined` if not. */
  private winnerNow(): Team | undefined {
    const L = this.cfg.length;
    if (L.kind !== 'target') return undefined;
    const [a, b] = this.score, lead = Math.abs(a - b), top = Math.max(a, b);
    if (L.cap !== undefined && top >= L.cap) return a > b ? 0 : 1;
    if (top >= L.target && lead >= (L.winBy ?? 1)) return a > b ? 0 : 1;
    return undefined;
  }

  private endPeriod(out: Whistle[]): void {
    const L = this.cfg.length;
    if (L.kind !== 'clock') return;
    out.push({ t: 'period_end', period: this.period });
    this.shotUp = false; this.rimTouched = false;
    const regulationDone = this.period >= L.periods;
    if (regulationDone && this.score[0] !== this.score[1]) { this.state = 'over'; out.push({ t: 'game_over', winner: this.score[0] > this.score[1] ? 0 : 1 }); return; }
    this.period++;
    this.periodLeft = regulationDone ? L.overtimeSec : L.periodSec;
    this.fouls.newPeriod(this.period, L.periods);
    // assumption: each period starts with a throw-in at the centre line, the teams taking turns from the first ball (the real game's
    // alternating-possession arrow, without the jump ball that sets it)
    const team = ((this.cfg.firstBall + this.period - 1) % 2) as Team;
    this.startPossession(team, false);
    this.state = 'dead'; this.spot = inboundSpotFor({ x: 99, z: 0 }); this.inboundSec = 0;
  }
}
