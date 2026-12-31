// fel-netd — the PSN-style party, as a pure state machine (PARTY-CHAT lane, 2026-10-13).
//
// No sockets, no timers, no randomness of its own (the caller passes `rand`): index.ts moves bytes, this decides. Every
// rule the owner set for a party is enforced HERE, server-side, and unit-tested without opening a port
// (tests/party-chat/netd-party.test.ts):
//
//   - up to PARTY_MAX (6, netd MAX_PLAYERS) people, counting anyone waiting at the door;
//   - the server names every member (peer ids are assigned here, never chosen by a client) and stamps every relayed
//     message with the sender, so nobody can speak as somebody else;
//   - the host is the first in; when the host leaves (or their grace runs out) the longest-present member takes over —
//     the party outlives anyone's browser, like a netd room;
//   - only the host kicks, transfers the crown, lets people in, and starts a game; a kicked account cannot come back to
//     that party;
//   - TEENS (no valid adult ticket: under 18, unknown age, a guest): presets and emotes only, never free text, never
//     voice — refused here, not hidden in a client; and a party with a teen in it is INVITE-ONLY: a new arrival knocks
//     and the host lets them in (owner: "friends-only (invited) parties");
//   - rate limits per member per kind (partyRules RATE);
//   - nothing is stored: chat is relayed and forgotten. There is no history to hand a late joiner.
//
// Owner decisions: PSN-style party (2026-10-09), in the lane brief.

import { knownActivity } from './activityLines.js';
import { handleGround } from './ground.js';   // lane/world-change: additive
import { handleTogether, togetherGone, type MadeRoom, type TogetherHelpers } from './together.js';   // lane/city-c10: additive
import {
  PARTY_MAX, RESUME_GRACE_MS, KNOCK_MAX, KNOCK_TTL_MS, START_COUNTDOWN_MS,
  cleanPartyName, cleanChatText, quickLine, emoteById, onlineModeGated, takeToken, freshBucket, REPORT_REASON_IDS,
  type Bucket, type RateKind, CUP_MAX_CHARS,
} from './partyRules.js';

export interface Claims { uid: string | null; pub: string; name: string; adult: boolean }

export interface Member {
  peer: string;
  /** The secret a reconnecting page presents to take this place back. Only ever sent to this member. */
  resume: string;
  uid: string | null;
  pub: string;
  name: string;
  adult: boolean;
  /** Join order: 1, 2, 3… Host transfer and "Start together" seats follow it. */
  seq: number;
  connected: boolean;
  goneAt: number | null;
  /** False while knocking at an invite-only party. */
  admitted: boolean;
  knockAt: number | null;
  voice: boolean;
  muted: boolean;
  deafened: boolean;
  /** "Playing Downtown", or null in the menus. Short, from the client, cleaned. */
  activity: string | null;
  /** Pubs this member blocked: the server stops relaying their chat to this member, and any voice between them. */
  blocks: Set<string>;
  buckets: Partial<Record<RateKind, Bucket>>;
  /** lane/city-c10 (city1): in /play/city (a flag only; no position is kept). Absent = not. */
  city?: boolean;
  /** lane/world-change (ground1): the place whose ground they share (its name only). Absent = none. */
  ground?: string;
  /** lane/homes-cities (p_home): their door is open to the party; who has asked to see the home and not had it yet. Absent = shut. The home itself is never kept. */
  home?: Set<string>;
}

export interface StartPlan {
  id: string;
  mode: string;
  room: string;
  at: number;
  /** peer → the peer id this member joins the match under (null = sitting this one out: the mode is full). */
  seats: Map<string, string | null>;
  declined: Set<string>;
  /** lane/online-play (party2): the match's result has been announced (one per start). */
  resulted?: boolean;
}

export interface Party {
  code: string;
  createdAt: number;
  host: string | null;
  members: Map<string, Member>;
  /** Pubs the host kicked: that account cannot rejoin this party. */
  banned: Set<string>;
  seq: number;
  start: StartPlan | null;
  emptySince: number | null;
  /** lane/city-c10 (made1): the party's made-game room, in memory only. Absent = none. */
  made?: MadeRoom | null;
  /** five-on-five slice 1: this party's cap (partyRules partyMaxFor: ten for a 5-on-5 party on a netd with it on). Absent = PARTY_MAX. */
  max?: number;
}

/** The most people this party holds, counting anyone at the door. */
export const partyMax = (p: Pick<Party, 'max'>): number => p.max ?? PARTY_MAX;

/** A frame to send: to these peers. */
export interface Out { to: string[]; msg: Record<string, unknown> }
export interface Effects { out: Out[]; close: string[] }

const none = (): Effects => ({ out: [], close: [] });

export function createParty(code: string, now: number, max: number = PARTY_MAX): Party {
  return { code, createdAt: now, host: null, members: new Map(), banned: new Set(), seq: 0, start: null, emptySince: now, ...(max !== PARTY_MAX ? { max } : {}) };
}

const admitted = (p: Party): Member[] => [...p.members.values()].filter((m) => m.admitted);
const knocking = (p: Party): Member[] => [...p.members.values()].filter((m) => !m.admitted);
const live = (p: Party): Member[] => admitted(p).filter((m) => m.connected);

/** A party with a teen in it lets nobody in without the host. */
export function inviteOnly(p: Party): boolean {
  return admitted(p).some((m) => !m.adult);
}

/** What this member may do. Derived from the ticket, never from anything the client sends. */
export function rights(m: Pick<Member, 'adult'>): { text: boolean; voice: boolean } {
  return { text: m.adult, voice: m.adult };
}

// ── the view each member is sent ──────────────────────────────────────────────────────────────────────────────────

export function stateFor(p: Party, peer: string): Record<string, unknown> {
  const me = p.members.get(peer);
  if (!me) return { t: 'p_gone' };
  if (!me.admitted) return { t: 'p_wait', code: p.code, you: peer, name: me.name };
  const isHost = p.host === peer;
  return {
    t: 'p_state',
    code: p.code,
    you: peer,
    host: p.host,
    inviteOnly: inviteOnly(p),
    // NO age of anyone else is sent: only what THIS member may do
    me: { name: me.name, pub: me.pub, ...rights(me) },
    members: admitted(p).sort((a, b) => a.seq - b.seq).map((m) => ({
      peer: m.peer, name: m.name, pub: m.pub, host: m.peer === p.host, connected: m.connected,
      voice: m.voice, muted: m.muted, deafened: m.deafened, activity: m.activity,
    })),
    knocking: isHost ? knocking(p).map((m) => ({ peer: m.peer, name: m.name })) : [],
    max: partyMax(p),
  };
}

/** Everyone's view, as frames. */
export function broadcastState(p: Party): Out[] {
  return [...p.members.values()].filter((m) => m.connected).map((m) => ({ to: [m.peer], msg: stateFor(p, m.peer) }));
}

// ── joining and leaving ───────────────────────────────────────────────────────────────────────────────────────────

export type ConnectResult =
  | { ok: true; member: Member; resumed: boolean; effects: Effects }
  | { ok: false; reason: 'full' | 'banned' | 'door_full' | 'not_found' };

export interface ConnectArgs {
  /** Verified ticket claims, or null (guest / unknown age / bad ticket: teen rules). */
  claims: Claims | null;
  /** A guest's typed name (ignored when a ticket names the person). */
  guestName?: string;
  /** A resume secret from an earlier connection. */
  resume?: string | null;
}

export function connect(p: Party, a: ConnectArgs, now: number, rand: () => string): ConnectResult {
  // 1. TAKE A PLACE BACK: a reload, a network switch. Same member, same host crown.
  if (a.resume) {
    const back = [...p.members.values()].find((m) => m.resume === a.resume);
    if (back) {
      back.connected = true; back.goneAt = null;
      // the ticket may have been refreshed since: an age or a name can only come from it
      if (a.claims && a.claims.pub === back.pub) { back.adult = a.claims.adult; back.name = cleanPartyName(a.claims.name) || back.name; }
      if (!rights(back).voice) back.voice = false;
      p.emptySince = null;
      return { ok: true, member: back, resumed: true, effects: { out: broadcastState(p), close: [] } };
    }
  }
  const pub = a.claims?.pub ?? `g${rand()}`;
  if (p.banned.has(pub)) return { ok: false, reason: 'banned' };
  if (p.members.size >= partyMax(p)) return { ok: false, reason: 'full' };
  const adult = a.claims?.adult === true;
  const first = admitted(p).length === 0;
  const mustKnock = !first && (!adult || inviteOnly(p));
  if (mustKnock && knocking(p).length >= KNOCK_MAX) return { ok: false, reason: 'door_full' };
  const m: Member = {
    peer: `m${rand()}`, resume: `${rand()}${rand()}${rand()}`, uid: a.claims?.uid ?? null, pub,
    name: cleanPartyName(a.claims?.name || a.guestName) || 'PLAYER', adult,
    seq: ++p.seq, connected: true, goneAt: null, admitted: !mustKnock, knockAt: mustKnock ? now : null,
    voice: false, muted: false, deafened: false, activity: null, blocks: new Set(), buckets: {},
  };
  p.members.set(m.peer, m);
  p.emptySince = null;
  if (first) p.host = m.peer;
  return { ok: true, member: m, resumed: false, effects: { out: broadcastState(p), close: [] } };
}

/** The longest-present admitted member, preferring someone whose page is connected. */
function nextHost(p: Party, except: string): string | null {
  const pool = admitted(p).filter((m) => m.peer !== except).sort((a, b) => a.seq - b.seq);
  return (pool.find((m) => m.connected) ?? pool[0])?.peer ?? null;
}

/** Take a member out for good (leave, kick, grace expired). Hands the crown on when it was theirs. */
export function remove(p: Party, peer: string, now: number): Effects {
  const m = p.members.get(peer);
  if (!m) return none();
  if (p.host === peer) p.host = nextHost(p, peer);
  p.members.delete(peer);
  if (p.start) p.start.seats.delete(peer);
  const fx: Effects = { out: [], close: [] };
  fx.out.push(...togetherGone(p, peer, TOGETHER).out);   // lane/city-c10: out of the made room too
  // a voice peer leaving: everyone tears down that connection now, not when ICE notices
  fx.out.push({ to: live(p).map((x) => x.peer), msg: { t: 'p_left', peer, name: m.name } });
  if (p.members.size === 0) p.emptySince = now;
  fx.out.push(...broadcastState(p));
  return fx;
}

/** The socket went away. The place is kept for RESUME_GRACE_MS (a knock is simply dropped). */
export function disconnect(p: Party, peer: string, now: number): Effects {
  const m = p.members.get(peer);
  if (!m) return none();
  if (!m.admitted) { p.members.delete(peer); return { out: broadcastState(p), close: [] }; }
  // voice is NOT switched off: the audio is peer-to-peer and outlives a signaling blip; the page re-states its voice
  // when it resumes, and p_left ends it everywhere if the grace runs out
  m.connected = false; m.goneAt = now;
  m.city = false;   // lane/city-c10: a page that comes back says again where it is (its friends drop a gone member's figure on p_state)
  return { out: broadcastState(p), close: [] };
}

/** Grace expiries and stale knocks. Run on a timer. */
export function sweep(p: Party, now: number): Effects {
  const fx: Effects = { out: [], close: [] };
  for (const m of [...p.members.values()]) {
    if (!m.admitted && m.knockAt !== null && now - m.knockAt > KNOCK_TTL_MS) {
      p.members.delete(m.peer);
      fx.out.push({ to: [m.peer], msg: { t: 'p_denied', reason: 'timeout' } });
      fx.close.push(m.peer);
      fx.out.push(...broadcastState(p));
      continue;
    }
    if (!m.connected && m.goneAt !== null && now - m.goneAt > RESUME_GRACE_MS) {
      const r = remove(p, m.peer, now);
      fx.out.push(...r.out);
    }
  }
  return fx;
}

/** Empty for longer than a reload takes: the party is over. */
export function isPartyCollectable(p: Party, now: number): boolean {
  return p.members.size === 0 && p.emptySince !== null && now - p.emptySince > RESUME_GRACE_MS;
}

// ── messages from a member ────────────────────────────────────────────────────────────────────────────────────────

const err = (peer: string, code: string, extra?: Record<string, unknown>): Effects =>
  ({ out: [{ to: [peer], msg: { t: 'p_error', code, ...extra } }], close: [] });

function limited(m: Member, kind: RateKind, now: number): boolean {
  const b = (m.buckets[kind] ??= freshBucket(kind, now));
  return !takeToken(b, kind, now);
}

/** Admitted, connected members who have not blocked `from` (and whom `from` has not blocked). */
function audience(p: Party, from: Member, filter?: (m: Member) => boolean): string[] {
  return live(p)
    .filter((m) => m.peer !== from.peer && !m.blocks.has(from.pub) && !from.blocks.has(m.pub))
    .filter((m) => (filter ? filter(m) : true))
    .map((m) => m.peer);
}

/**
 * One frame from `peer`. `msg` is untrusted JSON. Returns what to send and whom to disconnect. Anything unknown,
 * malformed, not allowed or over a rate limit is answered with a p_error to the sender only, and nothing is relayed.
 */
export function handle(p: Party, peer: string, msg: Record<string, unknown>, now: number, rand: () => string, env: PartyEnv = { seal: null }): Effects {
  const me = p.members.get(peer);
  if (!me || !me.connected) return none();
  const t = msg.t;
  // a knocking member can only leave
  if (!me.admitted && t !== 'p_leave') return err(peer, 'waiting');
  const isHost = p.host === peer;

  switch (t) {
    case 'p_leave': {
      const fx = remove(p, peer, now);
      fx.close.push(peer);
      return fx;
    }

    // ── host controls ──
    case 'p_kick': case 'p_host': case 'p_admit': case 'p_deny': {
      if (!isHost) return err(peer, 'host_only');
      if (limited(me, 'control', now)) return err(peer, 'slow_down');
      const target = typeof msg.peer === 'string' ? p.members.get(msg.peer) : undefined;
      if (!target || target.peer === peer) return err(peer, 'no_such_member');
      if (t === 'p_kick') {
        if (!target.admitted) return err(peer, 'no_such_member');
        p.banned.add(target.pub);
        const fx = remove(p, target.peer, now);
        fx.out.unshift({ to: [target.peer], msg: { t: 'p_kicked' } });
        fx.close.push(target.peer);
        return fx;
      }
      if (t === 'p_host') {
        if (!target.admitted) return err(peer, 'no_such_member');
        p.host = target.peer;
        return { out: broadcastState(p), close: [] };
      }
      if (t === 'p_admit') {
        if (target.admitted) return err(peer, 'no_such_member');
        if (admitted(p).length >= partyMax(p)) return err(peer, 'full');
        target.admitted = true; target.knockAt = null;
        return { out: broadcastState(p), close: [] };
      }
      // p_deny
      if (target.admitted) return err(peer, 'no_such_member');
      p.members.delete(target.peer);
      return { out: [{ to: [target.peer], msg: { t: 'p_denied', reason: 'host' } }, ...broadcastState(p)], close: [target.peer] };
    }

    case 'p_status': {
      if (limited(me, 'status', now)) return err(peer, 'slow_down');
      const line = knownActivity(msg.activity);
      if (line === me.activity) return { out: [], close: [] };   // nothing new: a page that re-sends a refused line gets no p_state to answer
      me.activity = line;
      return { out: broadcastState(p), close: [] };
    }

    default:
      return handleMore(p, me, isHost, msg, now, rand, env);
  }
}


/** What the socket shell lends the state machine: the report sealer (ticket.ts sealSlip, or null with no secret). */
export interface PartyEnv { seal: ((slip: { reporterUid: string | null; reportedUid: string | null; reportedName: string; code: string; reason: string; at: number }) => string) | null;
  /** five-on-five slice 1: this netd was started with NETD_FIVE_ON=1 (absent / false: 5-on-5 is `bad_mode`, as on every build before it). */
  fiveOn?: boolean;
  /** lane/world-change: this netd was started with NETD_GROUND_ON=1 (absent / false: p_ground is `unknown_message`). */
  groundOn?: boolean;
  /** netd-redeploy (signed seats): signs "this page was given `peer` in match room `room`" (ticket.ts signSeat), or absent / null with
   *  no secret configured. Every frame that hands out a seat carries the ticket beside it as `st`; a page built before it ignores it. */
  seat?: ((room: string, peer: string) => string | null) | null }

const SIG_KINDS = new Set(['offer', 'answer', 'ice', 'bye']);
const SIG_MAX_CHARS = 12_000;
const BLOCKS_MAX = 200;

/** Chat, voice and "Start together". */
function handleMore(p: Party, me: Member, isHost: boolean, msg: Record<string, unknown>, now: number, rand: () => string, env: PartyEnv): Effects {
  const peer = me.peer;
  switch (msg.t) {
    // ── words ──
    case 'p_chat': {
      // TEENS NEVER PUT FREE TEXT IN A PARTY. Refused here: the line is not relayed to anyone, in any form.
      if (!rights(me).text) return err(peer, 'text_adults_only');
      if (limited(me, 'chat', now)) return err(peer, 'slow_down');
      const text = cleanChatText(msg.text);
      if (!text) return err(peer, 'bad_text');
      const line = { t: 'p_chat', id: rand(), from: peer, name: me.name, text, at: now };
      // free text reaches adults only: a teen's party view is presets and emotes
      return { out: [{ to: audience(p, me, (m) => rights(m).text), msg: line }, { to: [peer], msg: { ...line, self: true } }], close: [] };
    }
    case 'p_quick': case 'p_emote': {
      const ok = msg.t === 'p_quick' ? quickLine(msg.id) : emoteById(msg.id);
      if (!ok) return err(peer, 'bad_preset');
      if (limited(me, 'quick', now)) return err(peer, 'slow_down');
      const line = { t: msg.t, id: ok.id, key: rand(), from: peer, name: me.name, at: now };
      return { out: [{ to: audience(p, me), msg: line }, { to: [peer], msg: { ...line, self: true } }], close: [] };
    }

    // ── block and report ──
    case 'p_block': case 'p_unblock': {
      const pub = typeof msg.pub === 'string' ? msg.pub.slice(0, 40) : '';
      if (!pub || pub === me.pub) return err(peer, 'no_such_member');
      if (msg.t === 'p_unblock') { me.blocks.delete(pub); return none(); }
      if (me.blocks.size >= BLOCKS_MAX) return err(peer, 'too_many_blocks');
      me.blocks.add(pub);
      // any voice between the two ends now, on both sides
      const them = [...p.members.values()].filter((m) => m.pub === pub).map((m) => m.peer);
      return { out: them.length ? [{ to: them, msg: { t: 'p_sig', from: peer, data: { kind: 'bye' } } }] : [], close: [] };
    }
    case 'p_report': {
      if (limited(me, 'control', now)) return err(peer, 'slow_down');
      const target = typeof msg.peer === 'string' ? p.members.get(msg.peer) : undefined;
      if (!target || target.peer === peer) return err(peer, 'no_such_member');
      const reason = (REPORT_REASON_IDS as readonly string[]).includes(msg.reason as string) ? (msg.reason as string) : 'other';
      const slip = env.seal ? env.seal({ reporterUid: me.uid, reportedUid: target.uid, reportedName: target.name, code: p.code, reason, at: now }) : null;
      return { out: [{ to: [peer], msg: { t: 'p_report_slip', peer: target.peer, slip } }], close: [] };
    }

    // ── voice ──
    case 'p_voice': {
      // TEENS NEVER GET VOICE. The flag cannot be set, so no member ever sees them as a voice peer, and p_sig refuses them.
      if (!rights(me).voice) return err(peer, 'voice_adults_only');
      if (limited(me, 'status', now)) return err(peer, 'slow_down');
      const wasOn = me.voice;
      me.voice = msg.on === true;
      me.muted = msg.muted === true;
      me.deafened = msg.deafened === true;
      const fx: Effects = { out: broadcastState(p), close: [] };
      if (wasOn && !me.voice) fx.out.push({ to: live(p).filter((m) => m.voice && m.peer !== peer).map((m) => m.peer), msg: { t: 'p_sig', from: peer, data: { kind: 'bye' } } });
      return fx;
    }
    case 'p_sig': {
      if (!rights(me).voice || !me.voice) return err(peer, 'voice_adults_only');
      const target = typeof msg.to === 'string' ? p.members.get(msg.to) : undefined;
      // the other end must be an admitted, connected adult with voice on, and neither may have blocked the other
      if (!target || !target.admitted || !target.connected || !rights(target).voice || !target.voice) return err(peer, 'no_voice_peer');
      if (target.blocks.has(me.pub) || me.blocks.has(target.pub)) return err(peer, 'no_voice_peer');
      const data = msg.data as Record<string, unknown> | null;
      if (!data || typeof data !== 'object' || !SIG_KINDS.has(data.kind as string)) return err(peer, 'bad_signal');
      if (JSON.stringify(data).length > SIG_MAX_CHARS) return err(peer, 'bad_signal');
      if (limited(me, 'signal', now)) return err(peer, 'slow_down');
      return { out: [{ to: [target.peer], msg: { t: 'p_sig', from: peer, data } }], close: [] };
    }

    // ── "Start together" ──
    case 'p_start': {
      if (!isHost) return err(peer, 'host_only');
      if (limited(me, 'control', now)) return err(peer, 'slow_down');
      const mode = onlineModeGated(msg.mode, env.fiveOn === true);   // five-on-five slice 1: 5-on-5 only on a netd with it switched on
      if (!mode) return err(peer, 'bad_mode');
      if (p.start && now < p.start.at) return err(peer, 'starting');
      // the host first, then join order — unless the host names an ORDER (party2, "winners stay on": the winners, then who is
      // next up). Only admitted, connected members count; anyone it leaves out follows in join order.
      const joined = live(p).sort((a, b) => (a.peer === p.host ? -1 : b.peer === p.host ? 1 : a.seq - b.seq));
      const named = Array.isArray(msg.order) ? (msg.order as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, partyMax(p)) : [];
      const first = named.map((id) => joined.find((m) => m.peer === id)).filter((m, i, a): m is Member => !!m && a.indexOf(m) === i);
      const order = [...first, ...joined.filter((m) => !first.includes(m))];
      const seats = new Map<string, string | null>();
      // bracket1: `humans` seats only that many (a bracket game: its two friends, or one friend against the AI); absent = the mode's own
      const cap = typeof msg.humans === 'number' && Number.isFinite(msg.humans) ? Math.max(1, Math.min(mode.humans, Math.floor(msg.humans))) : mode.humans;
      order.forEach((m, i) => seats.set(m.peer, i === 0 ? `h${rand()}` : i < cap ? (mode.seatIds?.[i - 1] ?? (i === 1 ? mode.guestPeer : `g${i}${rand()}`)) : null));
      p.start = { id: rand(), mode: mode.id, room: `pt-${p.code}-${rand()}`, at: now + START_COUNTDOWN_MS, seats, declined: new Set() };
      return { out: startFrames(p, now, undefined, env), close: [] };
    }
    case 'p_start_cancel': {
      if (!isHost) return err(peer, 'host_only');
      if (!p.start || now >= p.start.at) return none();
      const id = p.start.id;
      p.start = null;
      return { out: [{ to: live(p).map((m) => m.peer), msg: { t: 'p_start_cancel', id } }], close: [] };
    }
    case 'p_result': {
      // party2: a seated page reports how the match ended — the WINNING seats, by the ids netd handed out. netd turns them into
      // members and tells the party (for "winners stay on"). One per start; anything that does not match the start is ignored.
      const s = p.start;
      if (!s || s.resulted || msg.room !== s.room || now < s.at) return none();
      if (limited(me, 'control', now)) return err(peer, 'slow_down');
      const bySeat = new Map<string, string>();
      for (const [member, seat] of s.seats) if (seat) bySeat.set(seat, member);
      if (!bySeat.has(s.seats.get(peer) ?? '')) return none();   // only a page that played may say who won
      const winSeats = Array.isArray(msg.winners) ? (msg.winners as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, partyMax(p)) : [];
      const winners = [...new Set(winSeats.map((w) => bySeat.get(w)).filter((x): x is string => !!x))];
      const losers = [...bySeat.values()].filter((m) => !winners.includes(m));
      s.resulted = true;
      const score = Array.isArray(msg.score) && msg.score.length === 2 && msg.score.every((n) => typeof n === 'number' && Number.isFinite(n)) ? (msg.score as number[]).map((n) => Math.max(0, Math.min(999, Math.round(n)))) : null;
      return { out: [{ to: live(p).map((m) => m.peer), msg: { t: 'p_result', id: s.id, mode: s.mode, winners, losers, score } }], close: [] };
    }
    case 'p_cup': {
      // bracket1 (lane/hoops-online): the host's bracket, relayed as is to everyone else in the party (the host's page keeps it and
      // decides every game; netd only carries it). Size-capped; nothing is kept.
      if (!isHost) return err(peer, 'host_only');
      if (limited(me, 'status', now)) return err(peer, 'slow_down');
      const cup = msg.cup;
      if (cup !== null && (typeof cup !== 'object' || JSON.stringify(cup).length > CUP_MAX_CHARS)) return err(peer, 'bad_cup');
      return { out: [{ to: live(p).filter((m) => m.peer !== peer).map((m) => m.peer), msg: { t: 'p_cup', cup } }], close: [] };
    }
    case 'p_decline': {
      const s = p.start;
      if (!s || msg.id !== s.id || now >= s.at + 1000 || s.declined.has(peer)) return none();
      s.declined.add(peer);
      // a declined seat passes to the next person who is sitting this one out, in join order
      const freed = s.seats.get(peer) ?? null;
      s.seats.set(peer, null);
      const out: Out[] = [{ to: live(p).map((m) => m.peer), msg: { t: 'p_declined', id: s.id, peer, name: me.name } }];
      if (freed) {
        const next = live(p).sort((a, b) => a.seq - b.seq).find((m) => s.seats.get(m.peer) === null && !s.declined.has(m.peer));
        if (next) { s.seats.set(next.peer, freed); out.push(...startFrames(p, now, [next.peer], env)); }
      }
      return { out, close: [] };
    }
  }
  // lane/city-c10 (city1, made1; ADDITIVE): the city presence, Watch and the made-game room — on the party's own rules
  const tg = handleTogether(p, me, msg, now, rand, env.seat ? { ...TOGETHER, seat: env.seat } : TOGETHER);
  if (tg) return tg;
  // lane/world-change (ground1; ADDITIVE): only on a netd started with NETD_GROUND_ON=1; else unknown_message, as on every build before it
  const gr = env.groundOn === true ? handleGround(p, me, msg, now, TOGETHER) : null;
  if (gr) return gr;
  return err(peer, 'unknown_message', { got: typeof msg.t === 'string' ? msg.t.slice(0, 24) : null });
}

/** lane/city-c10: the party's own helpers, lent to together.ts (the same blocks, buckets and live list as the chat's). */
const TOGETHER: TogetherHelpers = { limited, audience, live };

/** The personal "Joining X…" frame: the same room for everyone, and this member's own seat (or none). */
function startFrames(p: Party, now: number, only?: string[], env?: PartyEnv): Out[] {
  const s = p.start;
  if (!s) return [];
  const mode = onlineModeGated(s.mode, true)!;   // (a plan exists only for a mode p_start accepted)
  return live(p).filter((m) => !only || only.includes(m.peer)).map((m) => {
    const seat = s.seats.get(m.peer) ?? null;
    return {
      to: [m.peer],
      msg: { t: 'p_start', id: s.id, mode: mode.id, title: mode.title, path: mode.path, room: s.room, inMs: Math.max(0, s.at - now), seat, ...seatExtras(s.room, seat, watcherPeer(s.id, m.peer), env) },
    };
  });
}

/** netd-redeploy (signed seats): the receive-only peer id a member who is not seated watches under (`w…`, lib/net/seats.ts
 *  isWatcherPeer). Made from the start's id and the member's own, so asking twice gives the same one. */
export const watcherPeer = (startId: string, member: string): string => `w${startId}${member}`.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24);

/** What rides beside a seat when this netd can sign: `st` for a seated member; for one who is not, `watch: {peer, st}` (the bench).
 *  Nothing at all with no secret configured, so the frame is then byte for byte what it was. */
export function seatExtras(room: string, seat: string | null, watcher: string, env?: PartyEnv): Record<string, unknown> {
  const sign = env?.seat;
  if (!sign) return {};
  if (seat) { const st = sign(room, seat); return st ? { st } : {}; }
  const st = sign(room, watcher);
  return st ? { watch: { peer: watcher, st } } : {};
}
