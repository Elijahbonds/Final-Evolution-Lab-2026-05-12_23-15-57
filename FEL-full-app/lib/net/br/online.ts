// lane/br-online — ONE BATTLE ROYALE ON EVERY PAGE (ADVENTURE-PLAN phase D; docs/BR-ONLINE.md). Pure: no Babylon, no DOM, no sockets.
//
// Every page builds the SAME match (seeded by the room's name; the first six seats are the six people a room can hold, the rest are
// bots) and one page RUNS it at 60 steps a second, sending the world 30 times a second. The others PLAY: they send their buttons, step
// only their own fighter ahead at once, and draw everybody else a moment behind (lib/net/worldBuffer.ts, as 3v3 does).
//
//   WHO RUNS IT   the first page, of those that have loaded and are on screen, by (computer before phone, then seat order). Every page
//                 works that out from the same `hi` messages. A page that takes over does it under the next number (`ep`); the higher
//                 number is the match, and between two the same the better page.
//   A PERSON WHO IS NOT THERE (never loaded, dropped, tab hidden) has a bot at their fighter's controls until their buttons arrive again.
//   A PAGE CUT OFF never takes a match over on its own say: it must still hear the game server; one that ran while cut off
//                 listens before it runs again, and follows whoever carried on.
//
// The rate, the seats, the room and the buffer are 3v3's. The messages are `BrMsg` (lib/net/protocol.ts).
import { createAdventureBus, ELEMENTS, DAMAGE_OUTCOMES, type ActorId, type AdventureBus, type MoveInput } from '../../babylon/adventure/contracts';
import type { SuperEvent } from '../../babylon/adventure/combat';
import type { StyleBlend } from '../../babylon/combat/schools';
import { sanitizeSchool } from '../../babylon/adventure/stats/derive';
import { ADVENTURE_SPECIES_IDS } from '../../babylon/adventure/partner/species';
import { BRMatch, type BRMode } from '../../babylon/adventure/br/match';
import {
  applyNow, applyPatch, applySlow, bodyId, bodyIndex, drawBetween, frameMemory, readFrame, slowOf, stance, writeFrame, SlowClocks, SlowDiffer,
  type BRFrame, type FrameBody, type FramePerson, type SlowPatch, type SlowState,
} from '../../babylon/adventure/br/mirror';
import type { NetSession } from '../NetSession';
import { CorrectionSmoother } from '../Prediction';
import { TICK_MS, type BrHi, type BrMsg, type BrSnap, type PeerId } from '../protocol';
import { isHostPeer, isWatcherPeer } from '../seats';
import { adaptiveDelayMs, WorldBuffer } from '../worldBuffer';
import { cleanPartyName, isProfane } from '../../../server/netd/src/partyRules';
import { fromB64, InputSteps, MAX_PACKET_STEPS, packInput, packSteps, readSteps, toB64, unpackInput } from './wire';

/** The rules both pages must share. A page on another number is told to reload. */
export const BR_NET_V = '1';
/** The people a room holds (netd MAX_PLAYERS), and their seat ids in order. */
export const BR_PEOPLE = 6;
export const seatOf = (peer: PeerId): number => (isHostPeer(peer) ? 0 : /^net[1-5]$/.test(peer) ? Number(peer[3]) : -1);
export const personId = (seat: number): ActorId => `person.${seat}`;

/** `hi` goes this often. [new number] */
export const HI_MS = 1000;
/** Not heard from for this long: not in the room (netd says so itself at 10 s). [new number] */
export const GONE_MS = 5000;
/** The running page silent for this long: the next one takes over; each page further down the order waits another TAKE_STEP_MS. [new numbers] */
export const RUNNER_SILENT_MS = 3000;
export const TAKE_STEP_MS = 1000;
/** Taking over needs the game server heard within this. netd's pong comes every 2 s. [new number] */
export const LINK_ALIVE_MS = 2600;
/** A person's buttons silent for this long: a bot takes the controls (3v3's STALE_MS). */
export const AWAY_MS = 2500;
/** After the first page has loaded, the match starts without the pages that have not by this. [new number] */
export const LOAD_WAIT_MS = 45_000;
/** Everyone here and loaded: this long for a late `hi` before it starts. [new number] */
export const SETTLE_MS = 1200;
/** A page back after a cut listens this long before it runs the match again. [new number] */
export const LISTEN_MS = 1500;
/** The longest frame a page makes good, seconds (a longer one is a stall: the match loses the rest). [new number] */
export const MAX_FRAME_SEC = 0.5;
/** Own fighter: a correction past this is a jump, not an easing; a difference of speed past this is a knock. [new numbers] */
export const HARD_M = 4;
export const KNOCK_MPS = 2.5;
/** Below this a frame's centimetres run out (it reaches 327 m). */
const FALLEN_Y = -300;

/** The match's seed: the room's name, so every page builds the same one. */
export function seedOfRoom(room: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < room.length; i++) h = Math.imul(h ^ room.charCodeAt(i), 0x01000193);
  return (h >>> 0) || 1;
}

export interface BrPeer {
  id: PeerId;
  /** 0..5, or -1 for somebody who watches. */
  seat: number;
  phone: boolean;
  ready: boolean;
  hidden: boolean;
  name: string;
  heardMs: number;
  /** Their page is another version of the game. */
  old: boolean;
}

export interface BrOnlineOptions {
  session: NetSession;
  room: string;
  phone: boolean;
  mode?: BRMode;
  /** What other people see over your fighter. Left out (a game with strangers): none is sent, and none that arrives is shown.
   *  Cleaned by the party's own rule on both ends. */
  name?: string;
  school?: StyleBlend | null;
  speciesId?: string | null;
  /** How many people the room was made for (0: not known). */
  expected?: number;
  now?: () => number;
}

export type BrPhase = 'gather' | 'play' | 'over';
/** A name as others see it: the party's plate rule, and never a listed word ('' = draw the seat's number). */
const shownName = (raw: unknown): string => { const s = cleanPartyName(raw); return s.split(/[ -]+/).some(isProfane) ? '' : s; };
interface World { from: PeerId; tick: number; fr: BRFrame }
interface Past { seq: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; state: string }

/** The events a view plays, on the wire: [kind, …]. Cosmetic: a lost one is a spark not seen. */
type WireEvent = (number | string | null)[];
const EV = { damage: 0, ko: 1, cast: 2, fusion: 3, loot: 4, revive: 5, super: 6 } as const;
const SUPER_PHASES: readonly SuperEvent['phase'][] = ['start', 'land', 'miss'];
/** At most this many events ride in one frame (a nova in a crowd). [new number] */
const MAX_EVENTS = 24;

export class BrOnline {
  readonly match: BRMatch;
  /** What the views listen to, on the running page and the others alike. */
  readonly bus: AdventureBus;
  readonly selfId: PeerId;
  readonly seat: number;
  /** This page's fighter, or null for somebody who watches. */
  readonly me: ActorId | null;
  readonly peers = new Map<PeerId, BrPeer>();
  phase: BrPhase = 'gather';
  /** Who runs the match (null until it starts). */
  runner: PeerId | null = null;
  ep = 0;
  /** This page has loaded. */
  ready = false;
  hidden = false;
  /** The socket is up. */
  linked = false;
  /** Told by the running page's version: this page cannot play here. */
  outdated = false;
  readonly stats = { tx: 0, rx: 0, txSnap: 0, txInput: 0, snaps: 0, corrections: 0, hard: 0, needs: 0, takeovers: 0, demotions: 0 };
  /** Times this match changed hands, as this page saw it (the page shows a line). */
  handovers = 0;

  private readonly s: NetSession;
  private readonly now: () => number;
  private readonly buffer = new WorldBuffer<World>();
  private readonly smoother = new CorrectionSmoother();
  private readonly clocks = new SlowClocks();
  private readonly born: number;
  private firstReadyMs = Infinity;
  private allReadyMs = Infinity;
  private startAsked = false;
  private lastHiMs = -Infinity;
  private lastHiKey = '';
  /** Anything at all from the room or the server. */
  private aliveMs: number;
  private lastFrameMs = -Infinity;
  private lastTick = -1;
  /** Which number this page has the whole slow state of, and up to which patch. */
  private slowEp = 0;
  private rev = 0;
  private readonly early = new Map<number, SlowPatch>();
  private gapMs = Infinity;
  private lastNeedMs = -Infinity;
  /** The newest frame applied. */
  private newest: BRFrame | null = null;
  // running
  private differ: SlowDiffer | null = null;
  private readonly mem = frameMemory();
  private readonly steps = new Map<ActorId, InputSteps>();
  private readonly heardInput = new Map<ActorId, number>();
  private readonly acks = new Map<ActorId, number>();
  private events: WireEvent[] = [];
  private lastPublished = -1;
  private lastPatch: SlowPatch | null = null;
  private lastYieldMs = -Infinity;
  private listenUntil = -Infinity;
  // playing
  private localFill: ((out: MoveInput) => void) | null = null;
  private seq = 0;
  private readonly outbox: Uint8Array[] = [];
  private unsent = 0;
  private lastInputTick = -1;
  private past: Past[] = [];
  private stateOff = 0;
  private readonly mine = new Set<ActorId>();
  private superQ: SuperEvent[] = [];
  private disposed = false;
  private threw = false;

  constructor(private readonly o: BrOnlineOptions) {
    this.s = o.session;
    this.now = o.now ?? (() => Date.now());
    this.born = this.aliveMs = this.now();
    this.selfId = this.s.selfId;
    this.seat = isWatcherPeer(this.selfId) ? -1 : seatOf(this.selfId);
    this.me = this.seat >= 0 ? personId(this.seat) : null;
    this.match = new BRMatch({
      seed: seedOfRoom(o.room), mode: o.mode ?? 'solo', me: this.me,
      people: Array.from({ length: BR_PEOPLE }, (_, i) => ({ id: personId(i), name: `PLAYER ${i + 1}` })),
    });
    this.match.settleStats();
    this.bus = createAdventureBus((e) => { console.error('[adventure-br] a view threw', e); });
    this.listen();
    if (this.me) this.match.setPerson(this.me, { school: o.school ?? null, speciesId: o.speciesId ?? null });
    // a page that reloads must not count from one again: its old numbers are used up on the running page
    this.seq = (Math.floor(this.now() / 1000) % 0x1000000) * 100;
    this.match.drawOnly(this.mine);
    this.s.onBr = (m, at) => {
      try { this.receive(m, at); } catch (e) { if (!this.threw) { this.threw = true; console.error('[adventure-br] a message could not be read', e); } }   // another page's words never break this one
    };
    this.s.notePeers([]);
  }

  // ── what the page tells it ──

  /** The page has loaded the world: it can run the match, or play. */
  setReady(): void { this.ready = true; this.hi(true); }
  setHidden(on: boolean): void {
    if (this.hidden === on) return;
    this.hidden = on;
    this.hi(true);
    if (on && this.running) this.maybeYield(true);   // a hidden tab stops drawing and soon stops stepping
  }
  /** START NOW (the room's maker): go without whoever is still missing. */
  begin(): void { this.startAsked = true; this.send({ t: 'br', k: 'b', from: this.selfId, sent: this.now() }); }
  /** Who fills this page's fighter's input, each step. */
  setLocalInput(fill: ((out: MoveInput) => void) | null): void { this.localFill = fill; if (this.running) this.bindSources(); }
  /** Anything heard from the server (its pong). */
  alive(): void { this.aliveMs = this.now(); }
  opened(peers: readonly PeerId[]): void {
    this.linked = true; this.alive();
    for (const p of peers) this.note(p);
    // back after a cut: somebody may have carried the match on. Listen first.
    if (this.phase === 'play') { this.lastFrameMs = this.now(); if (this.running) this.listenUntil = this.now() + LISTEN_MS; }
    this.hi(true);
  }
  closed(): void { this.linked = false; }
  peerJoined(p: PeerId): void { this.alive(); this.note(p); this.hi(true); }
  peerLeft(p: PeerId): void {
    this.alive();
    this.peers.delete(p);
    const seat = seatOf(p);
    if (seat >= 0) this.heardInput.delete(personId(seat));
    if (p === this.runner && this.phase === 'play') this.lastFrameMs = Math.min(this.lastFrameMs, this.now() - RUNNER_SILENT_MS);   // the server says so: no waiting
  }

  // ── reading it ──

  get running(): boolean { return this.phase !== 'gather' && this.runner === this.selfId; }
  /** The people here (this page too), in seat order. */
  people(): BrPeer[] {
    const t = this.now(), out = [...this.peers.values()].filter((p) => p.seat >= 0 && t - p.heardMs <= GONE_MS);
    if (this.seat >= 0) out.push(this.self());
    return out.sort((a, b) => a.seat - b.seat);
  }
  /** The people who have played in this match, by seat, kept after they leave (the end screen names them). */
  readonly played = new Map<number, string>();
  nameOf(id: ActorId): string | null {
    const seat = this.match.fighter(id)?.human ? this.match.fighter(id)!.seat : -1;
    if (seat < 0) return null;
    if (seat === this.seat) return shownName(this.o.name) || `PLAYER ${seat + 1}`;
    for (const p of this.peers.values()) if (p.seat === seat) return p.name || `PLAYER ${seat + 1}`;
    return null;
  }
  /** Is a real person at this fighter's controls (not a bot sitting in)? */
  isHere(id: ActorId): boolean {
    if (id === this.me) return true;
    const f = this.match.fighter(id);
    if (!f?.human) return false;
    for (const p of this.peers.values()) if (p.seat === f.seat) return this.now() - p.heardMs <= GONE_MS && !p.hidden;
    return false;
  }
  /** How long since the running page was heard, ms (0 on the running page). */
  silentMs(): number { return this.phase !== 'play' || this.running ? 0 : Math.max(0, this.now() - this.lastFrameMs); }
  /** How far this page's own fighter is drawn from where it is stepped (a correction being eased in). */
  get drawOffset(): { x: number; y: number; z: number } { return this.smoother.offset; }
  /** Seconds until it starts without the pages still loading (null: no page has loaded). */
  startsInMs(): number | null { return Number.isFinite(this.firstReadyMs) ? Math.max(0, this.firstReadyMs + LOAD_WAIT_MS - this.now()) : null; }
  /** The supers thrown, for the fight view (what CombatSystem.drainSupers is offline). */
  drainSupers(out: SuperEvent[]): SuperEvent[] { for (const e of this.superQ) out.push(e); this.superQ = []; return out; }

  // ── a frame ──

  /** Once per rendered frame. */
  frame(realDt: number): void {
    if (this.disposed) return;
    this.tick();
    if (this.phase === 'gather' || !this.ready) return;
    if (this.running) this.runFrame(realDt); else this.playFrame(realDt);
  }

  /** The clockwork that must go on without a rendered frame (a hidden tab's timer calls it too). */
  tick(): void {
    if (this.disposed) return;
    const t = this.now();
    this.hi(false);
    if (this.phase === 'gather') { this.maybeStart(t); return; }
    if (this.phase === 'over') {
      // the page's end screen stops its frames: the result goes on being said, for whoever was cut off as it ended
      if (this.running && t - this.lastYieldMs > 500) { this.lastYieldMs = t; this.publish(true); }
      return;
    }
    if (this.running) { this.maybeYield(false); return; }
    this.maybeTake(t);
    if (this.gapMs < Infinity && t - this.gapMs > 200) this.need();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.s.onBr = null;
    this.match.dispose();
  }

  // ── who runs it ──

  private self(): BrPeer {
    return { id: this.selfId, seat: this.seat, phone: this.o.phone, ready: this.ready, hidden: this.hidden, name: shownName(this.o.name), heardMs: this.now(), old: false };
  }
  private static rank(p: Pick<BrPeer, 'phone' | 'seat'>): number { return (p.phone ? 10 : 0) + p.seat; }
  /** The pages that could run it now, best first. */
  private able(without: PeerId | null = null): BrPeer[] {
    return this.people().filter((p) => p.id !== without && p.ready && !p.hidden && !p.old).sort((a, b) => BrOnline.rank(a) - BrOnline.rank(b));
  }

  private maybeStart(t: number): void {
    const here = this.people(), able = this.able();
    if (!able.length) { this.firstReadyMs = this.allReadyMs = Infinity; return; }
    this.firstReadyMs = Math.min(this.firstReadyMs, t);
    const all = here.every((p) => p.ready || p.old) && here.length >= (this.o.expected ?? 0) && (this.o.expected ?? 0) > 0;
    this.allReadyMs = all ? Math.min(this.allReadyMs, t) : Infinity;
    if (able[0].id !== this.selfId || !this.linked) return;
    if (t - this.allReadyMs >= SETTLE_MS || t - this.firstReadyMs >= LOAD_WAIT_MS || this.startAsked) this.run(1);
  }

  /** This page runs the match from now, under number `ep`. */
  private run(ep: number): void {
    const first = this.phase === 'gather', t = this.now();
    this.ep = ep; this.runner = this.selfId; this.phase = 'play';
    const n = this.newest;
    if (n) this.settleOn(n);
    this.match.takeOver(n ? n.step / 60 : 0, n ? n.step : 0);
    this.differ = new SlowDiffer(this.match, this.rev);
    this.mem.sent.clear();
    this.steps.clear(); this.acks.clear();
    this.buffer.clear(); this.past = [];
    this.events = [];
    this.slowEp = ep;
    this.lastPublished = -1; this.lastPatch = null;
    // everyone here is taken at their word until AWAY_MS says otherwise; whoever is not here has a bot from the first step
    for (let i = 0; i < BR_PEOPLE; i++) {
      const id = personId(i);
      if (i !== this.seat && this.people().some((p) => p.seat === i && p.ready && !p.hidden)) this.heardInput.set(id, t); else this.heardInput.delete(id);
    }
    this.bindSources();
    if (this.me) this.match.seatBot(this.me, false);
    this.seatBots(t);
    if (!first) { this.stats.takeovers++; this.handovers++; }
    this.full();
  }

  private maybeTake(t: number): void {
    const silent = t - this.lastFrameMs;
    if (silent < RUNNER_SILENT_MS || !this.ready || this.hidden || !this.linked || this.seat < 0 || !this.newest || this.slowEp !== this.ep) return;
    if (t - this.aliveMs > LINK_ALIVE_MS) return;   // it is this page that is cut off
    const at = this.able(this.runner).findIndex((p) => p.id === this.selfId);
    if (at >= 0 && silent >= RUNNER_SILENT_MS + at * TAKE_STEP_MS) this.run(this.ep + 1);
  }

  /** The running page hands the match on when it is about to stop drawing, or is a phone with a computer in the room. */
  private maybeYield(now: boolean): void {
    const t = this.now();
    if (!now && t - this.lastYieldMs < 500) return;
    if (!this.hidden && !this.o.phone) return;
    const to = this.able(this.selfId)[0];
    if (!to || (!this.hidden && to.phone)) return;
    this.lastYieldMs = t;
    this.full(to.id);
    this.publish(true);
    this.send({ t: 'br', k: 'y', from: this.selfId, sent: t, to: to.id, ep: this.ep });
  }

  /** Somebody else runs it: this page plays. */
  private follow(from: PeerId, ep: number): void {
    const was = this.running, change = this.runner !== null && this.runner !== from;
    this.runner = from; this.ep = ep;
    if (this.phase === 'gather') this.phase = 'play';
    this.buffer.clear(); this.lastTick = -1; this.past = []; this.early.clear(); this.gapMs = Infinity;
    this.listenUntil = -Infinity;
    if (was) {
      this.stats.demotions++;
      this.differ = null;
      for (let i = 0; i < BR_PEOPLE; i++) { this.match.setInputSource(personId(i), null); this.match.seatBot(personId(i), false); }
    }
    this.match.drawOnly(this.mine);
    if (change) this.handovers++;
    this.slowEp = 0;
    this.gapMs = this.now();   // the whole slow state is on its way (it is sent with every start and hand-over); asked for if it does not come
  }

  // ── running it ──

  private bindSources(): void {
    for (let i = 0; i < BR_PEOPLE; i++) {
      const id = personId(i);
      if (id === this.me) { this.match.setInputSource(id, (out) => this.localFill?.(out)); continue; }
      let q = this.steps.get(id);
      if (!q) { q = new InputSteps(); this.steps.set(id, q); }
      const steps = q;
      this.match.setInputSource(id, (out) => steps.take(out));
    }
  }
  private seatBots(t: number): void {
    for (let i = 0; i < BR_PEOPLE; i++) {
      const id = personId(i);
      if (id === this.me) continue;
      this.match.seatBot(id, t - (this.heardInput.get(id) ?? -Infinity) > AWAY_MS);
    }
  }

  private runFrame(realDt: number): void {
    const t = this.now(), m = this.match;
    if (t < this.listenUntil) return;
    this.seatBots(t);
    const n = this.stepsFor(realDt);
    for (let i = 0; i < n; i++) m.step();
    const sup = m.combat.drainSupers([]);
    for (const e of sup) { this.superQ.push(e); this.event([EV.super, e.id, bodyIndex(m, e.actorId), bodyIndex(m, e.targetId), SUPER_PHASES.indexOf(e.phase)]); }
    this.publish(false);
    if (m.phase === 'over') this.phase = 'over';
  }

  /** The steps due: all of them. Offline a slow frame lets the match run slower; here five other people are in it. (At most MAX_FRAME_SEC.) */
  private stepsFor(realDt: number): number {
    let n = 0;
    for (let left = Math.min(realDt, MAX_FRAME_SEC); left > 0; left -= 0.05) n += this.match.clock.stepsFor(Math.min(left, 0.05));
    return n;
  }

  private publish(force: boolean): void {
    const tick = this.s.tickNow();
    if (tick === this.lastPublished && !force) return;
    this.lastPublished = tick;
    for (const [id, q] of this.steps) this.acks.set(id, q.used);
    const d = toB64(writeFrame(this.match, this.mem, this.acks));
    const p = this.differ?.next(this.match) ?? null;
    if (p) this.rev = p.r;
    const msg: BrSnap = { t: 'br', k: 's', from: this.selfId, tick, sent: this.now(), ep: this.ep, r: this.rev, d };
    const both = [this.lastPatch, p].filter((x): x is SlowPatch => !!x);   // each patch rides twice, like the inputs
    this.lastPatch = p;
    if (both.length) msg.p = both;
    if (this.events.length) { msg.e = this.events; this.events = []; }
    this.stats.snaps++;
    this.send(msg);
  }

  private full(to?: PeerId): void {
    // patches first: the whole state must be exactly the state at its number
    const p = this.differ?.next(this.match) ?? null;
    if (p) this.rev = p.r;
    this.lastPatch = p ?? this.lastPatch;
    this.mem.sent.clear();
    const cool: Record<number, [string, number][]> = {};
    for (const f of this.match.fighters) { const c = this.match.magic.coolingOf(f.id); if (c.length) cool[f.seat] = c.map(([k, v]) => [k, Math.round(v * 10) / 10]); }
    // a patch that only this message would carry must reach everyone: then the whole goes to everyone
    this.send({ t: 'br', k: 'f', from: this.selfId, sent: this.now(), ep: this.ep, r: this.rev, slow: slowOf(this.match), cool, ...(to && !p ? { to } : {}) });
  }

  private event(e: WireEvent): void { if (this.running && this.events.length < MAX_EVENTS) this.events.push(e); }

  /** The running match's bus → the views here, and the wire. (Silent on a page that plays: it steps nothing that emits.) */
  private listen(): void {
    const b = this.match.bus, ix = (id: ActorId | null) => bodyIndex(this.match, id);
    b.on('damage', (e) => {
      this.bus.emit('damage', e);
      this.event([EV.damage, ix(e.sourceId), ix(e.targetId), Math.round(e.amount * 10) / 10, DAMAGE_OUTCOMES.indexOf(e.outcome),
        e.element ? ELEMENTS.indexOf(e.element) : -1, (e.finisher ? 1 : 0) | (e.launch ? 2 : 0) | (e.source === 'zone' ? 4 : 0)]);
    });
    b.on('ko', (e) => { this.bus.emit('ko', e); this.event([EV.ko, ix(e.actorId), ix(e.byId)]); });
    b.on('spell:cast', (e) => { this.bus.emit('spell:cast', e); this.event([EV.cast, ix(e.actorId), e.spellId, e.element ? ELEMENTS.indexOf(e.element) : -1]); });
    b.on('fusion', (e) => { this.bus.emit('fusion', e); this.event([EV.fusion, ix(e.actorId), e.active ? 1 : 0, e.tier]); });
    b.on('loot', (e) => { this.bus.emit('loot', e); this.event([EV.loot, ix(e.actorId), e.lootId]); });
    b.on('revive', (e) => { this.bus.emit('revive', e); this.event([EV.revive, ix(e.actorId), ix(e.byId)]); });
  }

  private replay(list: unknown): void {
    if (!Array.isArray(list)) return;
    const m = this.match, id = (v: unknown) => bodyId(m, Number(v));
    for (const e of list.slice(0, MAX_EVENTS) as WireEvent[]) {
      if (!Array.isArray(e)) continue;
      const a = id(e[1]);
      if (e[0] === EV.damage) {
        const target = id(e[2]), bits = Number(e[6]);
        if (target) this.bus.emit('damage', {
          tSec: m.tSec, sourceId: a, targetId: target, amount: Number(e[3]) || 0, source: bits & 4 ? 'zone' : 'strike', element: ELEMENTS[Number(e[5])] ?? null,
          outcome: DAMAGE_OUTCOMES[Number(e[4])] ?? 'hit', staminaDamage: 0, poiseDamage: 0, staggerSec: 0, launch: !!(bits & 2), knockback: null, finisher: !!(bits & 1),
        });
      } else if (e[0] === EV.super) {
        const actor = id(e[2]);
        if (actor) this.superQ.push({ id: String(e[1]), actorId: actor, targetId: id(e[3]), phase: SUPER_PHASES[Number(e[4])] ?? 'miss' });
      } else if (!a) continue;
      else if (e[0] === EV.ko) this.bus.emit('ko', { actorId: a, byId: id(e[2]) });
      else if (e[0] === EV.cast) this.bus.emit('spell:cast', { actorId: a, spellId: String(e[2]), element: ELEMENTS[Number(e[3])] ?? null });
      else if (e[0] === EV.fusion) this.bus.emit('fusion', { actorId: a, partnerId: `${a}:bond`, active: e[2] === 1, tier: (Number(e[3]) & 3) as 0 | 1 | 2 | 3 });
      else if (e[0] === EV.loot) this.bus.emit('loot', { actorId: a, lootId: String(e[2]) });
      else if (e[0] === EV.revive) this.bus.emit('revive', { actorId: a, byId: id(e[2]) ?? a, hpRatio: 0 });
    }
    if (this.superQ.length > 40) this.superQ.splice(0, this.superQ.length - 40);
  }

  // ── playing it ──

  private playFrame(realDt: number): void {
    const m = this.match, t = this.now();
    const n = this.stepsFor(realDt);
    const f = this.me ? m.fighter(this.me) : null, a = this.me ? m.world.actors.get(this.me) : null;
    const live = !!f && !!a && f.status !== 'out' && this.newest !== null && this.phase === 'play';
    if (live) {
      const inp = m.inputs.get(this.me!)!;
      for (let i = 0; i < n; i++) {
        this.ownBodies(a.ridingId);
        this.localFill?.(inp);
        const packed = packInput(inp);
        unpackInput(packed, inp);   // step what the other page will step
        this.seq++;
        this.outbox.push(packed); this.unsent++;
        if (this.outbox.length > MAX_PACKET_STEPS) this.outbox.shift();
        m.predictStep();
        if (a.stunSec > 0) a.stunSec = Math.max(0, a.stunSec - m.clock.stepSec);
        if ((a.moveLockSec ?? 0) > 0) a.moveLockSec = Math.max(0, a.moveLockSec! - m.clock.stepSec);
        this.past.push({ seq: this.seq, x: a.pos.x, y: a.pos.y, z: a.pos.z, vx: a.vel.x, vy: a.vel.y, vz: a.vel.z, state: a.state });
        if (this.past.length > 240) this.past.shift();
      }
      this.sendInput();
    } else {
      this.mine.clear();
      for (let i = 0; i < n; i++) { m.camera.endStep(m.clock.tSec); m.clock.advance(); }
    }
    const at = this.buffer.sample(this.buffer.renderTick(t, adaptiveDelayMs(this.buffer.jitterMs)));
    if (at) drawBetween(m, at.a.fr, at.b.fr, at.k, ((at.b.tick - at.a.tick) * TICK_MS) / 1000, this.mine, m.tSec);
    this.clocks.tick(m, m.tSec);
    this.smoother.update(realDt);
  }

  private ownBodies(riding: ActorId | null): void {
    if (this.mine.size === (riding ? 2 : 1) && this.mine.has(this.me!) && (!riding || this.mine.has(riding))) return;
    this.mine.clear(); this.mine.add(this.me!);
    if (riding) this.mine.add(riding);
  }

  private sendInput(): void {
    const tick = this.s.tickNow();
    if (!this.unsent || (tick === this.lastInputTick && this.unsent < 4)) return;
    this.lastInputTick = tick;
    const k = Math.min(this.outbox.length, this.unsent + 2), steps = this.outbox.slice(-k);   // the last two again: one lost packet loses nothing
    this.unsent = 0;
    this.send({ t: 'br', k: 'i', from: this.selfId, sent: this.now(), d: toB64(packSteps(this.seq - k + 1, steps)), ...(this.runner ? { to: this.runner } : {}) });
  }

  private onSnap(msg: BrSnap, at: number): void {
    if (typeof msg.ep !== 'number' || typeof msg.tick !== 'number') return;
    if (msg.from !== this.runner || msg.ep !== this.ep) {
      if (this.running && at < this.listenUntil) this.follow(msg.from, msg.ep);              // back after a cut: the room went on without this page
      else if (msg.ep > this.ep || this.runner === null) this.follow(msg.from, msg.ep);
      else if (msg.ep === this.ep && msg.from !== this.runner && this.better(msg.from, this.runner)) this.follow(msg.from, msg.ep);   // two started at once
      else return;
    }
    const b = fromB64(msg.d), fr = b ? readFrame(b) : null;
    if (!fr) return;
    this.lastFrameMs = at;
    this.buffer.push({ from: msg.from, tick: msg.tick, fr }, at);
    if (Array.isArray(msg.p)) for (const p of msg.p as SlowPatch[]) this.early.set(p.r, p);
    this.patches(msg.r, at);
    this.replay(msg.e);
    if (msg.tick <= this.lastTick) return;
    this.lastTick = msg.tick;
    this.newest = fr;
    const m = this.match;
    const off = fr.step / 60 - m.clock.tSec;
    m.clock.tSec += Math.abs(off) > 0.5 ? off : off * 0.1;
    applyNow(m, fr);
    this.reconcile(fr);
    if (m.phase === 'over' && this.phase === 'play') this.phase = 'over';
  }

  private better(a: PeerId, b: PeerId): boolean {
    const r = (p: PeerId): number => { const q = p === this.selfId ? this.self() : this.peers.get(p); return q ? BrOnline.rank(q) : 99; };
    return r(a) < r(b);
  }

  private patches(newest: number, at: number): void {
    if (this.slowEp !== this.ep) return;
    for (let p = this.early.get(this.rev + 1); p; p = this.early.get(this.rev + 1)) { this.early.delete(p.r); this.rev = p.r; applyPatch(this.match, p, this.clocks); }
    for (const r of [...this.early.keys()]) if (r <= this.rev) this.early.delete(r);
    this.gapMs = newest > this.rev ? Math.min(this.gapMs, at) : Infinity;
  }

  private need(): void {
    const t = this.now();
    if (t - this.lastNeedMs < 400) return;
    this.lastNeedMs = t; this.stats.needs++;
    this.gapMs = Math.min(this.gapMs, t);   // asked again until it comes
    this.send({ t: 'br', k: 'n', from: this.selfId, sent: t, ...(this.runner ? { to: this.runner } : {}) });
  }

  private onFull(msg: Extract<BrMsg, { k: 'f' }>, at: number): void {
    if (msg.ep > this.ep || this.runner === null) this.follow(msg.from, msg.ep);
    if (msg.from !== this.runner || msg.ep !== this.ep || this.running) return;
    if (this.slowEp === this.ep && msg.r <= this.rev) return;   // nothing in it this page has not got
    this.lastFrameMs = Math.max(this.lastFrameMs, at);
    applySlow(this.match, msg.slow as SlowState, this.clocks);
    for (const [seat, c] of Object.entries((msg.cool ?? {}) as Record<string, [string, number][]>)) {
      const f = this.match.fighters[Number(seat)];
      if (f) this.match.magic.adopt(f.id, { holding: null, slow: false, cooldowns: c });
    }
    this.slowEp = this.ep; this.rev = msg.r; this.gapMs = Infinity;
    this.patches(this.rev, at);
  }

  /** This page's own fighter against what the running page says it was when it used the same input. */
  private reconcile(fr: BRFrame): void {
    if (!this.me) return;
    const p = fr.people.find((q) => q.seat === this.seat), b = fr.bodies.find((q) => q.ix === this.seat), a = this.match.world.actors.get(this.me);
    if (!p || !b || !a) return;
    if (this.match.fighter(this.me)?.status === 'out') return;   // out: drawn like everybody else
    if (b.y < FALLEN_Y) return;   // off the island and falling for good: past what a frame can say, and nothing to correct
    this.match.drawOnly(this.mine, p.scale);
    const i = p.ack > 0 ? this.past.findIndex((q) => q.seq === p.ack) : -1;
    if (i < 0) {
      // not played yet, or a page just back: stand where the match says
      if (!this.past.length || Math.hypot(b.x - a.pos.x, b.y - a.pos.y, b.z - a.pos.z) > HARD_M) this.stand(b, p);
      return;
    }
    const was = this.past[i], ahead = (this.seq - p.ack) / 60;
    a.stunSec = Math.max(0, b.stunSec - ahead);
    a.moveLockSec = Math.max(0, p.moveLockSec - ahead);
    this.past.splice(0, i);
    const dx = b.x - was.x, dy = b.y - was.y, dz = b.z - was.z, d = Math.hypot(dx, dy, dz);
    this.stateOff = was.state === b.state ? 0 : this.stateOff + 1;
    if (d > HARD_M || this.stateOff > 8) { this.stand(b, p); return; }
    if (d > 0.03) {
      this.stats.corrections++;
      this.smoother.absorb(a.pos.x, a.pos.y, a.pos.z, a.pos.x + dx, a.pos.y + dy, a.pos.z + dz);
      a.pos.x += dx; a.pos.y += dy; a.pos.z += dz;
      const mount = a.ridingId ? this.match.world.actors.get(a.ridingId) : undefined;
      if (mount) { mount.pos.x += dx; mount.pos.y += dy; mount.pos.z += dz; }
      for (const q of this.past) { q.x += dx; q.y += dy; q.z += dz; }
    }
    const vx = p.vx - was.vx, vy = p.vy - was.vy, vz = p.vz - was.vz;
    if (was.state === b.state && (b.state === 'ground' || b.state === 'air' || b.state === 'ko' || b.state === 'stunned') && Math.hypot(vx, vy, vz) > KNOCK_MPS) {
      a.impulse = { x: vx, y: vy, z: vz };   // a knock this page did not see coming: the movement system adds it on the next step
      for (const q of this.past) { q.vx += vx; q.vy += vy; q.vz += vz; }
    }
  }

  /** Put this page's fighter exactly where the match has it. */
  private stand(b: FrameBody, p: FramePerson): void {
    const m = this.match, a = m.world.actors.get(this.me!)!;
    this.stats.hard++;
    a.pos.x = b.x; a.pos.y = b.y; a.pos.z = b.z; a.vel.x = p.vx; a.vel.y = p.vy; a.vel.z = p.vz; a.facingYaw = b.yaw;
    a.impulse = null;
    stance(m, a, b, m.tSec);
    if (a.state === 'wallrun' && !m.movement.bodyOf(a.id)?.wall) a.state = 'air';   // which wall is not in a frame: this page finds it again, or is put right
    if (a.state === 'air' || a.state === 'ground') m.movement.reset(a.id);
    this.past = []; this.stateOff = 0;
    this.ownBodies(a.ridingId);
  }

  /** Every other body exactly where the newest frame has it (this page is about to run the match from there). */
  private settleOn(fr: BRFrame): void {
    drawBetween(this.match, fr, fr, 0, 0, this.me ? new Set([this.me]) : new Set(), this.match.tSec);
    this.clocks.tick(this.match, fr.step / 60);
  }

  // ── messages ──

  private note(p: PeerId): BrPeer | null {
    if (p === this.selfId) return null;
    let q = this.peers.get(p);
    if (!q) { q = { id: p, seat: isWatcherPeer(p) ? -1 : seatOf(p), phone: false, ready: false, hidden: false, name: '', heardMs: this.now(), old: false }; this.peers.set(p, q); }
    q.heardMs = this.now();
    return q;
  }

  private version(): string { return `${BR_NET_V}${this.o.mode === 'duo' ? 'd' : ''}`; }

  private hi(force: boolean): void {
    const t = this.now(), loaded = this.ready && (this.phase === 'gather' || this.running || this.slowEp === this.ep);
    const key = `${loaded}${this.hidden}`;
    if (!force && t - this.lastHiMs < HI_MS && key === this.lastHiKey) return;
    this.lastHiMs = t; this.lastHiKey = key;
    this.send({
      t: 'br', k: 'hi', from: this.selfId, sent: t, v: this.version(), ph: this.o.phone ? 1 : 0, rd: loaded ? 1 : 0, hd: this.hidden ? 1 : 0, ep: this.ep,
      ...(this.o.name ? { nm: shownName(this.o.name) } : {}), ...(this.phase === 'gather' && this.o.school ? { sc: this.o.school } : {}),
      ...(this.phase === 'gather' && this.o.speciesId ? { sp: this.o.speciesId } : {}),
    });
  }

  private onHi(m: BrHi): void {
    const q = this.note(m.from);
    if (!q) return;
    const fresh = !q.ready && m.rd === 1;
    q.phone = m.ph === 1; q.ready = m.rd === 1; q.hidden = m.hd === 1; q.name = this.o.name === undefined ? '' : shownName(m.nm); q.old = m.v !== this.version();
    if (this.phase === 'play' && q.ready && !q.old && q.seat >= 0) this.played.set(q.seat, q.name || `PLAYER ${q.seat + 1}`);
    if (q.old) { if (isHostPeer(m.from) || m.from === this.runner) this.outdated = true; return; }
    // their style and partner, before the match starts: ids the game knows, nothing typed (on every page: whoever ends up running it)
    if (this.phase === 'gather' && q.seat >= 0 && (m.sc || m.sp)) {
      this.match.setPerson(personId(q.seat), { school: m.sc ? sanitizeSchool(m.sc) : null, speciesId: ADVENTURE_SPECIES_IDS.includes(m.sp ?? '') ? m.sp : null });
    }
    if (fresh && this.phase === 'gather') this.hi(true);
    if (this.running && m.ep === 0) this.full(m.from);   // somebody who has only just come
  }

  private receive(m: BrMsg, at: number): void {
    if (this.disposed) return;
    this.stats.rx += JSON.stringify(m).length;
    this.alive();
    if (m.to && m.to !== this.selfId) return;   // (an older server sends every frame to everyone)
    const q = this.note(m.from);
    if (m.k === 'hi') { this.onHi(m); return; }
    if (q?.old) return;
    if (m.k === 'b') { if (isHostPeer(m.from)) this.startAsked = true; }
    else if (m.k === 's') this.onSnap(m, at);
    else if (m.k === 'f') this.onFull(m, at);
    else if (m.k === 'n') { if (this.running) this.full(m.from); }
    else if (m.k === 'y') {
      if (!this.running && m.ep === this.ep && m.from === this.runner && this.ready && !this.hidden && this.newest && this.slowEp === this.ep) this.run(this.ep + 1);
    } else if (m.k === 'i' && this.running && q && q.seat >= 0) {
      const b = fromB64(m.d), s = b ? readSteps(b) : null;
      if (!s) return;
      const id = personId(q.seat);
      if (at - (this.heardInput.get(id) ?? -Infinity) > AWAY_MS) this.steps.set(id, new InputSteps()), this.bindSources();   // back after a while: from here on
      this.steps.get(id)?.push(s.first, s.steps);
      this.heardInput.set(id, at);
    }
  }

  private send(m: BrMsg): void {
    if (!this.linked) return;   // (the transport would keep it for later: an old step or frame is worth nothing then)
    const n = JSON.stringify(m).length;
    this.stats.tx += n;
    if (m.k === 's') this.stats.txSnap += n; else if (m.k === 'i') this.stats.txInput += n;
    this.s.sendBr(m);
  }
}
