// THE COURT SHOW — the court music and the play-by-play booth inside THE MIC (lane/hoops-sound, 2026-12-08).
//
// ModeMic owns one when its mode is a run (1v1, 3v3: the 'game' group) or the 3-Point contest ('three'), and hands it every moment
// the mode already sends the mic, the score (ModeMic.score, one hook line per mode) and the hoops-powers events (ModeMic.pbp).
// From those it:
//   - sets the music's level (courtMood: calm before the tip, groove, build when it is close late, clutch at game point), dips it
//     under a big play, and plays the sting on the result (CourtMusic);
//   - picks the booth's call (PlayByPlay) and delivers it through THE MIC's own pipeline: a rendered take in the booth's bank
//     (public/audio/voice/v1/booth/pbp.json) plays on the voice lane (VoiceKit: it waits for the MC, never talks over him, ducks
//     the music); a CONTEXT call with no take yet goes up as the caption (the MC chip's lower third, the CC switch), when the booth
//     is free; a PLAY call with no take stays unsaid (the MC's voiced call covers the play).
// The booth's volume is the player's PLAY-BY-PLAY level (lib/audio/pbpLevel.ts), on top of the VOICE slider.

import type { MicCue } from '../mic/MicDirector';
import type { MicEvent } from '../mic/MicDirector';
import { VoiceKit, captionWithoutAudio, type BankIndex } from '../mic/VoiceKit';
import { pbpLevel, setCourtShowLive } from '@/lib/audio/pbpLevel';
import { reducedMotion } from '@/lib/a11y/reducedMotion';
import { CourtMusic, type CourtMusicStats } from './CourtMusic';
import { courtMusicOn, styleFor, type CourtState, type MoodLevel } from './courtMood';
import { PlayByPlay, pbpOn, type CupRound, type PbpCall, type PbpMode, type PbpPowerEvent } from '../pbp/PlayByPlay';

import { BOOTH_CAST, BOOTH_GROUP, BOOTH_NAME } from '../pbp/boothIds';
export { BOOTH_CAST, BOOTH_GROUP, BOOTH_NAME };
/** TUNED (new): a caption-only call waits this long at most for the booth to be free, and two are at least this far apart. */
const CAPTION_WAIT_SEC = 2.5;
const CAPTION_GAP_SEC = 2;
const RECENT_KEY = 'fel-pbp-recent';
const RECENT_MAX = 80;

/** The moments that dip the music (the biggest plays). */
const BIG = new Set(['game.poster', 'game.alleyoop']);

export interface CourtShowHost {
  /** When the booth (the MC and the sidekick) is busy until (seconds, the mic's clock). */
  boothBusyUntil(): number;
  /** Put a caption-only line up (the MC chip's lower third). */
  caption(text: string, who: string, sec: number): void;
  /** A rendered line started: its caption, as every voiced line's. */
  voiced(cue: MicCue): void;
  court: string;
}

export interface CourtShowOpts { mode: PbpMode; sbs?: boolean; cup?: CupRound | null }

function readRecent(): string[] {
  try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as unknown; return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(-RECENT_MAX) : []; }
  catch { return []; }
}
function writeRecent(ids: readonly string[]): void {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([...readRecent(), ...ids].slice(-RECENT_MAX))); } catch { /* private window: this run only */ }
}

export class CourtShow {
  readonly music: CourtMusic | null;
  readonly pbp: PlayByPlay | null;
  private bank: BankIndex | null = null;
  private readonly state: CourtState = { phase: 'pre', us: 0, them: 0, target: 0, clockLeft: null, point: false, streak: 0 };
  private pending: { call: PbpCall; at: number } | null = null;
  private lastCaptionAt = -Infinity;
  private disposed = false;
  /** For probes (`window.__FEL_COURT_SHOW__`): every booth call and what became of it. */
  readonly log: { t: number; event: string; text: string; how: 'voiced' | 'caption' | 'unsaid' | 'dropped' }[] = [];

  constructor(private readonly host: CourtShowHost, private readonly o: CourtShowOpts) {
    this.music = courtMusicOn() ? new CourtMusic({ style: styleFor(host.court), who: 'court' }) : null;
    this.pbp = pbpOn() ? new PlayByPlay({ mode: o.mode, sbs: o.sbs, cup: o.cup ?? null, recent: readRecent() }) : null;
    if (typeof window !== 'undefined') (window as unknown as { __FEL_COURT_SHOW__?: CourtShow }).__FEL_COURT_SHOW__ = this;
    setCourtShowLive({ music: !!this.music, pbp: !!this.pbp });
    // the calm presentation (the reduced-motion setting, the closest the app has to a reduced-audio one): the music never builds
    // past the groove — no clutch pad, no riser, no hook
    try { this.state.calm = reducedMotion(); } catch { /* no window */ }
  }

  /** The booth's bank (the index; audio is fetched the first time a line plays). */
  setBank(idx: BankIndex | null): void { this.bank = idx; }
  /** The banks THE MIC should fetch for the booth. */
  static needs(): { cast: string; group: string }[] { return pbpOn() ? [{ cast: BOOTH_CAST, group: BOOTH_GROUP }] : []; }

  /** The run's score (every frame). */
  score(us: number, them: number, target: number, clockLeft: number | null, now: number): void {
    this.state.us = us; this.state.them = them; this.state.target = target; this.state.clockLeft = clockLeft;
    const c = this.pbp?.score(us, them, now, target);
    if (c) this.deliver(c, now);
  }

  /** A moment the mode sent the mic. Returns true when a rendered booth take is answering this play (THE MIC drops the MC's own
   *  booth line for it, so the two never call the same bucket). */
  hear(ev: MicEvent, now: number): boolean {
    const m = ev.moment;
    // ── the music ──
    if (m === 'game.point') this.state.point = true;
    if (m.startsWith('momentum.')) this.state.streak = m === 'momentum.fire' ? 3 : m === 'momentum.hot' ? 2 : m === 'momentum.warming' ? 1 : 0;
    if (BIG.has(m) || (ev.priority ?? 0) >= 3 && !m.startsWith('game.win') && !m.startsWith('game.loss') && !m.startsWith('game.draw')) this.music?.moment();
    if (m === 'game.win' || m === 'three.champion') { this.state.phase = 'over'; this.music?.sting(true); }
    if (m === 'game.loss' || m === 'three.out') { this.state.phase = 'over'; this.music?.sting(false); }
    if (m === 'game.draw') { this.state.phase = 'over'; this.music?.sting(false); }
    if (this.o.mode === 'three') this.threeLevel(m);
    // ── the booth ──
    if (!this.pbp) return false;
    if (m === 'game.win' || m === 'game.loss' || m === 'game.draw') {
      const c = this.pbp.final(m === 'game.win' ? 'win' : m === 'game.loss' ? 'loss' : 'draw');
      if (c) this.afterBooth(c, now);
      return false;
    }
    if (m === 'intro.court' || m === 'game.intro.ones' || m === 'game.intro.threes') {
      const c = this.pbp.tip();
      if (c) this.pending = { call: c, at: now };   // after the MC's welcome
      return false;
    }
    const c = this.pbp.hear(m, ev.tags, now);
    if (!c) return false;
    if (!c.context) {
      if (this.rendered(c.lineId)) { this.voice(c, now); return true; }
      this.log.push({ t: now, event: c.event, text: c.text, how: 'unsaid' });
      return false;
    }
    this.deliver(c, now);
    return false;
  }

  /** THE HOOK for lane/hoops-powers (ModeMic.pbp). */
  power(ev: PbpPowerEvent, now: number): void {
    const c = this.pbp?.power(ev, now);
    if (c) this.deliver(c, now);
  }

  /** Every frame (the mic's clock), with the mode's phase. */
  tick(now: number, live: boolean): void {
    if (this.disposed) return;
    if (live && this.state.phase === 'pre') this.state.phase = 'live';
    if (this.music) {
      if (this.o.mode !== 'three') this.music.setState(this.state);
      this.music.update();
    }
    const p = this.pending;
    if (p) {
      if (now - p.at > CAPTION_WAIT_SEC + 6) this.pending = null;
      else if (now >= this.host.boothBusyUntil() + 0.3 && now - this.lastCaptionAt >= CAPTION_GAP_SEC) { this.pending = null; this.deliver(p.call, now, true); }
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    setCourtShowLive({ music: false, pbp: false });
    this.music?.dispose();
    if (this.pbp) writeRecent(this.pbp.history);
  }

  get musicStats(): CourtMusicStats | null { return this.music?.stats ?? null; }
  get musicLevel(): MoodLevel | null { return this.music?.level ?? null; }

  // ── internals ─────────────────────────────────────────────────────────────────────────────────────────────────────
  private threeLevel(m: string): void {
    const mu = this.music; if (!mu) return;
    const to: Partial<Record<string, MoodLevel>> = {
      'three.intro': 0, 'three.go': 1, 'three.rack': 1, 'three.streak': 2, 'three.fire': 2, 'three.lastrack': 2, 'three.clock': 3,
      'three.results': 0, 'three.final': 2, 'three.clinch': 3,
    };
    const lv = to[m];
    if (lv !== undefined) mu.setLevel(lv);
  }
  private rendered(lineId: string): boolean { return !!this.bank?.bank && this.bank.lines.some((l) => l.id === lineId); }

  /** A context call: its rendered take on the voice lane, else its caption once the booth is free. `now` forces the caption. */
  private deliver(c: PbpCall, now: number, force = false): void {
    if (this.rendered(c.lineId)) { this.voice(c, now); return; }
    if (!force && (now < this.host.boothBusyUntil() || now - this.lastCaptionAt < CAPTION_GAP_SEC)) {
      // one waiting at a time: a bigger call replaces a smaller one, never the other way
      if (!this.pending || c.priority >= this.pending.call.priority) this.pending = { call: c, at: now };
      else this.log.push({ t: now, event: c.event, text: c.text, how: 'dropped' });
      return;
    }
    this.captionNow(c, now);
  }
  /** The result: the runs stop ticking THE MIC once the game has ended, so the call cannot wait in `pending`. A rendered take goes
   *  on the voice lane (which waits for the MC itself); a caption comes up on a timer once the MC's own result line is over. */
  private afterBooth(c: PbpCall, now: number): void {
    if (this.rendered(c.lineId)) { this.voice(c, now); return; }
    if (typeof setTimeout !== 'function') { this.captionNow(c, now); return; }
    // a turn later, THE MIC's director has booked the MC's result line (ModeMic.say hears the show first), so the booth knows its wait
    setTimeout(() => {
      if (this.disposed) return;
      const wait = Math.min(6, Math.max(0, this.host.boothBusyUntil() + 0.3 - now));
      if (wait <= 0) this.captionNow(c, now);
      else setTimeout(() => { if (!this.disposed) this.captionNow(c, now + wait); }, wait * 1000);
    }, 0);
  }
  private captionNow(c: PbpCall, now: number): void {
    this.lastCaptionAt = now;
    this.host.caption(c.text, BOOTH_NAME, Math.max(1.6, c.text.split(/\s+/).length / 2.6) + 0.8);
    this.log.push({ t: now, event: c.event, text: c.text, how: 'caption' });
  }
  private voice(c: PbpCall, now: number): void {
    const line = this.bank?.lines.find((l) => l.id === c.lineId);
    const cue: MicCue = {
      cast: BOOTH_CAST, role: 'player', channel: 'booth', clips: [`${BOOTH_CAST}/${c.lineId}`], caption: c.text, speaker: BOOTH_NAME,
      sec: line?.sec ?? Math.max(0.6, c.text.split(/\s+/).length / 2.6), priority: c.priority, interrupt: false, pan: 0, gain: pbpLevel(), moment: `pbp:${c.event}`,
    };
    if (!(pbpLevel() > 0)) { if (c.context) this.captionNow(c, now); return; }   // the booth turned all the way down: words only
    this.log.push({ t: now, event: c.event, text: c.text, how: 'voiced' });
    void VoiceKit.playEx(cue, this.host.court, () => this.host.voiced(cue)).then((r) => {
      if (captionWithoutAudio(r) && c.context) this.host.caption(c.text, BOOTH_NAME, cue.sec + 0.7);
    });
  }
}
