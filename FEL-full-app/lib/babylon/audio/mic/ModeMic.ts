// ModeMic — THE MIC inside a mode: one per run (THE MIC, 2026-09-24).
//
// A mode makes one in load() with the event groups it needs and the court it is on, calls `say()` at its moments (the sites are
// mapped in ~/Claude/outbox/finish-release/mic/MAP.md), `update()` every frame and `dispose()` on the way out. Behind it: the
// banks for the court's MC, the sidekick, the crowd and the players load in the background (the mode never waits on them); the
// director picks the lines; VoiceKit plays them on the court's PA; the caption goes on the HUD (`mic`, `micWho`) so a muted
// player, a deaf player and a screen reader get the call too.
//
// Speech runs on real time, not the game's clock: a slow-mo or a hit-stop must not stretch the MC.

import type { ModeContext } from '@/lib/babylon/core/ModeHarness';
import { MicDirector, type CastScript, type MicCue, type MicEvent, type MicLine } from './MicDirector';
import { guestLines } from './guestCourt';
import { VoiceKit, captionWithoutAudio, type BankIndex, type VoicePlayResult } from './VoiceKit';
import { deviceLineMemory, saveLineMemory } from '../voice/lineMemory';
import { CROWD, SIDEKICK, castById, mcFor } from './cast';
import type { MicGroup } from './moments';

// PIPELINES (2026-10-06): approved adult acting lines as an occasional, credited crowd mic (lib/pipelines/crowdMic.ts).
import { CrowdMicPicker } from '@/lib/pipelines/crowdMic';
import { crowdMoment } from '../../visual/crowd/crowdLife';
import { fetchCommunity } from '@/lib/pipelines/client';
// lane/hoops-sound (2026-12-08): the court music and the play-by-play booth ride THE MIC in the runs and 3-Point (court/CourtShow.ts)
import { BOOTH_CAST, CourtShow } from '../court/CourtShow';
import type { PbpPowerEvent, CupRound } from '../pbp/PlayByPlay';
import { sideBySideOn, sideBySideRequested } from '@/lib/hoops/sideBySide';
import { cupGameOf } from '@/lib/hoops/lastFormStore';
import { roundName } from '@/lib/hoops/lastForm';

export interface ModeMicOpts {
  /** The event groups this mode's MC needs ('shared' always rides along; 'names' for the dunk and game-dunk stingers). */
  groups: (MicGroup | 'names')[];
  court?: string | null;
  /** Who speaks on the court: a player id the mode uses → the voice (cast id). */
  players?: Record<string, string>;
  crowd?: boolean;
  /** Load the coach (movement play: the form read after an attempt, spoken as who: 'coach'). */
  coach?: boolean;
  seed?: number;
  /** FIRST-DUNK-BUDGET (2026-10-17): load only the banks' indexes (the words) now, and their AUDIO when the mode calls
   *  `loadAudio()` — the dunk's first download carried ~6 MB of voices. Until then every line is its caption. */
  deferAudio?: boolean;
}

/** The last cues, for probes (`window.__FEL_MIC__`). */
const LOG: { t: number; cast: string; clips: string[]; caption: string; played: boolean; result: VoicePlayResult }[] = [];
function logCue(c: MicCue, result: VoicePlayResult): void {
  const played = result === 'played';
  LOG.push({ t: Math.round(performance.now()), cast: c.cast, clips: c.clips, caption: c.caption, played, result });
  if (LOG.length > 80) LOG.shift();
  console.info(`[MIC] ${c.cast}${played ? '' : result === 'dropped' ? ' (dropped: the lane was busy or the moment passed)' : ' (caption only)'}: ${c.caption}`);
  if (typeof window !== 'undefined') (window as unknown as { __FEL_MIC__?: typeof LOG }).__FEL_MIC__ = LOG;
}

const now = (): number => performance.now() / 1000;
/** TUNED (VOICEOVER 2026-10-06): a follow-up line (`then`) is stale after 4 s, was 8 s: a rival's jab or an intro 8 s after the
 *  moment it answered is one of the "late" lines the owner hears. */
const THEN_STALE_SEC = 4;

export class ModeMic {
  private director: MicDirector | null = null;
  private readonly court: string;
  private readonly mc: string;
  private captionUntil = 0;
  private holdUntil = 0;
  private pending: { ev: MicEvent; at: number } | null = null;
  private filler: string | string[] | null = null;
  private seq: { ev: MicEvent; at: number }[] = [];
  private crowdIdle: string | null = null;
  private disposed = false;
  private audioAsked = false;   // FIRST-DUNK-BUDGET: a deferAudio mic's loadAudio() has run
  private readonly crowdMic = new CrowdMicPicker();
  private crowdPending: { pick: NonNullable<ReturnType<CrowdMicPicker['hear']>>; at: number } | null = null;
  /** lane/hoops-sound: the court music and the booth (null outside the runs and 3-Point, or with both knobs off). */
  private readonly show: CourtShow | null;
  /** lane/hoops-sound: a waiting big call is being said now (the show heard it when it came in). */
  private reSaying = false;

  constructor(private readonly ctx: ModeContext, private readonly o: ModeMicOpts) {
    this.court = o.court ?? ctx.location ?? 'venice';
    this.mc = mcFor(this.court);
    if (o.deferAudio) VoiceKit.holdAudio(true);
    this.show = makeShow(this, o);
    void this.load();
    void fetchCommunity('mc-lines').then((l) => this.crowdMic.setLines(l)).catch(() => { /* no community lines */ });
  }

  /** Something happened. Before the banks are in, a big moment waits (up to 1.5 s); anything smaller is let go. */
  say(ev: MicEvent): void {
    if (this.disposed) return;
    crowdMoment(this.ctx?.scene, ev.moment, ev.tier);   // art plan phase 5 (lane/art-courts): the court's crowds answer the play (art.crowdReactions; off: nothing)
    // lane/hoops-sound: the show hears every moment once (a big call that waited for the banks is not heard twice); a rendered booth
    // take that answers this play stands in for the MC's own booth line
    const boothTook = !this.reSaying && !!this.show?.hear(ev, now());
    if (!this.director) { if ((ev.priority ?? 1 + (ev.tier ?? 0)) >= 2) this.pending = { ev, at: now() }; return; }
    if (now() < this.holdUntil && !ev.who) {   // the booth is holding its breath (the dunk's flight): only the stands react
      if (ev.crowd) this.run(this.director.crowd(ev.crowd.moment, ev.crowd.n, now(), ev.tier));
      return;
    }
    const cues = this.director.hear(ev, now());
    this.run(boothTook ? cues.filter((c) => c.channel !== 'booth') : cues);
    this.communityLine(ev.moment);
  }
  /** PIPELINES: now and then, a fan's approved line for this moment, handed the mic once the booth is done talking. */
  private communityLine(moment: string): void {
    const pick = this.crowdMic.hear(moment, now());
    if (pick) this.crowdPending = { pick, at: now() };
  }
  private crowdTurn(t: number): void {
    const p = this.crowdPending;
    if (!p || !this.director) return;
    if (t - p.at > 8) { this.crowdPending = null; return; }   // the moment has passed
    if (t < this.director.boothBusyUntil + 0.4 || t < this.holdUntil) return;
    this.crowdPending = null;
    void VoiceKit.playUrl(p.pick.line.url, this.court, () => {
      if (this.disposed) return;
      this.ctx.setHud({ mic: p.pick.caption, micWho: p.pick.who, micVoiced: true });   // hoops-p08: the fan's clip is playing
      this.captionUntil = now() + 4;
    });
  }
  /** Say this once the booth is free (an intro after the welcome, a rival's jab after the MC's call). Stale after THEN_STALE_SEC. */
  then(ev: MicEvent): void { if (!this.disposed) this.seq.push({ ev, at: now() }); }
  /** The stands alone (they react to a trick in the air while the booth holds). */
  crowd(moment: string, n: number): void { if (this.director && !this.disposed) this.run(this.director.crowd(moment, n, now())); }
  /** Pre-pick and decode the line for a moment that is about to happen (a dunk in the air → its make call). */
  expect(ev: MicEvent): void { if (this.director) VoiceKit.prefetch(this.director.prefetch(ev)); }
  /** Every frame. */
  update(): void {
    if (this.disposed) return;
    const t = now();
    if (this.director) {
      if (this.pending && t - this.pending.at <= 1.5) { const p = this.pending; this.pending = null; this.reSaying = true; try { this.say(p.ev); } finally { this.reSaying = false; } }
      else this.pending = null;
      if (t >= this.holdUntil) {
        this.run(this.director.tick(t));
        this.seq = this.seq.filter((s) => t - s.at < THEN_STALE_SEC);
        if (this.seq.length && t >= this.director.boothBusyUntil + 0.25) { const s = this.seq.shift()!; this.say(s.ev); }
        this.crowdTurn(t);   // PIPELINES
      }
    }
    if (this.captionUntil && t >= this.captionUntil) { this.captionUntil = 0; this.ctx.setHud({ mic: '', micWho: '' }); }
    this.show?.tick(t, typeof this.ctx?.phase === 'function' && this.ctx.phase() === 'playing');   // lane/hoops-sound
  }
  /** lane/hoops-sound: the run's score, every frame (one hook line in each run's micTick): the booth reads what a bucket meant from
   *  it, and the court music how close the game is. `clockLeft`: the 3v3's game clock (null in a 1v1). */
  score(us: number, them: number, target: number, clockLeft: number | null = null): void {
    if (!this.disposed) this.show?.score(us, them, target, clockLeft, now());
  }
  /** lane/hoops-sound: THE HOOK for lane/hoops-powers: an evolution ready, on, countered, knocked back or spent, and the rule card. */
  pbp(ev: PbpPowerEvent): void { if (!this.disposed) this.show?.power(ev, now()); }
  /** lane/hoops-sound: the show (probes, tests). */
  get courtShow(): CourtShow | null { return this.show; }
  /** The booth fills quiet stretches with this moment ('filler.banter', 'filler.crowd'); null while play is live. */
  setFiller(moments: string | string[] | null): void { this.filler = moments; this.director?.setFiller(moments, now()); }
  /** The stands talk among themselves. */
  setCrowdIdle(moment: string | null): void { this.crowdIdle = moment; this.director?.setCrowdIdle(moment, now()); }
  /** The booth stays silent for `sec` (the dunk: from take-off to contact the only sounds are the rhythm cues). */
  hold(sec: number): void { this.holdUntil = Math.max(this.holdUntil, now() + sec); }
  release(): void { this.holdUntil = 0; }
  /** Cut the booth (a skip, a reset). */
  hush(): void { this.seq = []; this.director?.hush(now()); VoiceKit.stop('booth', 0.08); this.clearCaption(); }
  dispose(): void {
    this.disposed = true;
    if (this.o.deferAudio) VoiceKit.holdAudio(false);   // the hold is this mic's, not the next mode's
    saveLineMemory();   // VOICEOVER: the next run picks up the rounds where this one left off
    this.show?.dispose();   // lane/hoops-sound: the music fades out, the booth's lines are remembered
    VoiceKit.stopAll(0.12);
    this.clearCaption();
  }
  /** FIRST-DUNK-BUDGET: a `deferAudio` mic's voices — the banks' audio, held back until now. Idempotent. */
  loadAudio(): void {
    if (!this.o.deferAudio || this.audioAsked || this.disposed) return;
    this.audioAsked = true;
    VoiceKit.holdAudio(false);
    void VoiceKit.load(this.needs());
  }
  get booth(): { mc: string; side: string } { return { mc: this.mc, side: SIDEKICK }; }
  /** The voices are in (a call can be spoken). */
  get ready(): boolean { return !!this.director; }

  // ── internals ─────────────────────────────────────────────────────────────────────────────────────────────────────
  /** The banks this mic speaks from: the MC and the sidekick in each group, the crowd, the players' chatter, the coach. */
  private needs(): { cast: string; group: string }[] {
    const groups = [...new Set<string>(['shared', ...this.o.groups])];
    const needs: { cast: string; group: string }[] = [];
    for (const g of groups) { needs.push({ cast: this.mc, group: g }); if (g !== 'names') needs.push({ cast: SIDEKICK, group: g }); }
    for (const c of this.crowdCast()) needs.push({ cast: c, group: 'crowd' });
    const players = [...new Set(Object.values(this.o.players ?? {}))];
    for (const p of players) needs.push({ cast: p, group: 'chatter' });
    if (this.o.coach) needs.push({ cast: 'coach', group: 'coach' });
    if (this.show) needs.push(...CourtShow.needs());   // lane/hoops-sound: the booth's bank (an empty index until rendered)
    return needs;
  }
  private crowdCast(): readonly string[] { return this.o.crowd !== false ? CROWD : []; }
  private async load(): Promise<void> {
    const needs = this.needs(), crowd = this.crowdCast();
    // FIRST-DUNK-BUDGET: a deferAudio mic reads the words now (the director and the captions need them) and the audio on loadAudio()
    const idx = await (this.o.deferAudio && !this.audioAsked ? VoiceKit.loadIndex(needs) : VoiceKit.load(needs));
    if (this.disposed) return;
    this.show?.setBank(idx.find((i) => i.cast === BOOTH_CAST) ?? null);   // lane/hoops-sound
    this.director = new MicDirector({
      scripts: toScripts(idx.filter((i) => i.cast !== BOOTH_CAST)).map((sc) => (sc.cast === this.mc ? { ...sc, lines: [...guestLines(this.mc, this.court, sc.lines)] } : sc)),   // a guest MC never names its home court (guestCourt.ts)
      booth: { mc: this.mc, side: SIDEKICK },
      crowd: crowd.filter((c) => idx.some((i) => i.cast === c)),
      players: this.o.coach ? { ...this.o.players, coach: 'coach' } : this.o.players,
      seed: this.o.seed ?? Math.floor(Math.random() * 2 ** 31),   // a fixed seed opened every session with the same two shouts
      memory: deviceLineMemory(),   // VOICEOVER: the shuffle bags outlive the run (lineMemory.ts)
    });
    if (this.filler) this.director.setFiller(this.filler, now());
    if (this.crowdIdle) this.director.setCrowdIdle(this.crowdIdle, now());
  }
  private run(cues: MicCue[]): void {
    for (const c of cues) {
      const caption = c.channel !== 'crowd';
      // VOICEOVER: the caption goes up when the audio actually starts (onStart: a line that waited its turn shows then, not
      // when it was asked for), or at once when there is no audio (muted, no bank, no Web Audio: the words still land). A line
      // the lane dropped (stale, cooling down, a bigger moment had the mic) shows nothing: nothing was said.
      void VoiceKit.playEx(c, this.court, () => { if (caption) this.showCaption(c, true); }).then((r) => {
        logCue(c, r);
        if (captionWithoutAudio(r) && caption) this.showCaption(c, false);
      });
    }
  }
  /** hoops-p08: `voiced` — the line's audio started (the hosts keep its subtitle off while the voice carries it, lib/babylon/ui/hudHints
   *  showMicCaption); false when there is no audio and the words are the only way the line lands. */
  private showCaption(c: MicCue, voiced: boolean): void {
    if (this.disposed) return;
    this.ctx.setHud({ mic: c.caption, micWho: c.speaker, micVoiced: voiced });
    this.captionUntil = now() + c.sec + 0.7;
  }
  /** lane/hoops-sound: the booth's caption-only line (no audio: the words always show). */
  boothCaption(text: string, who: string, sec: number): void {
    if (this.disposed) return;
    this.ctx.setHud({ mic: text, micWho: who, micVoiced: false });
    this.captionUntil = now() + sec;
  }
  /** lane/hoops-sound: a rendered booth line started. */
  boothVoiced(c: MicCue): void { this.showCaption(c, true); }
  get boothBusyUntil(): number { return this.director?.boothBusyUntil ?? 0; }
  get courtName(): string { return this.court; }
  private clearCaption(): void { this.captionUntil = 0; try { this.ctx.setHud({ mic: '', micWho: '' }); } catch { /* the harness is gone */ } }
}

/** The loaded banks as the director's scripts: one per cast, its lines from every group that arrived. */
export function toScripts(idx: readonly BankIndex[]): CastScript[] {
  const by = new Map<string, MicLine[]>();
  for (const b of idx) by.set(b.cast, [...(by.get(b.cast) ?? []), ...b.lines]);
  return [...by.entries()].map(([cast, lines]) => {
    const c = castById(cast);
    return { cast, role: c?.role ?? 'crowd', name: c?.name ?? cast.toUpperCase(), lines };
  });
}

/** lane/hoops-sound: the show for this mic — the runs ('game': 1v1 / 3v3, told apart by their players: a 3v3 seats mates) and
 *  3-Point ('three'); none for the dunk, the duel or the carnival. Side by Side and a Last Form Standing round are read from the page. */
function makeShow(mic: ModeMic, o: ModeMicOpts): CourtShow | null {
  const groups = o.groups as string[];
  const mode = groups.includes('three') ? 'three' : groups.includes('game') ? (Object.keys(o.players ?? {}).some((k) => k.startsWith('mate')) ? 'threes' : 'ones') : null;
  if (!mode) return null;
  let sbs = false, cup: CupRound | null = null;
  try {
    const search = typeof window !== 'undefined' && window.location ? window.location.search : '';
    sbs = mode !== 'three' && sideBySideOn() && sideBySideRequested(search);
    const game = search ? cupGameOf(search) : null;
    if (game) {
      const m = game.cup.matches[game.index];
      const name = roundName(game.cup.size, m?.round ?? 0);
      cup = name === 'FINAL FORM' ? 'final' : name === 'EVOLVED' ? 'evolved' : 'first';
    }
  } catch { /* no page: a plain run */ }
  const show = new CourtShow({
    court: mic.courtName,
    boothBusyUntil: () => mic.boothBusyUntil,
    caption: (text, who, sec) => mic.boothCaption(text, who, sec),
    voiced: (cue) => mic.boothVoiced(cue),
  }, { mode, sbs, cup });
  return show.music || show.pbp ? show : null;
}
