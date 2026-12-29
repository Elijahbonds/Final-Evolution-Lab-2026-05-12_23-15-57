// lib/party/social/client.ts — the one party connection this page holds (PARTY-CHAT lane, 2026-10-13).
//
// A MODULE SINGLETON, on purpose: the root layout's PartyDock reads it, and the App Router never unloads the layout on a
// client navigation, so the party (and its voice) carries on from page to page and into every game. A FULL reload
// starts a fresh module: the dock calls resumeStored(), which reads the stored party token (persist.ts) and rejoins as
// the same member with netd's resume secret — same seat, same host crown — within RESUME_GRACE_MS.
//
// Handshake (server/netd/src/partyServer.ts): open `/party`, send p_hello with a fresh ticket from /api/party/ticket.
// An OLD netd has no /party: it answers {t:'error', reason:'room and peer required'} (or a match `welcome`) — the page
// shows "Parties need a server update" and nothing else in the app changes.
//
// Nothing said in the party is stored or logged here; the feed is state.ts's in-memory list.

import { openGroupRoom } from '@/lib/group-sessions/room8';
import { knownActivity } from '@/server/netd/src/activityLines';
import { applyFrame, EMPTY_PARTY, inParty, type PartyState, type PartyMember } from './state';
import { partySocketUrl } from './config';
import { loadBlocks, loadStoredParty, saveBlocks, storeParty, type BlockEntry } from './persist';
import { EMPTY_RUN, afterGame, nextGame, sync, type RunState } from './run';
import { onlineMode, humansFor } from '@/server/netd/src/partyRules';
import { cupAfterResult, forfeitAbsent, nextCupGame, partyCup, type CupGame } from './cup';   // lane/hoops-online: Last Form Standing with friends
import type { Cup, CupMode, CupSize } from '@/lib/hoops/lastForm';
import type { Tier } from '@/lib/babylon/core/Difficulty';

export type IceServer = { urls: string[]; username?: string; credential?: string };

export interface TicketReply { ticket: string | null; adult: boolean; iceServers: IceServer[] }

/** Socket + fetch, injectable so a test can drive the client without a network. */
export interface PartyIo {
  socket(url: string): WebSocket;
  ticket(name: string): Promise<TicketReply>;
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(h: unknown): void;
}

const browserIo = (): PartyIo => ({
  socket: (url) => new WebSocket(url),
  ticket: async (name) => {
    try {
      const r = await fetch(`/api/party/ticket?name=${encodeURIComponent(name)}`, { cache: 'no-store' });
      if (!r.ok) return { ticket: null, adult: false, iceServers: [] };
      const j = await r.json() as Partial<TicketReply>;
      return { ticket: typeof j.ticket === 'string' ? j.ticket : null, adult: j.adult === true, iceServers: Array.isArray(j.iceServers) ? j.iceServers : [] };
    } catch {
      return { ticket: null, adult: false, iceServers: [] };   // no ticket = teen rules: still a party, presets only
    }
  },
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
});

/** Reconnect waits: quick first (a blip, a reload), then patient. Gives up inside netd's resume grace. */
export const PARTY_RETRY_MS = [400, 1000, 2000, 4000, 8000, 8000];
/** lane/city-c10: the frames of the party's city presence and made-game room (server/netd/src/together.ts), handed to `tap` listeners. */
export const TOGETHER_FRAMES: ReadonlySet<string> = new Set(['p_city', 'p_city_gone', 'p_watch', 'p_made']);
const PING_MS = 20_000;

type Target = { create: true; room?: 'group' } | { code: string };

export class PartyClient {
  private state: PartyState;
  private listeners = new Set<() => void>();
  private ws: WebSocket | null = null;
  private target: Target | null = null;
  private resume: string | null = null;
  private name = '';
  private retries = 0;
  private gotFrame = false;
  private closedByUs = false;
  private timer: unknown = null;
  private ping: unknown = null;
  private sentBlocks = new Set<string>();
  private blocks: BlockEntry[] = [];
  private activity: string | null = null;
  iceServers: IceServer[] = [];
  /** Voice signaling frames (p_sig), for voice.ts. */
  onSignal: ((from: string, data: Record<string, unknown>) => void) | null = null;
  /** Every state change after a frame, for voice.ts to follow who is in voice. */
  onState: ((s: PartyState) => void) | null = null;
  /** lane/online-play: "winners stay on" — the court's line, kept on this page (the host's is the one that counts). */
  run: RunState = EMPTY_RUN;
  /** Owner default (2026-11-17): the run's rule is winners stay on. The host can switch it off for a plain start. */
  runOn = true;
  /** The last "Start together" this page was in: its match room, so a match result can be told to the party. */
  private lastRoom: string | null = null;
  /** lane/hoops-online (bracket1): the bracket game this host page started together, waiting for its p_result. */
  private cupGame: CupGame | null = null;
  private cupSentTo = '';
  /** lane/city-c10: listeners for the Together frames (p_city, p_city_gone, p_watch, p_made). */
  private taps = new Set<(f: Record<string, unknown>) => void>();
  /** lane/city-c10: hear the Together frames (lib/party/social/together.ts). Returns the way to stop. */
  tap(fn: (f: Record<string, unknown>) => void): () => void { this.taps.add(fn); return () => { this.taps.delete(fn); }; }

  constructor(private io: PartyIo = browserIo(), private url: string | null = partySocketUrl()) {
    this.state = { ...EMPTY_PARTY, status: url ? 'idle' : 'unavailable' };
    if (typeof window !== 'undefined') {
      this.blocks = loadBlocks();
      // a reload or a tab switch: the token is fresh at the moment the page goes away
      if (typeof window.addEventListener === 'function') {
        window.addEventListener('pagehide', () => this.touchStored());
        // lane/online-play: a game started together ended — tell the party who won (party2 netd; an older one ignores it)
        window.addEventListener('fel:net-result', (ev) => this.reportResult((ev as CustomEvent).detail));
      }
    }
  }

  // ── the external store React reads (useSyncExternalStore) ──
  getState = (): PartyState => this.state;
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  private set(next: PartyState): void {
    if (next === this.state) return;
    this.state = next;
    this.listeners.forEach((fn) => fn());
    this.onState?.(next);
  }
  /** Patch local-only fields (a notice dismissed, a decline). */
  patch(p: Partial<PartyState>): void { this.set({ ...this.state, ...p }); }

  blockedPubs(): Set<string> { return new Set(this.blocks.map((b) => b.pub)); }
  blockList(): BlockEntry[] { return [...this.blocks]; }

  // ── joining ──
  create(name: string): void { this.open({ create: true }, name, null); }
  /** group-session room (lib/group-sessions/room8.ts, off): ask the server for the room of eight. A netd without it, or with it
   *  switched off, ignores the word and makes a normal party; `partyCap(state)` says which one you got. */
  createGroupRoom(name: string): void { this.open({ create: true, room: 'group' }, name, null); }
  /** The room a group training session opens: the room of eight when NEXT_PUBLIC_GROUP_ROOM_ON is "1", a normal party otherwise. */
  createSessionRoom(name: string): void { openGroupRoom(this, name); }
  join(code: string, name: string): void { this.open({ code }, name, null); }

  /** After a full reload: rejoin the stored party as the same member. True when there was one to rejoin. */
  resumeStored(name: string): boolean {
    if (inParty(this.state)) return true;
    const p = loadStoredParty(this.io.now());
    if (!p) return false;
    this.open({ code: p.code }, name, p.resume);
    return true;
  }

  private open(target: Target, name: string, resume: string | null): void {
    if (!this.url) { this.set({ ...EMPTY_PARTY, status: 'unavailable' }); return; }
    this.teardown();
    this.target = target; this.name = name; this.resume = resume; this.retries = 0; this.closedByUs = false;
    this.sentBlocks.clear();
    this.set({ ...EMPTY_PARTY, status: 'connecting' });
    void this.connect();
  }

  private async connect(): Promise<void> {
    const t = await this.io.ticket(this.name);
    if (this.closedByUs || !this.target || !this.url) return;
    this.iceServers = t.iceServers;
    const ws = this.io.socket(this.url);
    this.ws = ws;
    this.gotFrame = false;
    ws.onopen = () => {
      const hello: Record<string, unknown> = { t: 'p_hello', v: 1, ticket: t.ticket, name: this.name };
      if ('create' in this.target!) { hello.create = true; if (this.target!.room) hello.room = this.target!.room; } else hello.code = this.target!.code;
      if (this.resume) hello.resume = this.resume;
      ws.send(JSON.stringify(hello));
    };
    ws.onmessage = (ev) => {
      let f: Record<string, unknown>;
      try { f = JSON.parse(String(ev.data)); } catch { return; }
      if (!f || typeof f !== 'object') return;
      this.onFrame(ws, f);
    };
    ws.onclose = () => { if (this.ws === ws) this.onClosed(); };
    ws.onerror = () => { /* onclose follows */ };
  }

  private onFrame(ws: WebSocket, f: Record<string, unknown>): void {
    if (ws !== this.ws) return;
    const first = !this.gotFrame;
    this.gotFrame = true;
    // AN OLD NETD: no party path. Its legacy room answers with `error` ("room and peer required") or a match `welcome`.
    if (first && (f.t === 'error' || f.t === 'welcome')) {
      this.closedByUs = true;
      ws.close();
      this.ws = null;
      this.set({ ...EMPTY_PARTY, status: 'outdated', notice: 'Parties need a server update. Everything else works as usual.' });
      return;
    }
    if (f.t === 'p_sig') {
      const from = typeof f.from === 'string' ? f.from : '';
      if (from && f.data && typeof f.data === 'object') this.onSignal?.(from, f.data as Record<string, unknown>);
      return;
    }
    if (f.t === 'p_pong') return;
    // lane/city-c10 (city1, made1; additive): the Together frames go to their listeners (lib/party/social/together.ts), never into
    // the party's state — and so does an older party server's "unknown message" answer to one of them (they fall back to solo,
    // quietly: no notice on the party bar)
    if (TOGETHER_FRAMES.has(f.t as string) || (f.t === 'p_error' && f.code === 'unknown_message' && TOGETHER_FRAMES.has(f.got as string))) {
      this.taps.forEach((fn) => fn(f));
      return;
    }
    if (f.t === 'p_welcome') {
      this.retries = 0;
      this.resume = typeof f.resume === 'string' ? f.resume : this.resume;
      const code = typeof f.code === 'string' ? f.code : '';
      this.target = { code };
      if (this.resume) storeParty({ code, resume: this.resume, at: this.io.now() });
      this.startPing();
    }
    const ended = f.t === 'p_refused' || f.t === 'p_kicked' || f.t === 'p_denied';
    if (ended) { this.closedByUs = true; storeParty(null); }
    this.set(applyFrame(this.state, f, this.blockedPubs(), this.io.now()));
    if (f.t === 'p_start' && typeof f.room === 'string') this.lastRoom = f.room;
    if (f.t === 'p_result') {
      const r = this.state.lastResult;
      if (r && !this.cupGame) this.run = afterGame(sync(this.run, this.state.members.map((m) => m.peer)), r.winners, r.losers);   // a bracket game is the bracket's, not the line's
      // lane/hoops-online: the bracket game in play ended — it decides its bracket game (host page)
      if (r && this.cupGame && this.state.cup && this.state.you === this.state.host) {
        const next = cupAfterResult(this.state.cup, this.cupGame, r);
        this.cupGame = null;
        this.setCup({ ...next, playing: null });
      }
    }
    if (f.t === 'p_state') {
      this.run = sync(this.run, this.state.members.filter((m) => m.connected).map((m) => m.peer));
      this.syncBlocks();
      // re-state what this page is doing only when the server's copy differs (a resume, a new party): sending it on
      // every p_state would loop — p_status makes the server send everyone a fresh p_state
      const mine = this.state.members.find((m) => m.peer === this.state.you);
      if (mine && (mine.activity ?? null) !== this.activity) this.send({ t: 'p_status', activity: this.activity });
      if (this.resume && this.state.code) storeParty({ code: this.state.code, resume: this.resume, at: this.io.now() });
      // lane/hoops-online: someone new in the party sees the host's bracket too (sent again only when who is here changes)
      if (this.state.cup && this.state.you === this.state.host) {
        const here = this.state.members.filter((m) => m.connected).map((m) => m.peer).sort().join(',');
        if (here !== this.cupSentTo) { this.cupSentTo = here; this.send({ t: 'p_cup', cup: this.state.cup }); }
      }
    }
    if (ended) this.teardown();
  }

  private onClosed(): void {
    this.ws = null;
    this.stopPing();
    if (this.closedByUs) return;
    if (this.state.status === 'outdated') return;
    // never opened a party at all (wrong URL, server down): say so after the retries
    if (this.retries >= PARTY_RETRY_MS.length) {
      storeParty(null);
      this.set({ ...EMPTY_PARTY, status: 'ended', notice: "Can't reach the party server right now. Check your connection and try again." });
      return;
    }
    const wait = PARTY_RETRY_MS[this.retries++];
    if (inParty(this.state)) this.set({ ...this.state, status: 'reconnecting' });
    this.timer = this.io.setTimeout(() => { this.timer = null; void this.connect(); }, wait);
  }

  private startPing(): void {
    this.stopPing();
    // the stored token's clock is "last known alive", not "last change": a quiet party must still resume after a reload
    const beat = () => { this.send({ t: 'p_ping' }); this.touchStored(); this.ping = this.io.setTimeout(beat, PING_MS); };
    this.ping = this.io.setTimeout(beat, PING_MS);
  }
  /** Mark the stored party token alive now (a ping, a page hide). */
  touchStored(): void {
    if (this.resume && this.state.code && (this.state.status === 'live' || this.state.status === 'waiting')) {
      storeParty({ code: this.state.code, resume: this.resume, at: this.io.now() });
    }
  }
  private stopPing(): void { if (this.ping) this.io.clearTimeout(this.ping); this.ping = null; }

  private teardown(): void {
    if (this.timer) this.io.clearTimeout(this.timer);
    this.timer = null;
    this.stopPing();
    const ws = this.ws;
    this.ws = null;
    if (ws) { ws.onclose = null; ws.onmessage = null; try { ws.close(); } catch { /* closing */ } }
  }

  send(msg: Record<string, unknown>): boolean {
    const ws = this.ws;
    if (!ws || ws.readyState !== 1) return false;
    ws.send(JSON.stringify(msg));
    return true;
  }

  leave(): void {
    this.send({ t: 'p_leave' });
    this.closedByUs = true;
    storeParty(null);
    this.teardown();
    this.target = null; this.resume = null;
    this.set({ ...EMPTY_PARTY, status: this.url ? 'idle' : 'unavailable' });
  }

  /** "Back to the hub" after an ended party: clears the notice. */
  reset(): void { if (!inParty(this.state)) this.set({ ...EMPTY_PARTY, status: this.url ? 'idle' : 'unavailable' }); }

  // ── what a member does ──
  chat(text: string): boolean { return this.send({ t: 'p_chat', text }); }
  quick(id: string): boolean { return this.send({ t: 'p_quick', id }); }
  emote(id: string): boolean { return this.send({ t: 'p_emote', id }); }
  kick(peer: string): boolean { return this.send({ t: 'p_kick', peer }); }
  makeHost(peer: string): boolean { return this.send({ t: 'p_host', peer }); }
  admit(peer: string): boolean { return this.send({ t: 'p_admit', peer }); }
  deny(peer: string): boolean { return this.send({ t: 'p_deny', peer }); }
  report(peer: string, reason: string): boolean { return this.send({ t: 'p_report', peer, reason }); }
  /** "Start together". With winners stay on (and a party2 server), the order is the run's: the court's holders, then who is next
   *  up. An older server ignores `order` and seats the host first, then join order, as before. */
  startTogether(mode: string): boolean {
    const m = onlineMode(mode);
    const order = this.runOn && m && this.supports('party2') ? nextGame(this.run, humansFor(m, this.state.features)).order : undefined;
    return this.send(order ? { t: 'p_start', mode, order } : { t: 'p_start', mode });
  }
  /** Does the party server speak this (p_welcome `features`)? */
  supports(feature: string): boolean { return this.state.features.includes(feature); }
  /** The next game of the run, for the host's card. */
  nextUp(mode: string): ReturnType<typeof nextGame> | null {
    const m = onlineMode(mode);
    return m ? nextGame(this.run, humansFor(m, this.state.features)) : null;
  }
  /** A game started together ended (lib/net/play.ts announces it on this page): the winning seats go to netd. */
  reportResult(d: { room?: unknown; winners?: unknown; score?: unknown } | null | undefined): void {
    if (!d || typeof d.room !== 'string' || d.room !== this.lastRoom || !this.supports('party2')) return;
    this.send({ t: 'p_result', room: d.room, winners: Array.isArray(d.winners) ? d.winners : [], score: d.score });
  }
  cancelStart(): boolean { return this.send({ t: 'p_start_cancel' }); }

  // ── LAST FORM STANDING with friends (lane/hoops-online, bracket1): the host's page keeps the bracket ──
  private setCup(c: Cup | null): void {
    this.set({ ...this.state, cup: c });
    if (this.state.you === this.state.host) {
      this.cupSentTo = this.state.members.filter((m) => m.connected).map((m) => m.peer).sort().join(',');
      this.send({ t: 'p_cup', cup: c });
    }
  }
  /** Host: draw a bracket for the members here (one each, the host first), bots for the rest. False without bracket1 or as a guest. */
  startCup(mode: CupMode, size: CupSize, tier: Tier): boolean {
    if (this.state.you !== this.state.host || !this.supports('bracket1')) return false;
    const members = this.state.members.filter((m) => m.connected).sort((a, b) => (a.peer === this.state.host ? -1 : b.peer === this.state.host ? 1 : 0));
    const seed = this.io.now() & 0x7fffffff;
    this.cupGame = null;
    this.setCup(partyCup({ id: `pc${seed.toString(36)}`, mode, size, members: members.map((m) => ({ peer: m.peer, name: m.name })), tier, seed }));
    return true;
  }
  /** Host: start the bracket's next game together — only that game's people seated (a member who left forfeits). */
  playCup(): boolean {
    const c = this.state.cup;
    if (!c || this.state.you !== this.state.host || !this.supports('bracket1')) return false;
    const present = new Set(this.state.members.filter((m) => m.connected).map((m) => m.peer));
    const cur = forfeitAbsent(c, present);
    const g = nextCupGame(cur, present);
    if (!g) { if (cur !== c) this.setCup(cur); return false; }
    this.cupGame = g;
    this.setCup({ ...cur, playing: g.index });
    return this.send({ t: 'p_start', mode: cur.mode, order: g.order, humans: g.humans });
  }
  /** Host: put the bracket away (for everyone). */
  endCup(): void { this.cupGame = null; if (this.state.you === this.state.host) this.setCup(null); else this.set({ ...this.state, cup: null }); }
  decline(): void {
    const s = this.state.start;
    if (!s || s.declined) return;
    this.send({ t: 'p_decline', id: s.id });
    this.set({ ...this.state, start: { ...s, declined: true } });
  }
  /** What this page is doing ("Playing Downtown"), for everyone's member list. Sent only on a change. */
  setActivity(line: string | null): void {
    const text = knownActivity(line);
    if (text === this.activity) return;
    this.activity = text;
    if (this.state.status === 'live') this.send({ t: 'p_status', activity: text });
  }

  /** Block: the server stops their lines and voice reaching you, this page hides them, and it is remembered. */
  block(m: Pick<PartyMember, 'pub' | 'name'>): void {
    if (!m.pub || this.blocks.some((b) => b.pub === m.pub)) return;
    this.blocks = [...this.blocks, { pub: m.pub, name: m.name }];
    saveBlocks(this.blocks);
    this.send({ t: 'p_block', pub: m.pub });
    this.sentBlocks.add(m.pub);
    // their lines already on screen go too
    const peers = new Set(this.state.members.filter((x) => x.pub === m.pub).map((x) => x.peer));
    this.set({ ...this.state, feed: this.state.feed.filter((f) => !f.from || !peers.has(f.from)) });
  }
  unblock(pub: string): void {
    this.blocks = this.blocks.filter((b) => b.pub !== pub);
    saveBlocks(this.blocks);
    this.sentBlocks.delete(pub);
    this.send({ t: 'p_unblock', pub });
    this.listeners.forEach((fn) => fn());
  }
  /** A remembered block reaches the server again whenever that person is in the party (a new party, a resume). */
  private syncBlocks(): void {
    const blocked = this.blockedPubs();
    for (const m of this.state.members) {
      if (m.peer !== this.state.you && blocked.has(m.pub) && !this.sentBlocks.has(m.pub)) {
        if (this.send({ t: 'p_block', pub: m.pub })) this.sentBlocks.add(m.pub);
      }
    }
  }
}

let singleton: PartyClient | null = null;
/** The page's one party connection (created on first use, in the browser only). */
export function partyClient(): PartyClient {
  if (!singleton) singleton = new PartyClient();
  return singleton;
}
/** Tests only: replace the singleton. */
export function __setPartyClient(c: PartyClient | null): void { singleton = c; }
