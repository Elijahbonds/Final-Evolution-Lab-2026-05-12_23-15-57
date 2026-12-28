// fel-netd — the match room's relay rules, limits and door (netd-redeploy, 2026-12-26). PURE: no sockets, no clock, no `ws`.
//
// Owner decision 2026-12-25 ("The netd redeploy: prepare it; the owner triggers it"): input sent to the host only, per-room socket
// lists, an explicit connection limit, size and rate limits, signed seats. roomServer.ts is the shell that moves the bytes; every
// rule it applies is a function here, tested from the app's suite (tests/net/netd-relay.test.ts) without opening a port — which is
// the only way this checkout can test them at all (the `ws` package is not installed here).
//
// EVERYTHING IS ADDITIVE. A page built before this file sends no `to` on its input and no seat ticket, and is answered exactly as the
// build before this one answered it: its input goes to everyone else in the room, with the ack map, and its unsigned join is let in
// (until the owner sets NETD_SEAT_REQUIRED=1). Every number here is NEW (2026-12-26); none is a feel number.
import type { Room } from './room.js';
import type { SeatClaims } from './ticket.js';

// ── what this build adds to a match room's `welcome` ──────────────────────────────────────────────────────────────────────────────
/** After partyRules ROOM_FEATURES (`br1`), which a test pins: `to1` = an `input` frame with a `to` reaches that peer only;
 *  `seat1` = the room reads a signed seat ticket (`&st=`); `lim1` = the size, rate and capacity limits below are on. */
export const ROOM_FEATURES_2: readonly string[] = ['to1', 'seat1', 'lim1'];

// ── sizes ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** The largest frame the WebSocket server reads at all (`ws` maxPayload; a bigger one closes that socket with 1009). `ws` defaults to
 *  100 MiB. The largest real frames: a ten-body posed world is under 8 KB (tests/five/net-bytes.test.ts holds that bound), a party
 *  frame is capped at 16 000 (partyRules PARTY_FRAME_MAX_BYTES), the battle royale's packed strings at 8 192 characters. 256 KiB is
 *  thirty times the biggest of those, which leaves room for a made game's definition (`mdef`), the one frame whose size the page
 *  that sends it decides. */
export const MAX_PAYLOAD_BYTES = 262_144;
/** Room, peer and mode names on a match room's URL are short ids (`pt-ABC234-x1y2z3a4`, `hAbCdEfGh`, `threevthree`). */
export const ROOM_ID_MAX = 80;
export const PEER_ID_MAX = 40;
export const MODE_ID_MAX = 40;

// ── the per-socket rate limit (match rooms) ───────────────────────────────────────────────────────────────────────────────────────
/**
 * A token bucket per socket, in frames and in bytes.
 *
 * FRAMES. What a page really sends (lib/net/protocol.ts TICK_HZ 30, NetdTransport PING_EVERY_MS 2000):
 *   a page that draws the game   30 input a second + a ping every 2 s                    = 30.5 a second
 *   the page that runs the game  30 world + at most 30 HUD (flushed at the tick) + ping   = 60.5 a second at the very most
 *   the battle royale            30 snapshots or 30 inputs + a `hi` a second + ping       = 31.5 a second
 * So 120 a second is twice the most a real page sends. The burst is 240 because a page that reconnects flushes what it queued while
 * it was down, and that queue is capped at 120 frames (NetdTransport.queue): 120 queued + a second of normal traffic fits.
 *
 * BYTES. The page that runs a ten-player game sends about 92 KB a second (docs/FIVE-ON-FIVE-PLAN.md, from the real encoder); 512 KiB a
 * second is five and a half times that, and the 1 MiB burst lets one maximum-size frame through four times over.
 *
 * Over the limit a frame is DROPPED, not answered (an error frame for each would be the flood). A socket that keeps it up for
 * STRIKES_TO_CLOSE dropped frames in a row is closed: at 120 a second over the limit that is five seconds of flooding.
 */
export const ROOM_RATE = Object.freeze({ burst: 240, perSec: 120 });
export const ROOM_BYTES = Object.freeze({ burst: 1_048_576, perSec: 524_288 });
export const STRIKES_TO_CLOSE = 600;

export type MeterVerdict = 'ok' | 'drop' | 'close';
export interface Meter { frames: number; bytes: number; at: number; strikes: number }
export const freshMeter = (now: number): Meter => ({ frames: ROOM_RATE.burst, bytes: ROOM_BYTES.burst, at: now, strikes: 0 });

/** One frame of `bytes` from this socket at `now` (ms). Refills first. Mutates the meter it is handed, nothing else. */
export function meterTake(m: Meter, bytes: number, now: number): MeterVerdict {
  const dt = Math.max(0, now - m.at) / 1000;
  m.frames = Math.min(ROOM_RATE.burst, m.frames + dt * ROOM_RATE.perSec);
  m.bytes = Math.min(ROOM_BYTES.burst, m.bytes + dt * ROOM_BYTES.perSec);
  m.at = now;
  if (m.frames >= 1 && m.bytes >= bytes) { m.frames -= 1; m.bytes -= bytes; m.strikes = 0; return 'ok'; }
  m.strikes += 1;
  return m.strikes >= STRIKES_TO_CLOSE ? 'close' : 'drop';
}

// ── a slow page ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** A relayed frame is not queued for a socket that already has this much waiting to be sent (`ws` bufferedAmount): a page on a
 *  stalled connection would otherwise grow netd's memory without bound, and a world frame it gets late is worth nothing (the next
 *  one replaces it). 256 KiB is about three seconds of a ten-player game's traffic to one page (90 KB a second). Membership frames
 *  (welcome, peer_join, peer_leave) are always sent. */
export const SEND_BACKLOG_DROP_BYTES = 262_144;

// ── capacity ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** The most WebSockets this instance holds, of every kind (party, match room, pickup queue). Cloud Run counts each open WebSocket as
 *  one concurrent request, and an instance takes at most 1 000 (`--concurrency 1000`, the platform's ceiling); 900 leaves 100 for
 *  health checks and sockets still shaking hands, so netd says "busy" itself instead of Cloud Run answering 429. A player holds two
 *  sockets in a game started from a party (the party's and the match room's): 900 sockets is about 450 people. */
export const DEFAULT_MAX_SOCKETS = 900;
/** The most match rooms in memory. A room outlives its last page by 60 s (room.ts EMPTY_ROOM_TTL_MS), so a page that opens and
 *  abandons rooms could otherwise pile them up; 600 is more rooms than 900 sockets can fill with two people each. */
export const DEFAULT_MAX_ROOMS = 600;
/** The party cap an owner may raise NETD_PARTY_MAX to (the 5-on-5 party's ten, partyRules PARTY_MAX_FIVE). */
export const PARTY_MAX_CEILING = 10;

export interface NetdLimits {
  maxSockets: number;
  maxRooms: number;
  /** NETD_SEAT_REQUIRED=1: a match room lets in only a page with a signed seat ticket. Unset (the first deploy): unsigned joins are
   *  let in exactly as before, because every page built before this file sends none. */
  seatRequired: boolean;
  /** NETD_RATE_OFF=1 turns the per-socket rate limit off (the switch back if it ever drops a real page's frames). */
  rateOn: boolean;
  /** NETD_PARTY_MAX: what a new party holds (6…10; unset = 6, as before). */
  partyMax: number;
}

const intIn = (v: string | undefined, lo: number, hi: number, dflt: number): number => {
  if (v === undefined || v.trim() === '') return dflt;
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.floor(n))) : dflt;
};

/** The limits a netd started with this environment runs under. Unset = the safe first values. */
export function limitsFromEnv(env: Readonly<Record<string, string | undefined>>): NetdLimits {
  return {
    maxSockets: intIn(env.NETD_MAX_SOCKETS, 1, 1000, DEFAULT_MAX_SOCKETS),
    maxRooms: intIn(env.NETD_MAX_ROOMS, 1, 10_000, DEFAULT_MAX_ROOMS),
    seatRequired: env.NETD_SEAT_REQUIRED === '1',
    rateOn: env.NETD_RATE_OFF !== '1',
    partyMax: intIn(env.NETD_PARTY_MAX, 6, PARTY_MAX_CEILING, 6),
  };
}

/** The refusal a new socket gets when the instance is full, in the words its path already speaks (so every page built to date
 *  understands it): a match room's `error`, the party's `p_refused`, the pickup queue's `q_refused`. `sockets` counts the new one. */
export function busyFrame(pathname: string, sockets: number, limits: Pick<NetdLimits, 'maxSockets'>): Record<string, unknown> | null {
  if (sockets <= limits.maxSockets) return null;
  if (pathname === '/party') return { t: 'p_refused', reason: 'busy' };
  if (pathname === '/match') return { t: 'q_refused', reason: 'busy' };
  return { t: 'error', reason: 'busy' };
}

// ── the door: who may join a match room ───────────────────────────────────────────────────────────────────────────────────────────
export type DoorResult = { ok: true; signed: boolean } | { ok: false; reason: 'bad_id' | 'bad_seat' | 'busy' };

export interface DoorArgs {
  roomId: string; peerId: string; mode: string;
  /** The room, when it already exists. */
  room: Pick<Room, 'seated'> | null;
  /** How many rooms exist now. */
  rooms: number;
  /** The seat ticket's claims (ticket.ts readSeat: the signature is good), or null (none sent, forged, no secret configured). */
  seat: SeatClaims | null;
  now: number;
  limits: Pick<NetdLimits, 'maxRooms' | 'seatRequired'>;
}

/**
 * May this page join? Checked BEFORE a room is made, so a refused page costs no memory.
 *   · ids over their length are refused (`bad_id`);
 *   · a ticket that is good for THIS room and THIS peer lets the page in, and the room remembers the peer; the expiry counts only the
 *     first time (a reload or a network switch comes back on the same ticket for as long as the room lives);
 *   · with seats required, anything else is `bad_seat`: no ticket, a ticket for another room or another peer, an expired first join;
 *   · with seats not required (the first deploy), a page with no good ticket is let in unsigned, as before;
 *   · a NEW room past the room cap is `busy`.
 */
export function door(a: DoorArgs): DoorResult {
  if (a.roomId.length > ROOM_ID_MAX || a.peerId.length > PEER_ID_MAX || a.mode.length > MODE_ID_MAX) return { ok: false, reason: 'bad_id' };
  const s = a.seat;
  const mine = !!s && s.room === a.roomId && s.peer === a.peerId;
  const signed = mine && (s!.exp >= a.now || a.room?.seated?.has(a.peerId) === true);
  if (!signed && a.limits.seatRequired) return { ok: false, reason: 'bad_seat' };
  if (!a.room && a.rooms >= a.limits.maxRooms) return { ok: false, reason: 'busy' };
  return { ok: true, signed };
}

// ── per-room socket lists ─────────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * Each room's sockets, by peer. Before this, every broadcast walked EVERY socket on the server and compared room ids: with 900
 * sockets and 30 frames a second from each of them that is 24 million comparisons a second to deliver a few thousand frames.
 */
export class RoomSockets<S> {
  private rooms = new Map<string, Map<string, S>>();
  private n = 0;
  /** Put `peer`'s socket in `room`. Returns the socket it replaced, if any (a page that came back before its old socket closed). */
  add(room: string, peer: string, s: S): S | undefined {
    let m = this.rooms.get(room);
    if (!m) { m = new Map(); this.rooms.set(room, m); }
    const old = m.get(peer);
    if (old === undefined) this.n++;
    m.set(peer, s);
    return old;
  }
  /** Take `peer` out of `room`, but only if the socket there is `s` (an old socket closing must not remove the one that replaced it). */
  remove(room: string, peer: string, s: S): boolean {
    const m = this.rooms.get(room);
    if (!m || m.get(peer) !== s) return false;
    m.delete(peer); this.n--;
    if (!m.size) this.rooms.delete(room);
    return true;
  }
  get(room: string, peer: string): S | undefined { return this.rooms.get(room)?.get(peer); }
  /** The room's sockets (empty when there are none). */
  of(room: string): ReadonlyMap<string, S> { return this.rooms.get(room) ?? (EMPTY as ReadonlyMap<string, S>); }
  get size(): number { return this.n; }
}
const EMPTY: ReadonlyMap<string, unknown> = new Map<string, unknown>();

// ── the relay ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface RelayPlan {
  /** The one peer this frame is for, or null: everyone else in the room. */
  to: string | null;
  /** The frame as sent, stringified ONCE (the same text goes to every recipient). */
  payload: string;
}

/**
 * What netd does with a frame from `from` (after `ping`, which the shell answers itself).
 *   · the sender is stamped server-side (`from`), so a client cannot say it is somebody else, and the server's clock is added;
 *   · `br` (the battle royale) and `input` frames that carry a string `to` go to THAT peer only, and carry no ack map. A page's
 *     buttons are for the page that runs the game; before this every page in a 3v3 heard the other four's 30 inputs a second and
 *     threw them away (NetSession.receive ignores `input` unless it is the authority);
 *   · everything else, and an `input` WITHOUT `to` (every page built before this file), goes to everyone else with the ack map,
 *     byte for byte as before.
 * `ack` is called only when the map is needed.
 */
export function planRelay(msg: Record<string, unknown>, from: string, serverTime: number, ack: () => Record<string, number>): RelayPlan {
  const addressed = typeof msg.to === 'string' && (msg.t === 'br' || msg.t === 'input');
  if (msg.t === 'br' || addressed) return { to: addressed ? (msg.to as string) : null, payload: JSON.stringify({ ...msg, from, serverTime }) };
  return { to: null, payload: JSON.stringify({ ...msg, from, serverTime, ack: ack() }) };
}
