// lib/party/social/together.ts — "Together" on the page (lane/city-c10; WORLD-LOCATIONS-SPEC §6 phase 10): the party's city presence,
// the Watch seat and the made-game room, over the party's own connection (client.ts `tap` and `send`). Nothing of it runs unless the
// city asks (the `city.presence` knob, lib/adventure/city/cityPresence.ts), and then only with a party server that speaks it:
//
//   OLD SERVERS, QUIETLY SOLO. A pre-party netd: the party is 'outdated', nothing is sent. A party server without `city1` / `made1` in
//   its p_welcome features: nothing of that feature is sent. A server that answers one of these frames `p_error unknown_message`
//   anyway (a features list that lied): that feature is off for this connection. In every case the city is the solo city, no notice.
//
// Nothing is stored: the friends' places live in this object's memory and are dropped a few seconds after their last frame.

import type { PartyState } from './state';
import { cleanLook, cleanPlace, type CityAct, type CityLook, type CityPlace, type AirWay } from '@/server/netd/src/togetherRules';

/** The party client's part this uses (PartyClient; a fake in the tests). */
export interface TogetherHost {
  getState(): PartyState;
  subscribe(fn: () => void): () => void;
  send(msg: Record<string, unknown>): boolean;
  supports(feature: string): boolean;
  tap(fn: (f: Record<string, unknown>) => void): () => void;
  blockedPubs(): Set<string>;
}

/** A friend in the city, as drawn. `at` is this page's clock at their last frame. */
export interface Remote extends CityPlace { peer: string; name: string; at: number }
/** The party's game in play, as a receive-only seat. */
export interface WatchOffer { id: string; mode: string; title: string; path: string; room: string; playing: string[]; peer: string;
  /** netd-redeploy (signed seats): the watcher seat's ticket, from a server that signs them. */
  st?: string }
/** The party's made-game room. */
export interface MadeView { id: string; def: string; ver: number; room: string; players: Array<{ peer: string; seat: string }>; max: number;
  /** netd-redeploy (signed seats): THIS member's own tickets for the room, from a server that signs them: `st` for its seat, `watch` for
   *  a receive-only one. */
  st?: string; watch?: { peer: string; st: string } }

/** A friend's figure is dropped this long after their last frame (ms): they send one a second at rest. [TUNE] */
export const REMOTE_STALE_MS = 4000;
/** This page sends its place at most every SEND_MOVING_MS while it changes, and every SEND_REST_MS at rest (ms). [TUNE] */
export const SEND_MOVING_MS = 100;
export const SEND_REST_MS = 1000;
/** The look's colours ride along at most this often (a friend who walks in later sees them within this). [TUNE] */
export const SEND_LOOK_MS = 5000;
/** How long an ask for the Watch seat waits for its answer (ms). */
export const WATCH_WAIT_MS = 2500;

const live = (s: PartyState): boolean => s.status === 'live';

export class Together {
  private remotes = new Map<string, Remote>();
  private refused = new Set<string>();
  private last: { x: number; z: number; yaw: number; act: CityAct; air?: AirWay; y?: number; at: number; lookAt: number } | null = null;
  private inCity = false;
  private madeNow: MadeView | null = null;
  private watchWait: { resolve: (o: WatchOffer | null) => void; timer: ReturnType<typeof setTimeout> } | null = null;
  private stops: Array<() => void> = [];
  private readonly listeners = new Set<() => void>();
  private version = 0;

  constructor(private host: TogetherHost, private now: () => number = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())) {
    this.stops.push(host.tap((f) => this.onFrame(f)));
    // the party ended or changed: nobody who left is drawn, and a new connection says again where this page is
    this.stops.push(host.subscribe(() => this.onState()));
  }

  /** A React-style store of the made room and the roster (useSyncExternalStore); the figures are read each frame instead. */
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  getVersion = (): number => this.version;
  private changed(): void { this.version++; this.listeners.forEach((fn) => fn()); }

  /** Does the party server speak this feature on this connection (and has it not refused it)? */
  available(feature: 'city1' | 'made1' = 'city1'): boolean {
    const s = this.host.getState();
    return live(s) && this.host.supports(feature) && !this.refused.has(feature);
  }

  /**
   * This page's place in the city, sent when it changed (at most every SEND_MOVING_MS) or as a heartbeat (SEND_REST_MS); the look's
   * colours at most every SEND_LOOK_MS (netd drops a teen's anyway; a teen's page sends none: pass null). False when nothing was sent.
   */
  publish(place: { x: number; z: number; yaw: number; act: CityAct; air?: AirWay; y?: number }, look: CityLook | null): boolean {
    if (!this.available('city1')) return false;
    const t = this.now(), L = this.last;
    const moved = !L || Math.hypot(place.x - L.x, place.z - L.z) > 0.05 || Math.abs(place.yaw - L.yaw) > 0.05 || place.act !== L.act || place.air !== L.air || Math.abs((place.y ?? 0) - (L.y ?? 0)) > 0.05;
    if (L && !(moved && t - L.at >= SEND_MOVING_MS) && t - L.at < SEND_REST_MS) return false;
    const withLook = !!look && (!L || t - L.lookAt >= SEND_LOOK_MS);
    const msg: Record<string, unknown> = { t: 'p_city', on: true, x: place.x, z: place.z, yaw: place.yaw, act: place.act };
    if (place.air) { msg.air = place.air; msg.y = place.y; }   // lane/travel: friends in the air
    if (withLook) msg.look = look;
    if (!this.host.send(msg)) return false;
    this.inCity = true;
    this.last = { ...place, at: t, lookAt: withLook ? t : (L?.lookAt ?? -Infinity) };
    return true;
  }

  /** This page left the city (a room, a game, the page closing): friends drop its figure now. */
  leaveCity(): void {
    if (this.inCity && this.available('city1')) this.host.send({ t: 'p_city', on: false });
    this.inCity = false; this.last = null;
  }

  /** The friends in the city now: still in the party and connected, not blocked, heard from within REMOTE_STALE_MS. */
  list(): Remote[] {
    const s = this.host.getState(), t = this.now(), blocked = this.host.blockedPubs();
    const members = new Map(s.members.map((m) => [m.peer, m]));
    const out: Remote[] = [];
    for (const [peer, r] of this.remotes) {
      const m = members.get(peer);
      if (!m || t - r.at > REMOTE_STALE_MS) { this.remotes.delete(peer); continue; }
      if (!m.connected || peer === s.you || (m.pub && blocked.has(m.pub))) continue;
      out.push({ ...r, name: m.name });
    }
    return out;
  }

  /** "Watch": the party's game in play as a receive-only seat, or null (none in play, or a server without `city1`). */
  askWatch(): Promise<WatchOffer | null> {
    if (!this.available('city1')) return Promise.resolve(null);
    if (this.watchWait) { clearTimeout(this.watchWait.timer); this.watchWait.resolve(null); this.watchWait = null; }
    return new Promise((resolve) => {
      const timer = setTimeout(() => { if (this.watchWait?.resolve === resolve) this.watchWait = null; resolve(null); }, WATCH_WAIT_MS);
      this.watchWait = { resolve, timer };
      if (!this.host.send({ t: 'p_watch' })) { clearTimeout(timer); this.watchWait = null; resolve(null); }
    });
  }

  /** The party's made-game room (§4e Stage B), or null. */
  made(): MadeView | null { return this.madeNow; }
  /** Join (or open) the party's room for this made game at this version. False when the server does not speak `made1`. */
  joinMade(def: string, ver: number): boolean { return this.available('made1') && this.host.send({ t: 'p_made', def, ver }); }
  leaveMade(): boolean { return this.available('made1') && this.host.send({ t: 'p_made', leave: true }); }

  /** A Together frame from the party connection (client.ts tap; the tests hand them in directly). */
  onFrame(f: Record<string, unknown>): void {
    const t = f.t;
    if (t === 'p_error') {
      // an older server: the feature is off for this connection, quietly
      if (f.got === 'p_city' || f.got === 'p_watch') {
        this.refused.add('city1'); this.remotes.clear(); this.inCity = false;
        if (this.watchWait) { clearTimeout(this.watchWait.timer); this.watchWait.resolve(null); this.watchWait = null; }
      }
      if (f.got === 'p_made') this.refused.add('made1');
      this.changed();
      return;
    }
    if (t === 'p_city') {
      const from = typeof f.from === 'string' ? f.from.slice(0, 24) : '';
      const place = cleanPlace(f, true);   // the server already cleaned it; checked again (a client never trusts the wire)
      if (!from || !place) return;
      const prev = this.remotes.get(from);
      const look = place.look ?? prev?.look;   // a look rides along now and then: keep the last one heard
      this.remotes.set(from, { ...place, ...(look ? { look } : {}), peer: from, name: prev?.name ?? '', at: this.now() });
      if (!prev) this.changed();
      return;
    }
    if (t === 'p_city_gone') {
      if (typeof f.from === 'string' && this.remotes.delete(f.from)) this.changed();
      return;
    }
    if (t === 'p_watch') {
      const w = this.watchWait;
      if (!w) return;
      this.watchWait = null; clearTimeout(w.timer);
      w.resolve(readWatch(f));
      return;
    }
    if (t === 'p_made') {
      const made = readMade(f.made), was = this.madeNow;
      // netd-redeploy: this member's own tickets ride beside the room; a frame without them (a member left) keeps the ones already held
      if (made) {
        const w = (f.watch ?? null) as { peer?: unknown; st?: unknown } | null;
        const st = seatTicket(f.st) || (was && was.id === made.id && was.players.some((p) => p.peer === this.host.getState().you) ? was.st ?? '' : '');
        const watch = w && /^w[A-Za-z0-9_-]{1,23}$/.test(String(w.peer)) && seatTicket(w.st) ? { peer: String(w.peer), st: seatTicket(w.st) } : was && was.id === made.id ? was.watch : undefined;
        if (st) made.st = st;
        if (watch) made.watch = watch;
      }
      this.madeNow = made; this.changed();
    }
  }

  private onState(): void {
    const s = this.host.getState();
    if (live(s)) return;
    // the party is gone or reconnecting: nobody is drawn; the next live connection is told this page's place again
    if (this.remotes.size || this.madeNow) { this.remotes.clear(); this.madeNow = null; this.changed(); }
    this.last = null; this.inCity = false;
    if (s.status !== 'reconnecting') this.refused.clear();
  }

  dispose(): void {
    this.leaveCity();
    this.stops.forEach((f) => f()); this.stops = [];
    if (this.watchWait) { clearTimeout(this.watchWait.timer); this.watchWait.resolve(null); this.watchWait = null; }
    this.remotes.clear(); this.listeners.clear();
  }
}

/** A seat ticket as it arrives: base64url text and one dot, or ''. */
const seatTicket = (v: unknown): string => (typeof v === 'string' && v.length <= 1024 && /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(v) ? v : '');

/** A p_watch answer, checked (null: none in play, or malformed). The path must be a game's page; the peer a watcher's (`w…`). */
export function readWatch(f: Record<string, unknown>): WatchOffer | null {
  if (f.none === true) return null;
  const s = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
  const o = { id: s(f.id, 32), mode: s(f.mode, 32), title: s(f.title, 40), path: s(f.path, 64), room: s(f.room, 80), playing: Array.isArray(f.playing) ? f.playing.filter((x): x is string => typeof x === 'string').slice(0, 6) : [], peer: s(f.peer, 24) };
  if (!/^\/play\/[a-z0-9-]+$/.test(o.path) || !o.room || !/^w[A-Za-z0-9_-]+$/.test(o.peer)) return null;
  return seatTicket(f.st) ? { ...o, st: seatTicket(f.st) } : o;
}

/** A p_made room, checked (null: none). */
export function readMade(m: unknown): MadeView | null {
  if (!m || typeof m !== 'object') return null;
  const o = m as Record<string, unknown>;
  if (typeof o.def !== 'string' || typeof o.ver !== 'number' || typeof o.room !== 'string' || typeof o.id !== 'string') return null;
  const players = Array.isArray(o.players) ? o.players.flatMap((p) => {
    const q = p as { peer?: unknown; seat?: unknown } | null;
    return q && typeof q.peer === 'string' && typeof q.seat === 'string' ? [{ peer: q.peer.slice(0, 24), seat: q.seat.slice(0, 24) }] : [];
  }).slice(0, 6) : [];
  return { id: o.id.slice(0, 32), def: o.def.slice(0, 64), ver: o.ver, room: o.room.slice(0, 80), players, max: typeof o.max === 'number' ? o.max : 6 };
}

/** A look as this page sends it (adults only: the hero's palette; a teen's or a lookLocal player's page passes null). */
export const lookFrom = (raw: unknown): CityLook | null => cleanLook(raw);
