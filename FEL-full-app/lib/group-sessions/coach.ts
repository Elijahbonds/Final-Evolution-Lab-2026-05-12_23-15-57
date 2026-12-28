// lib/group-sessions/coach.ts — GROUP-SESSIONS (2026-12-26): the coach's end of a session.
//
// The coach's page OWNS the session: the clock, the roster, and every athlete's counts as their phones report them. It
// decides nothing about a rep (each phone graded its own, lib/group-sessions/athlete.ts); it adds up, ranks, and tells
// each phone what the group is doing.
//
// INVITE ONLY. The page is handed the list of athletes who may come (ids and names, read by the server at the door).
// A phone that is not on it is not seated, is sent nothing, and its messages are dropped.
//
// WHAT IT KEEPS: numbers, in memory, for the length of the session. The newest pose frame of each athlete is held only
// to draw their tile and is overwritten by the next; no frame is stored, and no frame is ever sent on to another phone.
//
// No DOM, no timers: `now` is passed in (the coach's clock), `tick()` is called by whoever owns the timer.
import { MOVEMENT_SPECS } from '@/lib/coach/formReview/movements';
import { elapsedAt, IDLE_CLOCK, pauseClock, readopt, seekClock, startClock, type ClockEcho, type ClockState } from './clock';
import { freshShoutBucket, isShoutKey, takeShout, type ShoutBucket, type ShoutKey } from './reactions';
import { blockEntries, buildRecap, stationForBlock, type Recap } from './recap';
import { emptyRoster, join, joinAt, leave, markVisit, type Roster } from './rotation';
import { blockBoard, cleanTally, NO_TALLY, SCORING_MODES, standings, type Bests, type BlockEntry, type BoardRow, type ScoringMode, type Tally } from './scoring';
import { MAX_ATHLETES, MEASURE_MAX, stationsOf, type Grading, type SessionTemplate, type Station } from './template';
import { buildTimeline, isWork, locate, shownBlock, visitAt, type Located, type Timeline } from './timeline';
import { COACH, type Port } from './transport';
import { BOARD_EVERY_MS, cleanName, decodePose, encodeCtl, FOCUS_POSE_HZ, GRID_POSE_HZ, parseCtl, WIRE_VERSION, type Ctl, type WirePose, type WireRow, type WireSeat } from './wire';

import { initialVideoConsent, videoAgreed, videoConsentStep, type VideoConsent } from '@/lib/coach/live/videoConsent';

/** A coach who came back waits this long for the phones to say what time it is. (new) */
export const REJOIN_COLLECT_MS = 1500;
/** A tile whose newest pose frame is older than this is "not in the picture". (new) */
export const POSE_STALE_MS = 2000;
/** Shout-outs kept for the feed. */
export const FEED_MAX = 6;

export interface CoachOptions {
  template: SessionTemplate;
  mode: ScoringMode;
  /** Each athlete's bests from before this session. */
  bests: Bests;
  /** Who may come: athlete id → name. */
  invited: Readonly<Record<string, string>>;
  port: Port;
  now: () => number;
  /** This page came back to a session that was already running, with nothing saved (another device): ask the phones
   *  for the clock and their slots instead of starting at zero. */
  rejoining?: boolean;
  /** This page came back with what it saved (a reload on the same device): carry on from it. Wins over `rejoining`. */
  restore?: CoachSnapshot | null;
  /**
   * VIDEO (owner, 2026-12-28). The door's answer for each athlete: true = a verified adult, who may be asked for video.
   * Anyone not listed as true (an under-18, an unknown age, a name left out) can never send video, whatever is said.
   * The SERVER decides this at the door; no page for it exists yet, so nothing passes it today and it is empty.
   */
  videoEligible?: Readonly<Record<string, boolean>>;
  /** The coach's choice before starting: ask every athlete who may be asked. It is the coach's own yes, no one else's. */
  askVideo?: boolean;
}

/** What the coach's page saves so a reload loses nothing: numbers only (the clock, the seats, the counts). */
export interface CoachSnapshot {
  v: 1;
  templateId: string;
  clock: ClockState;
  roster: Roster;
  tallies: [number, [string, Tally][]][];
}

export type TileStatus = 'working' | 'resting' | 'away' | 'notInFrame';

export interface CoachTile {
  athleteId: string;
  name: string;
  seat: number;
  here: boolean;
  status: TileStatus;
  /** The station they are at (or go to next), an index into stationsOf(template); null before the first block. */
  stationIdx: number | null;
  /** How that station is scored. */
  grading: Grading;
  tally: Tally;
  /** The last rep's faults, in the Mirror's own ids, for the block on the board. */
  lastFaults: string[];
  place: number | null;
  points: number | null;
  /** The coach asked AND this athlete said yes, both standing right now: the tile may show their camera picture. */
  video: boolean;
  /** This athlete may be asked at all (the door's answer). */
  videoOffered: boolean;
}

export interface ShoutEvent { n: number; key: ShoutKey; from: number; to: number; at: number }

export interface CoachView {
  phase: 'waiting' | 'collecting' | 'live' | 'paused' | 'ended';
  at: Located;
  elapsedMs: number;
  block: number;
  tiles: CoachTile[];
  board: BoardRow[];
  standings: BoardRow[];
  feed: ShoutEvent[];
  focus: string | null;
  recap: Recap | null;
}

export class CoachSession {
  readonly timeline: Timeline;
  private clock: ClockState = IDLE_CLOCK;
  private roster: Roster = emptyRoster();
  private readonly stations: Station[];
  private tallies = new Map<number, Map<string, Tally>>();
  private faults = new Map<string, { block: number; faults: string[] }>();
  private pose = new Map<string, { frame: WirePose; at: number }>();
  private buckets = new Map<string, ShoutBucket>();
  private echoes: ClockEcho[] = [];
  private collectUntil: number | null = null;
  private lastSeg = -1;
  private lastBoardAt = -Infinity;
  private boardDirty = false;
  private feed: ShoutEvent[] = [];
  private shoutN = 0;
  private cueN = 0;
  private focusId: string | null = null;
  private recapDone: Recap | null = null;
  private connected = new Set<string>();
  /** Connected while the page is still asking the phones what they had: not seated yet. */
  private pending = new Set<string>();
  private heldSlots = new Map<string, number>();
  /** Video, one agreement per athlete: the coach and that athlete, nobody else (lib/coach/live/videoConsent.ts). */
  private video = new Map<string, VideoConsent>();

  constructor(private readonly o: CoachOptions) {
    this.timeline = buildTimeline(o.template);
    this.stations = stationsOf(o.template);
    const snap = o.restore && o.restore.v === 1 && o.restore.templateId === o.template.id && Array.isArray(o.restore.roster?.seats) ? o.restore : null;
    if (snap) {
      this.clock = { ...snap.clock };
      // nobody is connected to a page that has just loaded: each phone is marked here again as its link comes up
      this.roster = { seats: snap.roster.seats.filter((s) => this.invited(s.athleteId)).map((s) => ({ ...s, seen: [...s.seen], here: false })) };
      for (const [block, rows] of snap.tallies) {
        const b = this.timeline.blocks[block];
        if (b) this.tallies.set(block, new Map(rows.filter(([id]) => this.invited(id)).map(([id, t]) => [id, cleanTally(t, b.workSec)])));
      }
    } else if (o.rejoining) this.collectUntil = o.now() + REJOIN_COLLECT_MS;
    o.port.onPeer = (id, up) => this.onPeer(id, up);
    o.port.onCtl = (from, text) => this.onCtl(from, text);
    o.port.onPose = (from, bytes) => this.onPose(from, bytes);
  }

  /** What to save (sessionStorage on the coach's device) so a reload carries on. Numbers only. */
  snapshot(): CoachSnapshot {
    return {
      v: 1, templateId: this.o.template.id, clock: { ...this.clock },
      roster: { seats: this.roster.seats.map((s) => ({ ...s, seen: [...s.seen] })) },
      tallies: [...this.tallies].map(([b, m]) => [b, [...m]]),
    };
  }

  // ── who is here ───────────────────────────────────────────────────────────────────────────

  private invited(id: string): boolean { return Object.prototype.hasOwnProperty.call(this.o.invited, id); }
  private elapsed(): number { return elapsedAt(this.clock, this.o.now()); }
  private send(to: string, m: Ctl): void { if (this.connected.has(to)) this.o.port.sendCtl(to, encodeCtl(m)); }
  private all(m: Ctl): void { for (const id of this.connected) this.send(id, m); }

  // ── video: one agreement per athlete ────────────────────────────────────────────────────────────────

  private videoEligible(id: string): boolean { return this.o.videoEligible?.[id] === true; }
  /** Where the agreement with one athlete stands. Until they are first seated, the coach's side is the lobby choice. */
  videoOf(id: string): VideoConsent {
    const had = this.video.get(id);
    if (had) return had;
    const s = videoConsentStep(initialVideoConsent(this.videoEligible(id)), { t: 'choose', who: 'coach', agree: this.o.askVideo === true });
    this.video.set(id, s);
    return s;
  }
  private videoStep(id: string, e: Parameters<typeof videoConsentStep>[1]): void { this.video.set(id, videoConsentStep(this.videoOf(id), e)); }
  private sendVideo(id: string): void { if (this.videoEligible(id)) this.send(id, { t: 'vd', a: this.videoOf(id).coach ? 1 : 0 }); }

  /** The coach's own yes or no to seeing one athlete, or (null) every athlete who may be asked. Each is told at once. */
  askVideo(agree: boolean, id: string | null = null): void {
    if (this.recapDone) return;
    for (const a of id ? [id] : Object.keys(this.o.invited)) {
      if (!this.invited(a) || !this.videoEligible(a)) continue;
      this.videoStep(a, { t: 'choose', who: 'coach', agree });
      this.sendVideo(a);
    }
  }

  private onPeer(id: string, up: boolean): void {
    if (id === COACH || !this.invited(id)) return;
    // the athlete left, or their page started again: their yes to video is gone until they give it again
    this.videoStep(id, { t: 'gone', who: 'client' });
    if (!up) {
      this.pending.delete(id);
      if (!this.connected.delete(id)) return;
      this.roster = leave(this.roster, id);
      this.pose.delete(id);
      if (this.focusId === id) this.focusId = null;
      this.sendRoster();
      return;
    }
    if (this.collectUntil !== null) {
      // a page that came back with nothing: say hi, and seat each phone when it answers with the slot it had
      if (this.connected.size >= MAX_ATHLETES) return;   // (a waiting phone is already in `connected`)
      this.connected.add(id);
      this.pending.add(id);
      this.send(id, { t: 'hi', v: WIRE_VERSION, role: 'coach' });
      return;
    }
    this.seat(id, -1);
  }

  private seat(id: string, slot: number): void {
    const visit = visitAt(this.timeline, this.elapsed());
    const res = slot >= 0 ? joinAt(this.roster, id, visit, slot) : join(this.roster, id, visit);
    if (!res.ok) { this.connected.delete(id); return; }   // a ninth phone: not seated, sent nothing
    this.roster = res.roster;
    const saidHi = this.pending.delete(id);
    this.connected.add(id);
    if (!saidHi) this.send(id, { t: 'hi', v: WIRE_VERSION, role: 'coach' });
    if (this.clock.epoch > 0) this.send(id, this.clockMsg());
    this.sendRoster();
    // a phone that reloaded lost its counts: hand them back, so its running totals carry on instead of starting at 0
    for (const [block, m] of this.tallies) {
      const t = m.get(id);
      if (t) this.send(id, { t: 'ty', b: block, n: t.reps, c: t.clean, u: t.unread, f: [] });
    }
    this.send(id, { t: 'hz', hz: GRID_POSE_HZ });
    this.sendVideo(id);
    this.boardDirty = true;
  }

  private wireSeats(): WireSeat[] {
    return this.roster.seats.map((s) => [s.athleteId, cleanName(this.o.invited[s.athleteId]) || 'Athlete', s.slot, s.here ? 1 : 0]);
  }
  private sendRoster(): void {
    const s = this.wireSeats();
    this.roster.seats.forEach((seat, i) => this.send(seat.athleteId, { t: 'ro', you: i, s }));
  }
  private seatIndex(id: string): number { return this.roster.seats.findIndex((s) => s.athleteId === id); }

  // ── what the phones say ───────────────────────────────────────────────────────────────────────

  private onCtl(from: string, text: string): void {
    if (!this.connected.has(from)) return;
    const m = parseCtl(text);
    if (!m) return;
    const now = this.o.now();
    switch (m.t) {
      case 'pi': this.send(from, { t: 'po', a: m.a, b: now }); return;
      case 'ce':
        if (this.collectUntil === null) return;
        this.echoes.push({ epoch: m.e, running: m.r === 1, elapsedNowMs: m.el, heardAtMs: now });
        if (this.pending.has(from)) this.heldSlots.set(from, m.s);
        return;
      case 'ty': {
        const block = this.timeline.blocks[m.b];
        if (!block) return;
        // nothing can be counted in a block that has not begun
        if (this.collectUntil === null && m.b > shownBlock(this.timeline, locate(this.timeline, this.elapsed()).seg)) return;
        // a station the camera cannot grade is not scored: a count for it is not taken (a seated phone only; one still
        // waiting for its seat is checked when the board is built, recap.ts blockEntries)
        const stationIdx = stationForBlock(this.timeline, this.roster, from, m.b);
        const how = stationIdx === null ? null : this.timeline.grading[stationIdx];
        if (how === 'none' || how === 'coach') return;   // not scored, or only the coach may say
        // a jump station: the phone's own measure, the best of the visit (the running-total rule below keeps the larger)
        const v = Math.min(MEASURE_MAX, m.n);
        const tally = how === 'jump' ? { reps: v, clean: v, unread: 0 } : cleanTally({ reps: m.n, clean: m.c, unread: m.u }, block.workSec);
        const row = this.tallies.get(m.b) ?? new Map<string, Tally>();
        const had = row.get(from) ?? NO_TALLY;
        if (tally.reps < had.reps) return;   // a running total never goes down: an old message arriving late
        row.set(from, tally);
        this.tallies.set(m.b, row);
        const movement = stationIdx === null ? null : this.stations[stationIdx].movement;
        const known = movement ? MOVEMENT_SPECS[movement].faults : [];
        this.faults.set(from, { block: m.b, faults: m.f.filter((f) => known.includes(f)) });
        this.boardDirty = true;
        return;
      }
      case 'rx': {
        const b = this.buckets.get(from) ?? freshShoutBucket(now);
        this.buckets.set(from, b);
        if (!takeShout(b, now)) return;
        this.shout(m.k, this.seatIndex(from), -1);
        return;
      }
      case 'vd':
        // only this athlete's own yes or no, for their own link; ignored unless the door said they may be asked
        if (this.videoEligible(from)) this.videoStep(from, { t: 'choose', who: 'client', agree: m.a === 1 });
        return;
      default: return;   // hi, and everything only a coach may send
    }
  }

  private onPose(from: string, bytes: ArrayBuffer): void {
    if (!this.connected.has(from)) return;
    const frame = decodePose(bytes);
    if (frame) this.pose.set(from, { frame, at: this.o.now() });
  }

  /** The newest pose frame of an athlete, for their tile (null when there is none or it is stale). */
  poseOf(id: string): WirePose | null {
    const p = this.pose.get(id);
    return p && this.o.now() - p.at <= POSE_STALE_MS ? p.frame : null;
  }

  // ── the coach's moves ─────────────────────────────────────────────────────────────────────────

  private clockMsg(): Ctl { return { t: 'ck', e: this.clock.epoch, r: this.clock.running ? 1 : 0, el: this.clock.elapsedMs, at: this.clock.atMs }; }
  private setClock(c: ClockState): void { if (c !== this.clock) { this.clock = c; this.all(this.clockMsg()); } }

  start(): void { if (!this.recapDone && this.collectUntil === null) this.setClock(startClock(this.clock, this.o.now())); }
  pause(): void { if (!this.recapDone) this.setClock(pauseClock(this.clock, this.o.now())); }
  /** On to the start of the next segment (cut a rest short, move the group on). */
  skip(): void {
    if (this.recapDone || this.clock.epoch === 0) return;
    const { seg } = locate(this.timeline, this.elapsed());
    const next = this.timeline.segments[seg.i + 1];
    if (next) this.setClock(seekClock(this.clock, next.startMs, this.o.now()));
  }

  /** Open one athlete's tile (their phone sends pose faster), or close it. */
  focus(id: string | null): void {
    if (id === this.focusId) return;
    if (this.focusId) this.send(this.focusId, { t: 'hz', hz: GRID_POSE_HZ });
    this.focusId = id && this.connected.has(id) ? id : null;
    if (this.focusId) this.send(this.focusId, { t: 'hz', hz: FOCUS_POSE_HZ });
  }

  /** A shout-out from the coach, to one athlete or (null) everyone. */
  shoutOut(key: ShoutKey, to: string | null = null): void {
    if (!isShoutKey(key)) return;
    this.shout(key, -1, to ? this.seatIndex(to) : -1);
  }
  private shout(key: ShoutKey, from: number, to: number): void {
    this.feed = [...this.feed, { n: ++this.shoutN, key, from, to, at: this.o.now() }].slice(-FEED_MAX);
    const m: Ctl = { t: 'rx', k: key, from, to };
    if (to >= 0) { const seat = this.roster.seats[to]; if (seat) this.send(seat.athleteId, m); }
    else this.all(m);
  }

  /**
   * The coach's number for one athlete at the station they are on (a `coach` station, or a `jump` station whose phone
   * could not measure). It replaces what was there, so a slip can be put right. Returns false when it was not taken.
   */
  enterScore(athleteId: string, value: number, block = shownBlock(this.timeline, locate(this.timeline, this.elapsed()).seg)): boolean {
    if (this.recapDone || block < 0 || !Number.isInteger(value) || value < 0 || value > MEASURE_MAX) return false;
    const stationIdx = stationForBlock(this.timeline, this.roster, athleteId, block);
    if (stationIdx === null || !this.timeline.measured[stationIdx]) return false;
    const row = this.tallies.get(block) ?? new Map<string, Tally>();
    row.set(athleteId, { reps: value, clean: value, unread: 0 });
    this.tallies.set(block, row);
    this.boardDirty = true;
    return true;
  }

  /** A preset cue, by key, to one athlete or (null) everyone. */
  cue(key: string, to: string | null = null): void {
    const m: Ctl = { t: 'cu', n: ++this.cueN, k: key };
    if (to) this.send(to, m); else this.all(m);
  }

  end(): Recap {
    if (this.recapDone) return this.recapDone;
    const el = this.elapsed();
    this.clock = pauseClock(this.clock, this.o.now());
    const recap = buildRecap({
      template: this.o.template, timeline: this.timeline, mode: this.o.mode, roster: this.roster, tallies: this.tallies, bests: this.o.bests,
      lastVisit: visitAt(this.timeline, el),
    });
    this.recapDone = recap;
    for (const id of [...this.video.keys()]) this.videoStep(id, { t: 'end' });
    const ix = (id: string) => this.seatIndex(id);
    const statusN = { full: 0, late: 1, leftEarly: 2, part: 3 } as const;
    this.all({
      t: 'en', m: SCORING_MODES.indexOf(this.o.mode) as 0 | 1 | 2,
      st: recap.standings.map((r) => [ix(r.athleteId), r.reps, r.clean, r.points ?? -1]),
      w: recap.blockWinners.flatMap((w) => w.athleteIds.map((id) => [w.block, ix(id)] as [number, number])),
      pb: [...recap.bests, ...recap.firstMarks].map((m) => [ix(m.athleteId), m.stationIdx, m.clean, m.was ?? -1, ['station', 'test', 'finisher'].indexOf(m.kind)]),
      at: recap.attendance.map((a) => [ix(a.athleteId), statusN[a.status], a.visits, a.of]),
      sw: recap.stationWinners.flatMap((w) => w.athleteIds.map((id) => [w.stationIdx, ix(id), w.value] as [number, number, number])),
    });
    return recap;
  }

  // ── the timer ─────────────────────────────────────────────────────────────────────────────

  private entries(block: number): BlockEntry[] { return blockEntries({ timeline: this.timeline, roster: this.roster, tallies: this.tallies }, block); }

  private sendBoard(block: number): void {
    if (block < 0) return;
    const board = blockBoard(this.o.mode, this.stations, this.timeline, block, this.entries(block), this.o.bests);
    const rows: WireRow[] = board.map((r) => [this.seatIndex(r.athleteId), r.reps, r.clean, r.points ?? -1]);
    this.all({ t: 'bd', b: block, m: SCORING_MODES.indexOf(this.o.mode) as 0 | 1 | 2, rows });
    this.lastBoardAt = this.o.now();
    this.boardDirty = false;
  }

  tick(): void {
    const now = this.o.now();
    if (this.collectUntil !== null && now >= this.collectUntil) {
      this.collectUntil = null;
      const c = readopt(this.echoes, now);
      this.echoes = [];
      if (c) this.clock = c;
      // seat the phones that answered in the slots they had (in slot order, so two who answer the same way keep theirs), then the rest
      const waiting = [...this.pending].sort((a, b) => (this.heldSlots.get(a) ?? 99) - (this.heldSlots.get(b) ?? 99));
      for (const id of waiting) this.seat(id, this.heldSlots.get(id) ?? -1);
      this.pending.clear(); this.heldSlots.clear();
      if (c) this.all(this.clockMsg());
    }
    if (this.recapDone || this.clock.epoch === 0) return;
    const at = locate(this.timeline, this.elapsed());
    if (at.seg.i !== this.lastSeg) {
      this.lastSeg = at.seg.i;
      const b = at.seg.block >= 0 ? this.timeline.blocks[at.seg.block] : null;
      if (b && b.kind === 'station') this.roster = markVisit(this.roster, b.visit);
      this.sendBoard(shownBlock(this.timeline, at.seg));
      if (at.seg.kind === 'done') { this.end(); return; }
    }
    if (this.boardDirty && now - this.lastBoardAt >= BOARD_EVERY_MS) this.sendBoard(shownBlock(this.timeline, at.seg));
  }

  // ── what the board draws ────────────────────────────────────────────────────────────────────────

  view(): CoachView {
    const elapsedMs = this.elapsed();
    const at = locate(this.timeline, elapsedMs);
    const block = shownBlock(this.timeline, at.seg);
    const board = block >= 0 ? blockBoard(this.o.mode, this.stations, this.timeline, block, this.entries(block), this.o.bests) : [];
    const upcoming = at.seg.block >= 0 ? at.seg.block : at.seg.nextBlock;
    const working = isWork(at.seg.kind);
    const tiles: CoachTile[] = this.roster.seats.map((s, seat) => {
      const row = board.find((r) => r.athleteId === s.athleteId);
      const f = this.faults.get(s.athleteId);
      const status: TileStatus = !s.here ? 'away' : !working ? 'resting' : this.poseOf(s.athleteId)?.present ? 'working' : 'notInFrame';
      const stationIdx = upcoming >= 0 ? stationForBlock(this.timeline, this.roster, s.athleteId, upcoming) : null;
      return {
        athleteId: s.athleteId, name: cleanName(this.o.invited[s.athleteId]) || 'Athlete', seat, here: s.here, status,
        stationIdx, grading: stationIdx === null ? 'none' : this.timeline.grading[stationIdx],
        tally: (block >= 0 ? this.tallies.get(block)?.get(s.athleteId) : undefined) ?? NO_TALLY,
        lastFaults: f && f.block === block ? f.faults : [],
        place: row?.place ?? null, points: row?.points ?? null,
        video: s.here && videoAgreed(this.videoOf(s.athleteId)), videoOffered: this.videoEligible(s.athleteId),
      };
    });
    const all = new Map<number, BlockEntry[]>(this.timeline.blocks.map((b) => [b.i, this.entries(b.i)]));
    return {
      phase: this.recapDone ? 'ended' : this.collectUntil !== null ? 'collecting' : this.clock.epoch === 0 ? 'waiting' : this.clock.running ? 'live' : 'paused',
      at, elapsedMs, block, tiles, board,
      standings: standings(this.o.mode, this.stations, this.timeline, all, this.o.bests, this.roster.seats.map((s) => s.athleteId), this.o.template.standings),
      feed: this.feed, focus: this.focusId, recap: this.recapDone,
    };
  }
}
