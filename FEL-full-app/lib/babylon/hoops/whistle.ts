// lane/rig-bar-whistle, 2026-12-25: THE WHISTLE STOPS THE PLAY. A call that hands the ball over is carried out a moment after the whistle
// (0.6 to 0.9 s, so the call can be read). Until now nothing else stopped: after a charge the ball handler could still jump, and the ball
// left his hands while he hung on the rim. The rule, for both teams:
//   from the whistle to the hand-over no shot and no dunk starts;
//   whoever is already in the air comes down first, and the basket of the team that was called does not count.
// `hoops.whistleStopsPlay` 1 ships; 0 = as before.
// AND A BASKET ENDS THE PLAY (2026-12-25). Between a counted basket and the check-up (0.7 to 1.6 s) the possession is still the scorer's, and
// the referee went on calling: in 3v3 three seconds ran out under the ring a quarter of a second after the layup had dropped (measured, and
// older than the whistle rule). The other calls (charge, reach-in, hand check, out of bounds) can be reached in the same gap by the code; none
// was seen in play. From the basket to the check-up nothing is called, on either team.
// `hoops.noCallAfterBasket` 1 ships; 0 = as before.
import { feel } from '../../feel-panel/feel';

/** The switch's shipped value: hoops.whistleStopsPlay. */
export const WHISTLE_STOPS_PLAY = 1;
export const whistleOn = (): boolean => feel('hoops.whistleStopsPlay', WHISTLE_STOPS_PLAY) >= 0.5;
export const NO_CALL_AFTER_BASKET = 1;
export const basketEndsPlay = (): boolean => feel('hoops.noCallAfterBasket', NO_CALL_AFTER_BASKET) >= 0.5;
export type Side = 'me' | 'foe';
/** The longest a hand-over waits for a body to come down, ms: a hang, its fall and a high arc fit; nothing can hold a possession for good. */
export const AIR_WAIT_MS = 3000;
export const AIR_STEP_MS = 50;

/** One possession's call. It belongs to the possession it was blown in (the mode's token), so the hand-over clears it by itself. */
export class Whistle {
  private token = -1;
  private against: Side | null = null;
  private scoredIn = -1;
  constructor(private readonly possession: () => number, private readonly on: () => boolean = whistleOn, private readonly basketOn: () => boolean = basketEndsPlay) {}
  /** A basket has counted in this possession. */
  basket(): void { this.scoredIn = this.possession(); }
  /** Between a counted basket and the check-up: nothing is called. */
  get scored(): boolean { return this.scoredIn === this.possession() && this.basketOn(); }
  /** `against`: the team that was called. A second whistle in the same dead ball changes nothing. */
  blow(against: Side): void { if (!this.on() || this.dead) return; this.token = this.possession(); this.against = against; }
  /** Between a whistle and its hand-over: nothing starts. */
  get dead(): boolean { return this.token === this.possession(); }
  /** A basket by this team does not count. The team that was fouled keeps a shot it already had in the air. */
  waves(by: Side): boolean { return this.dead && this.against === by; }
  /** The hand-over: `ms` after the whistle, and not before everyone is down. `later` is the mode's own clock. */
  handOver(ms: number, against: Side, later: (ms: number, fn: () => void) => void, inAir: () => boolean, go: () => void): void {
    this.blow(against); let waited = 0;
    const step = (): void => { if (this.dead && waited < AIR_WAIT_MS && inAir()) { waited += AIR_STEP_MS; later(AIR_STEP_MS, step); } else go(); };
    later(ms, step);
  }
}
