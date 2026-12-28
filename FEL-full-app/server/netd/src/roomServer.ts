// fel-netd — the match room's socket shell (netd-redeploy, 2026-12-26). Moves bytes for room.ts and relay.ts, and owns nothing else.
//
// This is what index.ts did inline until now, moved here so it can be driven by a test with stand-in sockets (the app's suite has no
// `ws`; like quickServer.ts, the socket is described structurally). What changed on the way, all of it additive (relay.ts says why):
//   · each room keeps its own socket list (a broadcast no longer walks every socket on the server), and a frame is stringified once;
//   · an `input` frame with a `to` goes to that peer only;
//   · a per-socket rate limit, a cap on rooms, a bound on what is queued for a slow page;
//   · a signed seat ticket (`&st=`) is read at the door; unsigned joins are still let in unless NETD_SEAT_REQUIRED=1;
//   · an old socket closing after its page has already come back no longer takes the page's new place away.
// A page built before this file is answered exactly as before.
import {
  createRoom, join, leave, touch, reap, isCollectable, tickAt, ackMap, type Room,
} from './room.js';
import { ROOM_FEATURES, FIVE_FEATURE } from './partyRules.js';
import { readSeat } from './ticket.js';
import {
  RoomSockets, door, planRelay, meterTake, freshMeter, ROOM_FEATURES_2, SEND_BACKLOG_DROP_BYTES, type NetdLimits, type Meter,
} from './relay.js';

/** The part of a `ws` socket this needs. */
export interface RoomSocket {
  readyState: number;
  /** Bytes queued and not yet sent (`ws`); absent on a stand-in. */
  bufferedAmount?: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  on(event: 'message', fn: (raw: unknown) => void): unknown;
  on(event: 'close' | 'error', fn: () => void): unknown;
}
const OPEN = 1;   // WebSocket.OPEN

export interface RoomServerOptions {
  now(): number;
  tickMs: number;
  /** NETD_FIVE_ON=1 (the owner's switch; read at every join). */
  fiveOn(): boolean;
  /** PARTY_TICKET_SECRET, or undefined. */
  secret(): string | undefined;
  limits(): NetdLimits;
}

export interface RoomHealth {
  rooms: number; peers: number;
  /** What the door and the limits are set to, and what they have turned away or dropped since this instance started. */
  room: { features: string[]; seats: 'required' | 'open'; maxRooms: number; maxSockets: number; rate: 'on' | 'off'; refused: Record<string, number>; dropped: { rate: number; backlog: number }; closedForFlooding: number };
}

export class RoomServer {
  readonly rooms = new Map<string, Room>();
  readonly socks = new RoomSockets<RoomSocket>();
  private refused: Record<string, number> = {};
  private dropped = { rate: 0, backlog: 0 };
  private flooded = 0;

  constructor(private o: RoomServerOptions) {}

  private features(): string[] {
    return [...ROOM_FEATURES, ...(this.o.fiveOn() ? [FIVE_FEATURE] : []), ...ROOM_FEATURES_2];
  }

  /** A membership frame: always sent. */
  private tell(ws: RoomSocket, msg: unknown): void {
    if (ws.readyState === OPEN) ws.send(JSON.stringify(msg));
  }
  /** A relayed frame, already text: not queued behind a backlog. */
  private pass(ws: RoomSocket, payload: string): void {
    if (ws.readyState !== OPEN) return;
    if ((ws.bufferedAmount ?? 0) > SEND_BACKLOG_DROP_BYTES) { this.dropped.backlog++; return; }
    ws.send(payload);
  }
  private tellRoom(roomId: string, msg: unknown, except?: RoomSocket): void {
    const text = JSON.stringify(msg);
    for (const ws of this.socks.of(roomId).values()) if (ws !== except && ws.readyState === OPEN) ws.send(text);
  }

  private refuse(ws: RoomSocket, reason: string): void {
    this.refused[reason] = (this.refused[reason] ?? 0) + 1;
    this.tell(ws, { t: 'error', reason });
    ws.close();
  }

  /** A new socket on the match room path: `/?room=&peer=&mode=` and, from a page that was handed one, `&st=`. */
  accept(ws: RoomSocket, q: { room: string | null; peer: string | null; mode: string | null; st?: string | null }): void {
    const roomId = q.room, peerId = q.peer, mode = q.mode ?? 'unknown';
    if (!roomId || !peerId) { this.tell(ws, { t: 'error', reason: 'room and peer required' }); ws.close(); return; }
    const now = this.o.now();
    const limits = this.o.limits();
    let room = this.rooms.get(roomId) ?? null;
    const seat = readSeat(q.st, this.o.secret());
    const d = door({ roomId, peerId, mode, room, rooms: this.rooms.size, seat, now, limits });
    if (!d.ok) { this.refuse(ws, d.reason); return; }
    const made = !room;
    if (!room) room = createRoom(roomId, mode, now, this.o.fiveOn());
    const res = join(room, peerId, now);
    if (!res.ok) { this.refuse(ws, res.reason); return; }
    if (made) this.rooms.set(roomId, room);
    if (d.signed) (room.seated ??= new Set()).add(peerId);
    this.socks.add(roomId, peerId, ws);

    this.tell(ws, {
      t: 'welcome', peerId, roomId, mode: room.mode,
      authority: room.authority, isAuthority: res.isAuthority,
      tick: tickAt(room, now, this.o.tickMs), serverTime: now,
      peers: [...room.peers.keys()],
      features: this.features(),
    });
    this.tellRoom(roomId, { t: 'peer_join', peer: peerId, authority: room.authority }, ws);

    const meter: Meter = freshMeter(now);
    let gone = false;
    ws.on('message', (raw) => {
      if (gone) return;
      const r = this.rooms.get(roomId);
      if (!r) return;
      const text = String(raw);
      const at = this.o.now();
      if (this.o.limits().rateOn) {
        const v = meterTake(meter, text.length, at);
        if (v === 'close') { this.flooded++; ws.close(1008, 'slow_down'); return; }
        if (v === 'drop') { this.dropped.rate++; return; }
      }
      let msg: Record<string, unknown>;
      try { msg = JSON.parse(text); } catch { return; }   // a malformed frame is dropped, never fatal
      if (!msg || typeof msg !== 'object') return;
      touch(r, peerId, at, typeof msg.tick === 'number' ? msg.tick : undefined);
      if (msg.t === 'ping') { this.tell(ws, { t: 'pong', sent: msg.sent, serverTime: at }); return; }
      // relay: the sender is stamped server-side so a client cannot forge who it is (relay.ts planRelay)
      const plan = planRelay(msg, peerId, at, () => ackMap(r));
      if (plan.to !== null) {
        const one = this.socks.get(roomId, plan.to);
        if (one && one !== ws) this.pass(one, plan.payload);
        return;
      }
      for (const other of this.socks.of(roomId).values()) if (other !== ws) this.pass(other, plan.payload);
    });

    const goodbye = () => {
      if (gone) return;
      gone = true;
      // a socket whose page has already come back on a new one must not take the new one's place away
      if (!this.socks.remove(roomId, peerId, ws)) return;
      const r = this.rooms.get(roomId);
      if (!r) return;
      const out = leave(r, peerId, this.o.now());
      this.tellRoom(roomId, { t: 'peer_leave', peer: peerId, authority: out.newAuthority, authorityChanged: out.changed });
    };
    ws.on('close', goodbye);
    ws.on('error', goodbye);
  }

  /** The silent are dropped and told (the dropped page too: it joins again when it hears it), and empty rooms collected. */
  sweep(now: number): void {
    for (const room of [...this.rooms.values()]) {
      const { dropped, authorityChanged } = reap(room, now);
      for (const id of dropped) this.tellRoom(room.id, { t: 'peer_leave', peer: id, authority: room.authority, authorityChanged, reason: 'timeout' });
      if (isCollectable(room, now)) this.rooms.delete(room.id);
    }
  }

  health(): RoomHealth {
    const l = this.o.limits();
    return {
      rooms: this.rooms.size, peers: this.socks.size,
      room: {
        features: this.features(), seats: l.seatRequired ? 'required' : 'open', maxRooms: l.maxRooms, maxSockets: l.maxSockets,
        rate: l.rateOn ? 'on' : 'off', refused: { ...this.refused }, dropped: { ...this.dropped }, closedForFlooding: this.flooded,
      },
    };
  }
}
