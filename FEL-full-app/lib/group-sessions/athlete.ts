// lib/group-sessions/athlete.ts — GROUP-SESSIONS (2026-12-26): one athlete's phone.
//
// The phone does its own work. It follows the coach's clock (lib/group-sessions/clock.ts), so it knows the station and
// the second without being told; it counts and grades its own reps (the caller feeds it each rep the Mirror's reader
// closes, lib/coach/formReview/reader.ts); and it tells the coach its running count.
//
// WHAT LEAVES THE PHONE: pose numbers (the caller's sendPose, the 1-to-1 frame: no picture), the running count, the last
// rep's fault ids, a shout-out's key, and clock pings. Nothing else. The camera picture is never handed to this file.
//
// IT KEEPS GOING WITHOUT THE COACH. With the coach's page gone the clock runs on, reps are still counted, and the counts
// go the moment the coach is back.
//
// No DOM, no timers: `now` is this phone's own clock, `tick()` is called by whoever owns the timer.
import { initialVideoConsent, videoAgreed, videoConsentStep, type VideoConsent, type VideoConsentEvent } from '@/lib/coach/live/videoConsent';
import { FollowerClock } from './clock';
import { isShoutKey, type ShoutKey } from './reactions';
import { stationFor } from './rotation';
import { NO_TALLY, SCORING_MODES, type ScoringMode, type Tally } from './scoring';
import { MEASURE_MAX, type Grading, type SessionTemplate } from './template';
import { buildTimeline, locate, shownBlock, workBlockAt, type Located, type Timeline } from './timeline';
import { COACH, type Port } from './transport';
import { encodeCtl, GRID_POSE_HZ, parseCtl, PING_EVERY_MS, TALLY_MIN_GAP_MS, WIRE_VERSION, type Ctl, type WireRow, type WireSeat } from './wire';

/**
 * Who holds this phone's video agreement with the coach. The real page passes its LiveVideoSender
 * (lib/coach/live/videoSender.ts), which makes the camera track only while both agree and stops it first when either
 * takes it back. A test, or a phone that may never send video, uses the plain state.
 */
export interface VideoVoice { readonly state: VideoConsent; apply(e: VideoConsentEvent): VideoConsent }

function plainVideo(eligible: boolean): VideoVoice {
  let s = initialVideoConsent(eligible);
  return { get state() { return s; }, apply(e) { s = videoConsentStep(s, e); return s; } };
}

export interface AthleteOptions {
  template: SessionTemplate;
  port: Port;
  now: () => number;
  /**
   * VIDEO (owner, 2026-12-28). The door's answer for THIS phone (true = a verified adult, who may be asked), or the
   * page's LiveVideoSender built with that answer. Left out: this phone can never send video, whatever arrives.
   */
  video?: boolean | VideoVoice;
}

export interface AthleteRep {
  /** The camera could read the rep (false: counted, never called clean). */
  read: boolean;
  /** The Mirror's fault ids on the rep. Empty and read = a clean rep. */
  faults: readonly string[];
}

/** `stationIdx`: the station that athlete was at for the block on the board (null in the standings). */
export interface AthleteBoardRow { seat: number; stationIdx: number | null; name: string; reps: number; clean: number; points: number | null; place: number | null; you: boolean; here: boolean }

export interface AthleteRecap {
  mode: ScoringMode;
  standings: AthleteBoardRow[];
  /** Blocks this athlete took. */
  blocksWon: number;
  /** Measured stations (a jump, a coach's number) where this athlete had the crew's best, with the number. */
  stationsWon: { stationIdx: number; value: number }[];
  /** [station, clean, the best before or null for a first mark] for this athlete. */
  marks: { stationIdx: number; clean: number; was: number | null; kind: 'station' | 'test' | 'finisher' }[];
  attendance: { status: 0 | 1 | 2 | 3; visits: number; of: number } | null;
}

export interface AthleteView {
  phase: 'connecting' | 'waiting' | 'live' | 'paused' | 'ended';
  coachHere: boolean;
  at: Located;
  /** The station being worked (or set up for), and the one after it; indexes into stationsOf(template), or null. */
  stationIdx: number | null;
  nextStationIdx: number | null;
  /** How the station being worked is scored. */
  grading: Grading;
  /** This phone's count for the block on screen. */
  tally: Tally;
  lastFaults: string[];
  block: number;
  mode: ScoringMode;
  board: AthleteBoardRow[];
  cue: { n: number; key: string; at: number } | null;
  shout: { key: ShoutKey; from: number; at: number } | null;
  recap: AthleteRecap | null;
  video: AthleteVideoView;
}

/** What this phone shows about video. Nothing here is about any other athlete. */
export interface AthleteVideoView {
  /** This phone may be asked at all (the door's answer). False: none of the rest is ever true. */
  offered: boolean;
  /** The coach would like to see this athlete. */
  coachAsks: boolean;
  /** This athlete's own yes. */
  mine: boolean;
  /** Both yeses stand: the camera picture is going to the coach, and the screen must say so. */
  on: boolean;
  /** Show the question now: the coach asks, and this athlete has not answered it on this page yet. */
  ask: boolean;
}

export class AthleteSession {
  readonly timeline: Timeline;
  readonly clock = new FollowerClock();
  private coachUp = false;
  private seats: WireSeat[] = [];
  private you = -1;
  private tallies = new Map<number, Tally>();
  private dirty = new Set<number>();
  private faults: { block: number; faults: string[] } | null = null;
  private lastPing = -Infinity;
  private lastTally = -Infinity;
  private board: { block: number; mode: ScoringMode; rows: WireRow[] } | null = null;
  private cue: AthleteView['cue'] = null;
  private shout: AthleteView['shout'] = null;
  private ended: Extract<Ctl, { t: 'en' }> | null = null;
  /** Pose frames a second the coach wants (the caller's thinner reads it). */
  poseHz = GRID_POSE_HZ;
  private readonly vid: VideoVoice;
  /** The athlete answered the question on this page ("Not now", or a yes later taken back): it is not put again. The
   *  standing control stays, so they can still turn video on. One question a session, not one per reconnect. */
  private notNow = false;

  constructor(private readonly o: AthleteOptions) {
    this.vid = typeof o.video === 'object' ? o.video : plainVideo(o.video === true);
    this.timeline = buildTimeline(o.template);
    o.port.onPeer = (id, up) => { if (id === COACH) this.onCoach(up); };
    o.port.onCtl = (from, text) => { if (from === COACH) this.onCtl(text); };
  }

  private send(m: Ctl): void { if (this.coachUp) this.o.port.sendCtl(COACH, encodeCtl(m)); }

  private sendVideo(): void { if (this.vid.state.eligible) this.send({ t: 'vd', a: this.vid.state.client ? 1 : 0 }); }

  /** This athlete's own yes or no to video, said on this phone. The same action whether it answers the question or not. */
  chooseVideo(agree: boolean): void {
    if (this.ended || !this.vid.state.eligible) return;
    this.vid.apply({ t: 'choose', who: 'client', agree });
    if (!agree) this.notNow = true;
    this.sendVideo();
  }
  /** "Not now": the question goes away. Nothing is agreed, and no message is sent. */
  declineVideo(): void { this.notNow = true; }

  private onCoach(up: boolean): void {
    this.coachUp = up;
    // The coach left, or their page started again: their ask is gone until it is made again.
    // 2026-12-29: taken away when the link goes DOWN (and on the coach's own "hi", below), not when it comes up. A coach
    // whose link to this phone carried through the relay first can seat the phone and ask BEFORE this phone's direct
    // channel opens; the ask used to be wiped by the "up" that followed it, and that athlete was never asked
    // (liveRoom.test.ts, the late joiner). A page that starts again is always heard as down first (liveStar.ts).
    if (!up) { this.vid.apply({ t: 'gone', who: 'coach' }); return; }
    this.send({ t: 'hi', v: WIRE_VERSION, role: 'athlete' });
    this.lastPing = -Infinity;
    this.tick();
  }

  private onCtl(text: string): void {
    const m = parseCtl(text);
    if (!m) return;
    const now = this.o.now();
    switch (m.t) {
      case 'hi': {
        if (m.role !== 'coach') return;
        // the coach's page may have come back with nothing: say what time this phone has, and send every count again
        if (this.clock.epoch > 0) { const e = this.clock.echo(now); this.send({ t: 'ce', e: e.epoch, r: e.running ? 1 : 0, el: Math.round(e.elapsedNowMs), s: this.mySlot() ?? -1 }); }
        for (const b of this.tallies.keys()) this.dirty.add(b);
        this.lastTally = -Infinity;
        // a coach who has just come (or come back) has asked for nothing yet; they are told where this phone stands
        this.vid.apply({ t: 'gone', who: 'coach' });
        this.sendVideo();
        return;
      }
      case 'vd': {
        // only the coach's own ask is taken from the coach; it is never this athlete's yes
        this.vid.apply({ t: 'choose', who: 'coach', agree: m.a === 1 });
        return;
      }
      case 'po': this.clock.pong(m.a, m.b, now); return;
      case 'ck': this.clock.apply({ epoch: m.e, running: m.r === 1, elapsedMs: m.el, atMs: m.at }); return;
      case 'ro': this.seats = m.s; this.you = m.you; return;
      case 'ty': {
        // the coach handing back the count it holds for this phone (after a reload): carry on from the larger
        const had = this.tallies.get(m.b) ?? NO_TALLY;
        if (m.n > had.reps) this.tallies.set(m.b, { reps: m.n, clean: m.c, unread: m.u });
        return;
      }
      case 'bd': this.board = { block: m.b, mode: SCORING_MODES[m.m], rows: m.rows }; return;
      case 'rx': if (m.from !== undefined && m.from !== this.you) this.shout = { key: m.k, from: m.from, at: now }; return;
      case 'cu': this.cue = { n: m.n, key: m.k, at: now }; return;
      case 'hz': this.poseHz = m.hz; return;
      case 'en': this.ended = m; this.vid.apply({ t: 'end' }); return;
      default: return;
    }
  }

  /** Elapsed session time now, on this phone. */
  elapsed(): number { return this.clock.elapsed(this.o.now()); }

  /** A rep the reader just closed. Counted only while something is being counted; returns the block it went to, or -1. */
  rep(r: AthleteRep): number {
    if (this.ended || this.clock.epoch === 0 || !this.clock.running) return -1;
    const block = workBlockAt(this.timeline, this.elapsed());
    if (block < 0) return -1;
    const at = this.stationOfBlock(block);
    if (at === null || !this.timeline.counts[at]) return -1;   // a station that is not scored takes no count
    const had = this.tallies.get(block) ?? NO_TALLY;
    const clean = r.read && r.faults.length === 0;
    this.tallies.set(block, { reps: had.reps + 1, clean: had.clean + (clean ? 1 : 0), unread: had.unread + (r.read ? 0 : 1) });
    this.faults = { block, faults: r.read ? r.faults.slice(0, 5) : [] };
    this.dirty.add(block);
    return block;
  }

  /** A jump the phone just measured, in whole centimetres (lib/jump). Kept only at a jump station while it is being worked; the best of the visit stands. */
  measure(cm: number): number {
    if (this.ended || this.clock.epoch === 0 || !this.clock.running || !Number.isFinite(cm) || cm <= 0) return -1;
    const block = workBlockAt(this.timeline, this.elapsed());
    if (block < 0) return -1;
    const at = this.stationOfBlock(block);
    if (at === null || this.timeline.grading[at] !== 'jump') return -1;
    const v = Math.min(MEASURE_MAX, Math.round(cm));
    const had = this.tallies.get(block) ?? NO_TALLY;
    if (v > had.reps) { this.tallies.set(block, { reps: v, clean: v, unread: 0 }); this.dirty.add(block); }
    return block;
  }

  /** A shout-out to the group, from the fixed list. */
  shoutOut(key: ShoutKey): void { if (isShoutKey(key)) this.send({ t: 'rx', k: key }); }

  /** A pose frame for the coach (already encoded: wire.ts encodePose). The caller thins to poseHz. */
  sendPose(bytes: ArrayBuffer): void { if (this.coachUp && !this.ended) this.o.port.sendPose(COACH, bytes); }

  tick(): void {
    if (!this.coachUp) return;
    const now = this.o.now();
    if (now - this.lastPing >= PING_EVERY_MS) { this.lastPing = now; this.send({ t: 'pi', a: now }); }
    if (this.dirty.size && now - this.lastTally >= TALLY_MIN_GAP_MS) {
      this.lastTally = now;
      for (const b of this.dirty) {
        const t = this.tallies.get(b) ?? NO_TALLY;
        this.send({ t: 'ty', b, n: t.reps, c: t.clean, u: t.unread, f: this.faults?.block === b ? this.faults.faults : [] });
      }
      this.dirty.clear();
    }
  }

  private mySlot(): number | null { return this.you >= 0 && this.seats[this.you] ? this.seats[this.you][2] : null; }

  private stationOfBlock(block: number): number | null {
    const b = this.timeline.blocks[block];
    if (!b) return null;
    if (b.stationIdx !== null) return b.stationIdx;
    const slot = this.mySlot();
    const part = this.timeline.parts[b.part];
    return slot === null || !part ? null : part.offset + stationFor(slot, b.step, part.stations);
  }

  private rows(rows: readonly WireRow[], placed: boolean, block = -1): AthleteBoardRow[] {
    const b = block >= 0 ? this.timeline.blocks[block] : null;
    const part = b ? this.timeline.parts[b.part] : null;
    const out: AthleteBoardRow[] = [];
    let i = 0;
    for (const [seat, reps, clean, pts] of rows) {
      const s = this.seats[seat];
      if (!s) continue;
      const points = pts < 0 ? null : pts;
      const prev = out[out.length - 1];
      const place = points === null || !placed ? null : prev && prev.points === points ? prev.place : i + 1;
      out.push({ seat, stationIdx: !b ? null : b.stationIdx !== null ? b.stationIdx : part ? part.offset + stationFor(s[2], b.step, part.stations) : null, name: s[1], reps, clean, points, place, you: seat === this.you, here: s[3] === 1 });
      i++;
    }
    return out;
  }

  view(): AthleteView {
    const at = locate(this.timeline, this.elapsed());
    const block = shownBlock(this.timeline, at.seg);
    const working = at.seg.block >= 0 ? at.seg.block : at.seg.nextBlock;
    const after = at.seg.block >= 0 ? at.seg.nextBlock : working >= 0 && working + 1 < this.timeline.blocks.length ? working + 1 : -1;
    const stationIdx = working >= 0 ? this.stationOfBlock(working) : null;
    const en = this.ended;
    let recap: AthleteRecap | null = null;
    if (en) {
      const mine = en.at.find((a) => a[0] === this.you);
      recap = {
        mode: SCORING_MODES[en.m],
        standings: this.rows(en.st, true),
        blocksWon: en.w.filter((w) => w[1] === this.you).length,
        stationsWon: en.sw.filter((w) => w[1] === this.you).map((w) => ({ stationIdx: w[0], value: w[2] })),
        marks: en.pb.filter((p) => p[0] === this.you).map((p) => ({ stationIdx: p[1], clean: p[2], was: p[3] < 0 ? null : p[3], kind: (['station', 'test', 'finisher'] as const)[p[4]] ?? 'station' })),
        attendance: mine ? { status: mine[1] as 0 | 1 | 2 | 3, visits: mine[2], of: mine[3] } : null,
      };
    }
    return {
      phase: en ? 'ended' : this.clock.epoch === 0 ? (this.coachUp ? 'waiting' : 'connecting') : this.clock.running ? 'live' : 'paused',
      coachHere: this.coachUp,
      at,
      stationIdx,
      grading: stationIdx === null ? 'none' : this.timeline.grading[stationIdx],
      nextStationIdx: after >= 0 && after !== working ? this.stationOfBlock(after) : null,
      tally: (block >= 0 ? this.tallies.get(block) : undefined) ?? NO_TALLY,
      lastFaults: this.faults && this.faults.block === block ? this.faults.faults : [],
      block,
      mode: this.board?.mode ?? 'graded',
      board: this.board && this.board.block === block ? this.rows(this.board.rows, true, block) : [],
      cue: this.cue, shout: this.shout, recap,
      video: ((v) => ({ offered: v.eligible, coachAsks: v.coach, mine: v.client, on: videoAgreed(v), ask: v.eligible && v.coach && !v.client && !this.notNow && !en }))(this.vid.state),
    };
  }
}
