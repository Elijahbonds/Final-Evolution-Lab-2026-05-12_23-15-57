// lane/made-mp (WORLD-LOCATIONS-SPEC §4e Stage B): A PLAYER-MADE GAME ONLINE, over a netd match room. Host-authoritative.
//
// The party's made-game room (netd `p_made`, lane/city-c10) names the def id and version, a match room and each member's seat:
// the first in is the host (`h…`), then `net1`… in join order; a watcher is `w…` (lib/net/seats.ts). A page opens the match room
// on its seat (`?net=<room>&peer=<seat>`) and plays one of three parts:
//   host     runs the match (lib/nexus-studio/modeMatch.ts): it decides every point, hit and end. It sends `made` frames carrying ONLY
//            the def's sync list (madeSync.ts packSync) about 15 times a second, and the game itself (`mdef`) to a page that has
//            no copy (an unapproved draft's invited friend). It reads the others' `input` (Intent) for their seats.
//   player   sends its seat's Intent (moveX / moveY = where its reticle is on the board, `action` = a press) and draws the frames.
//   watcher  a receive-only seat: it draws the frames and sends no input. At most the def's `spectators`; past that it is told so.
// Late join: a seat that arrives after the start plays only when the def allows it (`lateJoin`); otherwise it watches.
// The host leaving ends the game for everyone ("the host left"); assumption: (flagged) no hand-over: the host's machine is the
// game's only truth, and a made game is minutes long.
//
// SAFETY (§4e, unchanged): no chat of its own (nothing here carries text from a player: the only text is the def's own, screened);
// invites and codes only (the room comes from the party: netd checks membership, blocks and the teen rules); practice only (nothing
// is posted: no session, no pay); never recorded (nothing is kept: frames are drawn and dropped).
//
// Transport-agnostic (the 3-method Transport): NetdTransport on a page, an in-memory relay in madeGame.test.ts.

import type { Intent, NetMsg, PeerId, Transport } from './protocol';
import { isHostPeer, isWatcherPeer } from './seats';
import { modeSeats, sanitizeModeDef, type StudioModeDef } from '../nexus-studio/modeDef';
import { createMadeMatch, type MadeMatch } from '../nexus-studio/modeMatch';
import { packSync, readMadeFrame, viewOfMatch, type MadeView } from '../nexus-studio/madeSync';
import { madeTextProblem } from '../nexus-studio/madeText';

/** The rhythm. assumption: (flagged) new numbers: frames at 15 Hz (a Target Attack board moves slowly: targets slide over seconds),
 *  a hello each second, the host gone after 5 s without a frame (PEER_TIMEOUT_MS), a seat's input re-sent every 0.5 s at rest. */
export const MADE_NET = { frameEveryMs: 1000 / 15, endFrameEveryMs: 1000, helloEveryMs: 1000, hostGoneMs: 5000, inputEveryMs: 1000 / 30, inputRestMs: 500, defResendMs: 3000 } as const;

/** h… → 0, net1 … net5 → 1 … 5; a watcher or anything else → null. */
export function seatOfPeer(peer: string): number | null {
  if (isHostPeer(peer)) return 0;
  const m = /^net([1-5])$/.exec(peer);
  return m ? Number(m[1]) : null;
}

export type MadeRole = 'host' | 'player' | 'watcher';

export interface MadeNetStatus {
  role: MadeRole;
  /** this page's seat (null: watching) */
  seat: number | null;
  /** peer → seat, as the host last said */
  seats: Record<PeerId, number>;
  /** the host: seats present now (before the start: who will play) */
  present: number;
  started: boolean;
  end: string | null;
  /** the page has the game (approved copy, or the host's, checked) */
  ready: boolean;
  /** why this page cannot play or watch: the host left, watching is full, the game failed its checks */
  problem: 'host_left' | 'watch_full' | 'bad_game' | null;
}

export interface MadeNetOptions {
  transport: Transport;
  self: PeerId;
  /** the def id and version netd's made room names */
  defId: string;
  ver: number;
  /** this page's copy of the game (the host's draft, or an approved game's); null: wait for the host's */
  def: StudioModeDef | null;
  seed: number;
  now: () => number;
  onChange?: () => void;
}

const BLANK_INTENT: Intent = { moveX: 0, moveY: 0, sprint: false, action: false, actionHeld: 0, pass: false, steal: false };

export class MadeNetGame {
  readonly role: MadeRole;
  private def: StudioModeDef | null = null;
  private problem: MadeNetStatus['problem'] = null;
  private match: MadeMatch | null = null;
  /** host: peer → last heard (ms) and when it was first heard */
  private peers = new Map<PeerId, { seen: number; first: number; defSent: number }>();
  /** host: peer → last input seq consumed */
  private seqs = new Map<PeerId, number>();
  /** host: seat → peer, for the seats in the match */
  private seated = new Map<number, PeerId>();
  private away: PeerId[] = [];
  private lastFrame = -Infinity;
  private lastHello = -Infinity;
  private tickNo = 0;
  // client
  private frame: Record<string, unknown> | null = null;
  private frameAt = -Infinity;
  private openedAt: number;
  private seq = 0;
  private lastInput = -Infinity;
  private aimAt: [number, number] = [0, 1.2];
  private pendingPress = 0;
  private aimDirty = false;

  constructor(private readonly o: MadeNetOptions) {
    this.role = isHostPeer(o.self) ? 'host' : isWatcherPeer(o.self) || seatOfPeer(o.self) === null ? 'watcher' : 'player';
    this.openedAt = o.now();
    if (o.def) this.accept(o.def);
    else if (this.role === 'host') this.problem = 'bad_game';   // the host must bring the game
    o.transport.onMessage((m) => this.receive(m));
  }

  private accept(raw: unknown): boolean {
    const d = sanitizeModeDef(raw);
    if (!d || d.id !== this.o.defId || madeTextProblem(d) !== null) { this.problem = 'bad_game'; return false; }
    this.def = d;
    this.aimAt = [0, Math.min(1.2, d.params.board.height)];
    if (this.problem === 'bad_game') this.problem = null;
    return true;
  }

  private changed(): void { this.o.onChange?.(); }

  // ── receiving ───────────────────────────────────────────────────────────────────────────────────────────────────────────
  private receive(m: NetMsg): void {
    const now = this.o.now();
    if (this.role === 'host') {
      if (!m.from || m.from === this.o.self) return;
      if (m.t === 'bye') { this.gone(m.from); return; }
      const p = this.peers.get(m.from) ?? { seen: now, first: now, defSent: -Infinity };
      p.seen = now;
      this.peers.set(m.from, p);
      if (m.t === 'input') this.hostInput(m.from, m.tick, m.intent);
      return;
    }
    // a client hears only the host's frames (anything from another client is not the truth)
    if (m.t === 'mdef') {
      if (m.to !== this.o.self || this.def || !isHostPeer(m.from) || m.ver !== this.o.ver) return;
      if (this.accept(m.def)) this.changed();
      return;
    }
    if (m.t === 'made') {
      if (!isHostPeer(m.from) || m.def !== this.o.defId || m.ver !== this.o.ver) return;
      this.frame = m as unknown as Record<string, unknown>;
      this.frameAt = now;
      if (Array.isArray(m.away) && m.away.includes(this.o.self)) this.problem = 'watch_full';
      else if (this.problem === 'host_left' || this.problem === 'watch_full') this.problem = null;
      this.changed();
    }
  }

  private hostInput(peer: PeerId, seq: number, intent: Intent): void {
    const m = this.match;
    const def = this.def;
    if (!m || !def) return;
    const seat = this.seatFor(peer);
    if (seat === null) return;   // a watcher's or a stranger's input moves nothing
    const last = this.seqs.get(peer) ?? -1;
    if (!(seq > last)) return;
    this.seqs.set(peer, seq);
    const B = def.params.board;
    const x = Math.max(-1, Math.min(1, Number(intent.moveX) || 0)) * B.halfW;
    const y = ((Math.max(-1, Math.min(1, Number(intent.moveY) || 0)) + 1) / 2) * B.height;
    m.aim(seat, x, y);
    if (intent.action === true) m.press(seat);
  }

  private seatFor(peer: PeerId): number | null {
    for (const [s, p] of this.seated) if (p === peer) return s;
    return null;
  }

  private gone(peer: PeerId): void {
    this.peers.delete(peer);
    const s = this.seatFor(peer);
    if (s !== null && this.match) { this.match.leave(s); this.seated.delete(s); }
    this.changed();
  }

  // ── the host ────────────────────────────────────────────────────────────────────────────────────────────────────────────
  /** Seats that would play if the host started now: its own and every present peer whose seat the def has. */
  private seatsPresent(): Array<[number, PeerId]> {
    const max = this.def ? modeSeats(this.def).max : 1;
    const out: Array<[number, PeerId]> = [[0, this.o.self]];
    for (const peer of this.peers.keys()) { const s = seatOfPeer(peer); if (s !== null && s > 0 && s < max && !out.some(([k]) => k === s)) out.push([s, peer]); }
    return out.sort((a, b) => a[0] - b[0]);
  }

  /** The host starts the round with the seats present (at least the def's players.min). */
  start(): boolean {
    if (this.role !== 'host' || !this.def || this.match) return false;
    const def = this.def;
    const seats = modeSeats(def);
    const present = this.seatsPresent();
    if (present.length < seats.min) return false;
    const m = createMadeMatch(def, { seed: this.o.seed, seats: seats.max, active: 0 });
    for (const [s, peer] of present) { m.join(s); this.seated.set(s, peer); }
    this.match = m;
    this.changed();
    return true;
  }

  /** Call every frame with the frame's dt (s). The host advances the match and sends; a client keeps its seat's input flowing. */
  step(dt: number): void {
    const now = this.o.now();
    if (now - this.lastHello >= MADE_NET.helloEveryMs) {
      this.lastHello = now;
      if (this.role !== 'host') this.o.transport.send({ t: 'hello', v: 1, from: this.o.self, sent: now });
    }
    if (this.role === 'host') { this.hostStep(dt, now); return; }
    // a client: the host gone quiet, or never there
    if ((this.frame && now - this.frameAt > MADE_NET.hostGoneMs) || (!this.frame && now - this.openedAt > MADE_NET.hostGoneMs * 2)) {
      if (this.problem !== 'host_left' && !this.frameEnd()) { this.problem = 'host_left'; this.changed(); }
    }
    if (this.role === 'player' && this.def) this.sendInput(now);
  }

  private frameEnd(): string | null { return this.frame && typeof this.frame.end === 'string' ? (this.frame.end as string) : null; }

  private hostStep(dt: number, now: number): void {
    const def = this.def;
    if (!def) return;
    const seats = modeSeats(def);
    // presence: a peer silent past the timeout has left
    for (const [peer, p] of [...this.peers]) if (now - p.seen > MADE_NET.hostGoneMs) this.gone(peer);
    const m = this.match;
    if (m && !m.done) {
      // late joiners: a seat that arrives after the start plays only when the def allows it
      for (const [s, peer] of this.seatsPresent()) {
        if (this.seated.has(s)) continue;
        if (m.join(s)) { this.seated.set(s, peer); this.changed(); }
      }
      m.tick(dt);
      if (m.done) this.changed();
    }
    // watchers past the cap are turned away, oldest first kept
    const watchers = [...this.peers.entries()].filter(([peer]) => this.seatFor(peer) === null && !(m === null && seatOfPeer(peer) !== null && (seatOfPeer(peer) as number) < seats.max))
      .sort((a, b) => a[1].first - b[1].first).map(([peer]) => peer);
    this.away = watchers.slice(seats.spectators);
    // the game itself to a page that may have no copy (it ignores it when it has one)
    for (const [peer, p] of this.peers) {
      if (this.away.includes(peer) || now - p.defSent < MADE_NET.defResendMs) continue;
      p.defSent = now;
      this.o.transport.send({ t: 'mdef', from: this.o.self, sent: now, to: peer, def, ver: this.o.ver });
    }
    const every = m?.done ? MADE_NET.endFrameEveryMs : MADE_NET.frameEveryMs;
    if (now - this.lastFrame < every) return;
    this.lastFrame = now;
    this.o.transport.send(this.frameOut(now) as unknown as NetMsg);
  }

  /** The frame the host sends now: the envelope and only the def's sync keys. */
  frameOut(now: number = this.o.now()): Record<string, unknown> {
    const def = this.def!;
    const m = this.match;
    const seats: Record<PeerId, number> = {};
    if (m) for (const [s, p] of this.seated) seats[p] = s;
    else for (const [s, p] of this.seatsPresent()) seats[p] = s;
    const r = m?.result() ?? null;
    return {
      t: 'made', from: this.o.self, sent: now, tick: this.tickNo++, def: this.o.defId, ver: this.o.ver, seats,
      ...(r ? { end: r.reason } : {}),
      ...(this.away.length ? { away: this.away.slice() } : {}),
      ...(m ? packSync(m.snapshot(), modeSeats(def).sync, r ? { winners: r.winners, winnerTeam: r.winnerTeam } : null) : {}),
    };
  }

  // ── a player's seat ─────────────────────────────────────────────────────────────────────────────────────────────────────
  /** Where this page's reticle is (board metres). The host aims its own seat; a player's goes out as Intent. */
  aim(x: number, y: number): void {
    if (this.role === 'host') { this.match?.aim(0, x, y); return; }
    if (this.role !== 'player' || !this.def) return;
    const B = this.def.params.board;
    this.aimAt = [Math.max(-B.halfW, Math.min(B.halfW, x)), Math.max(0, Math.min(B.height, y))];
    this.aimDirty = true;
  }

  /** The one button. */
  press(): void {
    if (this.role === 'host') { this.match?.press(0); return; }
    if (this.role === 'player') this.pendingPress++;
  }

  private sendInput(now: number): void {
    const def = this.def!;
    const due = this.pendingPress > 0 ? now - this.lastInput >= MADE_NET.inputEveryMs * 0.5
      : this.aimDirty ? now - this.lastInput >= MADE_NET.inputEveryMs : now - this.lastInput >= MADE_NET.inputRestMs;
    if (!due) return;
    const B = def.params.board;
    const intent: Intent = { ...BLANK_INTENT, moveX: Math.round((this.aimAt[0] / B.halfW) * 1000) / 1000, moveY: Math.round(((this.aimAt[1] / B.height) * 2 - 1) * 1000) / 1000, action: this.pendingPress > 0 };
    if (this.pendingPress > 0) this.pendingPress--;
    this.aimDirty = false;
    this.lastInput = now;
    this.o.transport.send({ t: 'input', from: this.o.self, tick: ++this.seq, intent, sent: now });
  }

  // ── what the page draws ─────────────────────────────────────────────────────────────────────────────────────────────────
  /** The game as this page may draw it (null: no game yet). The host sees its whole match; the others what the frames carry. */
  view(): MadeView | null {
    if (!this.def) return null;
    if (this.role === 'host') {
      if (!this.match) return null;
      const r = this.match.result();
      return viewOfMatch(this.match.snapshot(), this.def, r?.reason ?? null, r ? { winners: r.winners, winnerTeam: r.winnerTeam } : null);
    }
    return this.frame ? readMadeFrame(this.frame, this.def) : null;
  }

  game(): StudioModeDef | null { return this.def; }

  status(): MadeNetStatus {
    const seats: Record<PeerId, number> = {};
    if (this.role === 'host') Object.assign(seats, this.frameOutSeats());
    else if (this.frame && typeof this.frame.seats === 'object' && this.frame.seats) {
      for (const [p, s] of Object.entries(this.frame.seats as Record<string, unknown>)) if (typeof s === 'number' && Number.isInteger(s) && s >= 0 && s < 6) seats[p] = s;
    }
    const seat = Object.prototype.hasOwnProperty.call(seats, this.o.self) ? seats[this.o.self] : null;
    return {
      role: this.role, seat, seats,
      present: this.role === 'host' ? this.seatsPresent().length : Object.keys(seats).length,
      started: this.role === 'host' ? !!this.match : !!(this.frame && (this.frame.p || this.frame.o || this.frame.s || this.frame.c)),
      end: this.role === 'host' ? (this.match?.result()?.reason ?? null) : this.frameEnd(),
      ready: !!this.def,
      problem: this.problem,
    };
  }

  private frameOutSeats(): Record<PeerId, number> {
    const out: Record<PeerId, number> = {};
    if (this.match) for (const [s, p] of this.seated) out[p] = s;
    else for (const [s, p] of this.seatsPresent()) out[p] = s;
    return out;
  }

  close(): void {
    this.o.transport.send({ t: 'bye', from: this.o.self });
    this.o.transport.close();
  }
}
