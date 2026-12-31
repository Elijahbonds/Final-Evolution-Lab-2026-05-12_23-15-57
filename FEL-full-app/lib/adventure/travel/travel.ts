/**
 * ONE BUTTON BETWEEN THE WAYS OF MOVING (lane/travel; docs/TRAVEL-PLAN.md section 2). Pure: no Babylon, no DOM.
 *
 * The movement sim does the moving (`flow`, adventure/movement) and the city's ride view does the board (cityVehicles.rideUi). This is the
 * thin rule between them, and it keeps no copy of either: the way you travel is read from the body and the ride each time.
 *
 *   the travel button (D-pad down, key 2, the touch deck's X; the city used it for nothing)
 *       on foot       the board comes out under you, on the ground or in the air, at the speed you have
 *       on a ride     you step off and run on
 *       by the plane  you get in; in it, you get out: running on, or flying on your own if it is in the air
 *       flying        the board is ready: you touch down rolling (press again: you touch down running)
 *   with `travel.whistle`, off the ground the button is the whistle instead: your partner comes, comes under you, lets you off (./wing)
 *   jump, then jump   flying. Jump held climbs, L1 / Q / the deck's Y lets down, dash held cruises
 *
 * Taking off puts the board or the bike away. Nothing here stops, warps or changes a speed.
 */
import type { AdventureActor, MoveInput } from '@/lib/babylon/adventure/contracts';
import type { Ride, RideState } from '@/lib/adventure/city/cityVehicles';
import type { Wing } from './wing';

export type Way = 'foot' | Exclude<Ride, 'none'> | 'fly' | 'plane' | 'partner';
export interface TravelState { on: boolean; way: Way; /** in the air on foot or on the board: the next jump press flies */ air: boolean; /** the board can come out here */ board: boolean; /** flying with the board ready for the landing */ ready: boolean; /** the plane: close enough to get in, or in it and letting down where it cannot land ('edge' the sea or a hill, 'short' too little room) */ plane: 'near' | 'edge' | 'short' | null; /** the partner: comes to a whistle, here and ready to carry you, or null (the knob off, or on the ground) */ wing: 'call' | 'here' | null; /** lane/switch-on-world: what the traversal kit's buttons do now (absent: no kit) */ kit?: { hook: boolean; wall: boolean; charge: boolean; superJump: boolean } | null }
export const NO_TRAVEL: TravelState = Object.freeze({ on: false, way: 'foot', air: false, board: false, ready: false, plane: null, wing: null });

/** The page's store (the city's rideUi pattern): the mode writes it, the page's deck and chips read it. */
const sameKit = (a: TravelState['kit'], b: TravelState['kit']): boolean => a === b || (!!a && !!b && a.hook === b.hook && a.wall === b.wall && a.charge === b.charge && a.superJump === b.superJump);
class TravelUi {
  private state: TravelState = NO_TRAVEL;
  private readonly listeners = new Set<() => void>();
  getSnapshot = (): TravelState => this.state;
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  set(s: TravelState): void {
    const o = this.state;
    if (o.on === s.on && o.way === s.way && o.air === s.air && o.board === s.board && o.ready === s.ready && o.plane === s.plane && o.wing === s.wing && sameKit(o.kit, s.kit)) return;
    this.state = s; this.listeners.forEach((fn) => fn());
  }
  reset(): void { this.set(NO_TRAVEL); }
}
export const travelUi = new TravelUi();

/** The ride, as much of it as travel needs (cityVehicles.rideUi), or null where there is none (the coast). */
export interface RidePort { getSnapshot(): Pick<RideState, 'ride' | 'boardOk'>; request(r: Ride): void }

/** The plane, as much of it as the button needs (./plane). */
export interface PlanePort { readonly flown: boolean; readonly refused: 'edge' | 'short' | null; near(p: AdventureActor['pos']): boolean; getIn(): void; getOut(): void }

/** How often the page asks what the hook could reach (s). */
const KIT_SAYS_SEC = 0.12;

export class Travel {
  private ready = false;
  private plane: PlanePort | null = null;
  private wing: Wing | null = null;
  constructor(private readonly me: () => Pick<AdventureActor, 'state' | 'grounded' | 'pos' | 'vel' | 'facingYaw' | 'wantsFlight'>, private readonly ride: RidePort | null, private readonly ui: Pick<TravelUi, 'set' | 'reset'> = travelUi) {}

  private kit: { hook(): void; says(): NonNullable<TravelState['kit']> } | null = null;
  private said: TravelState['kit'] = null; private saidIn = 0;
  /** lane/switch-on-world: the traversal kit, when one is mounted. */
  useKit(k: { hook(): void; says(): NonNullable<TravelState['kit']> } | null): void { this.kit = k; }

  usePlane(p: PlanePort | null): void { this.plane = p; }

  useWing(w: Wing | null): void { this.wing = w; }

  /** Told when the button calls your partner to you (the body's whistle). */
  called: (() => void) | null = null;

  /** A place where no board comes out (the garden): the button is not offered there, and does nothing. */
  boardless = false;

  /** Each sim step, after the place has cleared the presses it does not use: `raw` is the input before that. */
  input(out: MoveInput, raw: { fuse: boolean; descendHeld: boolean; lock?: boolean }): void {
    out.descendHeld = raw.descendHeld;   // the mapper only says it in flight
    if (raw.fuse) this.press();
    if (raw.lock && !this.plane?.flown && !this.boardless) this.kit?.hook();   // R1 is the hook's alone here: it never locks on in the hub or on the Coast
  }

  press(): void {
    const p = this.plane, on = this.me();
    if (p?.flown) { p.getOut(); return; }
    if (p && on.state !== 'flight' && p.near(on.pos)) { if (this.ride && this.ride.getSnapshot().ride !== 'none') this.ride.request('none'); p.getIn(); return; }
    const w = this.wing;
    if (w && (w.carrying || (!on.grounded && (this.ride?.getSnapshot().ride ?? 'none') === 'none'))) {
      if (!w.here || w.mode === 'leaving') this.called?.();
      w.whistle(on);
      if (!on.grounded && on.state === 'air') on.wantsFlight = true;   // falling: you are flying while it comes (the sim takes off by itself)
      return;
    }
    if (!this.ride || this.boardless) return;
    const r = this.ride.getSnapshot();
    if (this.me().state === 'flight') this.ready = !this.ready;
    else if (r.ride !== 'none') this.ride.request('none');
    else if (r.boardOk) this.ride.request('board');
  }

  /** Each drawn frame, before the ride's own. */
  frame(dt = 0): void {
    const me = this.me(), w = this.wing;
    if (this.plane?.flown || this.ride?.getSnapshot().ride === 'board') w?.sendAway();
    w?.step(me, dt);
    const r = this.ride?.getSnapshot() ?? { ride: 'none' as const, boardOk: false };
    const p = this.plane, inPlane = !!p?.flown, flying = me.state === 'flight';
    if ((flying || inPlane) && r.ride !== 'none') this.ride!.request('none');
    if (this.boardless) this.ready = false;
    if (this.ready && me.grounded) { this.ready = false; if (r.boardOk) this.ride!.request('board'); }
    if (this.kit && (this.saidIn -= dt) <= 0) { this.saidIn = KIT_SAYS_SEC; this.said = flying || inPlane || w?.carrying || this.boardless ? null : this.kit.says(); }
    this.ui.set({ on: true, way: inPlane ? 'plane' : w?.carrying ? 'partner' : flying ? 'fly' : r.ride === 'none' ? 'foot' : r.ride, air: me.state === 'air', board: !!this.ride && !this.boardless && !inPlane && (flying || r.boardOk), ready: this.ready, plane: inPlane ? p!.refused : p && !flying && p.near(me.pos) ? 'near' : null, wing: !w || inPlane || (me.grounded && !w.carrying) ? null : w.mode === 'away' || w.mode === 'leaving' ? 'call' : 'here', ...(this.kit ? { kit: this.said } : {}) });
  }

  dispose(): void { this.ready = false; this.ui.reset(); }
}
