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
//   · who has the ball and what state the ball is in: LIVE / DEAD / INBOUND / FREE THROWS (a hook: fouls are not built) / OVER
//
// NOT here (slice 1): fouls and the team-foul bonus, free throws themselves, three seconds, five-second closely guarded, travelling,
// goaltending, substitutions, timeouts, the alternating-possession arrow. core/Ref.ts has several of these for the half court.
//
// core/ShotClock.ts (the 1v1 / 3v3 player's clock) is NOT reused: it is a one-sided, ELITE-only HUD clock keyed on "ours" and a
// possession token, with one length a mode; a 24 / 14 clock for both teams would have meant changing it under 3v3. It is untouched.
//
// EVERY NUMBER HERE IS NEW. The game's lengths are UNDECIDED (docs/OWNER-DECISIONS.md, "Not decided: game length"): they are config,
// and the defaults are marked `assumption:`.
import { attackEnd, inFrontcourt, isOutOfBounds, type End, type Team, type XZ } from './court';
import { inboundAfterMake, inboundSpotFor, INBOUND_SEC, type InboundSpot } from './inbound';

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

/** assumption: a pickup game to 21 by ones-and-twos is NOT what this is; the default is a short timed game — four 3-minute quarters,
 *  a 90-second overtime — so a full game is ~12 minutes of clock. The owner has not decided the length; change it here or pass your own. */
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
  length: DEFAULT_LENGTH, shotClockSec: SHOT_CLOCK_SEC, offReboundSec: SHOT_CLOCK_OFF_REBOUND_SEC, backcourtSec: BACKCOURT_SEC,
  inboundSec: INBOUND_SEC, firstBall: 0,
};

export type BallState =
  /** In play. */
  | 'live'
  /** The whistle has gone; nothing counts until `readyInbound` (or free throws). */
  | 'dead'
  /** An inbounder holds it out of bounds: the five-second count runs, the game clock and the shot clock do not. */
  | 'inbound'
  /** A hook for the next slice: the caller runs the free throws and says when they are done. */
  | 'freeThrows'
  | 'over';

/** What the ball is doing this frame, as the caller sees it. */
export type BallStatus = 'held' | 'pass' | 'shot' | 'loose';

export type Violation = 'shot_clock' | 'eight_seconds' | 'backcourt' | 'out_of_bounds' | 'five_seconds_inbound';
export type Whistle =
  | { t: 'violation'; kind: Violation; by: Team; ballTo: Team; spot: InboundSpot }
  | { t: 'made'; by: Team; points: number; ballTo: Team; spot: InboundSpot }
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

  /** HOOK (fouls are the next slice): stop play for `n` free throws by `shooter`'s team; `freeThrowsDone` restarts it. */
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
    // assumption: each period starts with a throw-in at the centre line, the teams taking turns from the first ball (the real game's
    // alternating-possession arrow, without the jump ball that sets it)
    const team = ((this.cfg.firstBall + this.period - 1) % 2) as Team;
    this.startPossession(team, false);
    this.state = 'dead'; this.spot = inboundSpotFor({ x: 99, z: 0 }); this.inboundSec = 0;
  }
}
