// COURT MUSIC — the groove, played (lane/hoops-sound, 2026-12-08). courtMood.ts says how it should feel and whether it may play;
// courtGroove.ts says which notes; this turns them into sound on SoundKit's music bus.
//
//   - ON THE MUSIC BUS. Everything goes into SoundKit.graph().music, so the player's MUSIC slider, the output preset, the master
//     limiter and the duck under every voice (SoundKit.duckForVoice, which VoiceKit already calls for each line) all apply with no
//     code here. Its own chain: the court level (hoops.courtMusicDb) → the moment dip (a big play) → the tone (CALM rolls the top
//     off, like music from a speaker across the park) → the bus.
//   - SCHEDULED A BAR AT A TIME on the audio clock, with SongClock's plan16ths (a 16th already behind the clock is passed over,
//     never played late in a burst). A bar is queued when its downbeat comes inside the lookahead; the level is read on that
//     downbeat (MoodGate), so the music only changes on the one. A sting or a silence takes back whatever is queued.
//   - THE DRUMS are the FEL 808 kit (public/audio/kits/808, FEL's own stems: four files, 104 KB to fetch, about 0.23 MB decoded; plus one 2.5 s noise buffer, about 0.48 MB); every other part is
//     synthesised. A kit that has not loaded (or data saver) plays the synth drums.
//   - THE SOUNDTRACK steps aside: while the court music is audible it holds music focus (lib/soundtrack/focus), so the creator
//     soundtrack's bed fades out behind it and comes back when the court music stops.
//   - SILENT when courtMood.musicSilence says so (the knob, the age block, the music or sound switch off, the soundtrack switched
//     off, the MUSIC slider at 0), re-read every frame: a change mid-game fades it out (or back in on the next bar).
//
// Browser-only (Web Audio). The decisions are in the pure modules beside it.

import { SoundKit } from '../SoundKit';
import { plan16ths } from '../SongClock';
import { claimMusicFocus } from '@/lib/soundtrack/focus';
import { AGE_BLOCK_COOKIE, AGE_BLOCK_STORAGE_KEY, AGE_BLOCK_VALUE } from '@/lib/privacy/ageScreen';
import { MoodGate, courtMusicDb, courtMusicMomentDb, courtMusicOn, moodFor, musicSilence, type CourtState, type CourtStyle, type MoodLevel, type MusicSilence } from './courtMood';
import { barNotes, stingNotes, swungAt16, type Inst, type Note } from './courtGroove';

const LOOKAHEAD_SEC = 0.3;
const KIT: Partial<Record<Inst, string>> = { kick: 'kick', snare: 'snare', hat: 'hat', ohat: 'openhat' };
/** TUNED (new): each part's level inside the music's own mix (the court level sets the whole). */
const PART_GAIN: Record<Inst, number> = { kick: 0.95, snare: 0.6, hat: 0.22, ohat: 0.2, shaker: 0.1, bass: 0.55, keys: 0.16, pad: 0.07, lead: 0.12, riser: 0.12, crash: 0.16 };
/** TUNED (new): CALM's tone: the top rolled off. Every other level plays open. */
const CALM_TONE_HZ = 1500, OPEN_TONE_HZ = 15000;

const dbToGain = (db: number): number => Math.pow(10, db / 20);

function readAgeLocked(): boolean {
  try {
    if (typeof document !== 'undefined' && document.cookie.split(';').some((c) => c.trim() === `${AGE_BLOCK_COOKIE}=${AGE_BLOCK_VALUE}`)) return true;
    return typeof localStorage !== 'undefined' && localStorage.getItem(AGE_BLOCK_STORAGE_KEY) != null;
  } catch { return false; }
}
function readSoundtrackEnabled(): boolean {
  try { return typeof localStorage === 'undefined' ? true : (JSON.parse(localStorage.getItem('fel-soundtrack-prefs') ?? '{}') as { enabled?: boolean }).enabled !== false; }
  catch { return true; }
}
function readSaveData(): boolean {
  try { return (navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData === true; } catch { return false; }
}
/** assumption: a phone (a coarse pointer, or four cores or fewer) plays the lite arrangement. */
export function liteDevice(): boolean {
  try {
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency ?? 8 : 8;
    return coarse || cores <= 4;
  } catch { return false; }
}

const kitCache = new Map<string, Promise<AudioBuffer | null>>();
function loadKit(ctx: BaseAudioContext, name: string): Promise<AudioBuffer | null> {
  let p = kitCache.get(name);
  if (!p) {
    p = (async () => {
      try {
        const res = await fetch(`/audio/kits/808/${name}.wav`);
        if (!res.ok) return null;
        return await ctx.decodeAudioData(await res.arrayBuffer());
      } catch { return null; }
    })();
    kitCache.set(name, p);
  }
  return p;
}

export interface CourtMusicOpts {
  style: CourtStyle;
  /** The phone arrangement (default: liteDevice()). */
  lite?: boolean;
  /** Who holds music focus (the soundtrack's "paused for …"). */
  who?: string;
  /** For a probe: a context and an output to render into instead of SoundKit's (an OfflineAudioContext). */
  rig?: { ctx: BaseAudioContext; out: AudioNode; conditions?: () => Partial<Parameters<typeof musicSilence>[0]> };
}

export interface CourtMusicStats { level: MoodLevel; silence: MusicSilence | null; bars: number; notes: number; nodes: number; kit: number; lite: boolean }

export class CourtMusic {
  private readonly style: CourtStyle;
  private readonly lite: boolean;
  private readonly gate = new MoodGate(0);
  private ctx: BaseAudioContext | null = null;
  private chain: { level: GainNode; moment: GainNode; tone: BiquadFilterNode } | null = null;
  private kit = new Map<string, AudioBuffer>();
  private startedAt = 0; private next16 = 0; private running = false;
  private queued: { node: AudioScheduledSourceNode; at: number }[] = [];
  private release: (() => void) | null = null;
  private disposed = false;
  private noiseBuf: AudioBuffer | null = null;
  private lastSilence: MusicSilence | null | undefined = undefined;
  private stingAt = -Infinity;
  readonly stats: CourtMusicStats;

  constructor(private readonly o: CourtMusicOpts) {
    this.style = o.style;
    this.lite = o.lite ?? liteDevice();
    this.stats = { level: 0, silence: null, bars: 0, notes: 0, nodes: 0, kit: 0, lite: this.lite };
  }

  /** The run's state (every frame or on a change): the level the next bar asks for. */
  setState(s: CourtState): void { this.gate.ask(moodFor(s)); }
  /** Ask a level directly (3-Point's moments, the bracket menu). */
  setLevel(level: MoodLevel): void { this.gate.ask(level); }
  get level(): MoodLevel { return this.gate.level; }
  /** Phase 6 Audio (#35): expose tone filter node for CrowdMusicDirector smooth ramps. */
  toneNode(): BiquadFilterNode | null { return this.chain?.tone ?? null; }

  /** A big play: the music dips for a beat and comes back. */
  moment(): void {
    const c = this.chain, ctx = this.ctx; if (!c || !ctx || !this.running) return;
    const t = ctx.currentTime, low = dbToGain(courtMusicMomentDb());
    c.moment.gain.cancelScheduledValues(t);
    c.moment.gain.setTargetAtTime(low, t, 0.03);
    c.moment.gain.setTargetAtTime(1, t + 1.2, 0.28);
  }

  /** The result: what is queued is taken back, the sting plays on the next 8th, and the music falls to CALM. */
  sting(win: boolean): void {
    const ctx = this.ctx; if (!ctx || !this.running || this.disposed) return;
    const per16 = this.per16, now = ctx.currentTime;
    if (now - this.stingAt < 4) return;   // one sting per result
    this.stingAt = now;
    const idx = Math.ceil((now + 0.05 - this.startedAt) / per16 / 2) * 2;   // the next 8th
    const at = this.startedAt + idx * per16;
    this.cancelFrom(at);
    for (const n of stingNotes(this.style, win)) this.play(n, at + n.at16 * per16, per16);
    // the bars after the sting are CALM, from the next downbeat after it has rung (two bars)
    this.next16 = Math.ceil((idx + 32) / 16) * 16;
    this.gate.set(0);
  }

  /** Every frame (real time). Starts, schedules, and goes silent or comes back as the player's settings change. */
  update(): void {
    if (this.disposed) return;
    const silence = this.silence();
    this.stats.silence = silence;
    if (silence !== this.lastSilence) { this.lastSilence = silence; if (silence) this.stop(); }
    if (silence) return;
    if (!this.ensure()) return;
    const ctx = this.ctx!;
    if (!this.running) this.start(ctx);
    const per16 = this.per16;
    const plan = plan16ths({ startedAt: this.startedAt, next16: this.next16, per16, songNow: ctx.currentTime, lookahead: LOOKAHEAD_SEC, toAudio: (s) => s, audioNow: ctx.currentTime });
    for (const { idx, at } of plan.slots) if (idx % 16 === 0) this.scheduleBar(Math.floor(idx / 16), at, per16);
    this.next16 = plan.next16;
    if (this.queued.length > 160) this.queued = this.queued.filter((q) => q.at > ctx.currentTime - 1);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    SoundKit.registerMusicToneProvider(null);
    this.stop(0.4);
  }

  // ── internals ─────────────────────────────────────────────────────────────────────────────────────────────────────
  private get per16(): number { return 60 / this.style.bpm / 4; }

  private silence(): MusicSilence | null {
    const base = {
      on: courtMusicOn(),
      musicOn: this.o.rig ? true : SoundKit.musicOn,
      soundtrackEnabled: this.o.rig ? true : readSoundtrackEnabled(),
      ageLocked: this.o.rig ? false : readAgeLocked(),
      musicLevel: this.o.rig ? 1 : SoundKit.getVolumes().music,
    };
    return musicSilence({ ...base, ...(this.o.rig?.conditions?.() ?? {}) });
  }

  /** The context and the chain (built once). False: no Web Audio yet (before the first tap). */
  private ensure(): boolean {
    if (this.chain && this.ctx) return true;
    let ctx: BaseAudioContext, dest: AudioNode;
    if (this.o.rig) { ctx = this.o.rig.ctx; dest = this.o.rig.out; }
    else {
      if (!SoundKit.audioRunning) return false;
      const g = SoundKit.graph(); if (!g) return false;
      ctx = g.ctx; dest = g.music;
    }
    this.ctx = ctx;
    const level = ctx.createGain(); level.gain.value = 0;
    const moment = ctx.createGain(); moment.gain.value = 1;
    const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.Q.value = 0.5; tone.frequency.value = CALM_TONE_HZ;
    level.connect(moment).connect(tone).connect(dest);
    this.chain = { level, moment, tone };
    SoundKit.registerMusicToneProvider(() => this.toneNode());
    if (!readSaveData()) for (const [, name] of Object.entries(KIT)) {
      void loadKit(ctx, name!).then((b) => { if (b && !this.disposed) { this.kit.set(name!, b); this.stats.kit = this.kit.size; } });
    }
    return true;
  }

  private start(ctx: BaseAudioContext): void {
    this.running = true;
    // the grid starts on the next 16th a little ahead, and the level fades in over a beat (no click, no jump)
    this.startedAt = ctx.currentTime + 0.1; this.next16 = 0;
    const g = this.chain!.level.gain;
    g.cancelScheduledValues(ctx.currentTime); g.setValueAtTime(0, ctx.currentTime);
    g.setTargetAtTime(dbToGain(courtMusicDb()), ctx.currentTime, 0.25);
    if (!this.o.rig && !this.release) this.release = claimMusicFocus(this.o.who ?? 'court');
  }

  private stop(fade = 0.3): void {
    const ctx = this.ctx, c = this.chain;
    if (ctx && c) {
      c.level.gain.cancelScheduledValues(ctx.currentTime);
      c.level.gain.setTargetAtTime(0, ctx.currentTime, fade / 3);
      this.cancelFrom(ctx.currentTime + fade);
    }
    this.running = false;
    this.release?.(); this.release = null;
  }

  private cancelFrom(at: number): void {
    this.queued = this.queued.filter((q) => {
      if (q.at < at - 1e-6) return true;
      try { q.node.stop(0); } catch { /* not started, or done */ }
      try { q.node.disconnect(); } catch { /* gone */ }
      return false;
    });
  }

  private scheduleBar(bar: number, at: number, per16: number): void {
    const level = this.gate.bar();
    this.stats.level = level; this.stats.bars++;
    const ctx = this.ctx!, c = this.chain!;
    c.tone.frequency.setTargetAtTime(level === 0 ? CALM_TONE_HZ : OPEN_TONE_HZ, Math.max(ctx.currentTime, at), 0.15);
    for (const n of barNotes(this.style, level, bar, this.lite)) this.play(n, at + swungAt16(n.at16, this.style.swing) * per16, per16);
  }

  private play(n: Note, t: number, per16: number): void {
    const ctx = this.ctx!; const out = this.chain!.level;
    this.stats.notes++;
    const dur = n.dur16 * per16;
    const g = ctx.createGain(); g.connect(out); this.stats.nodes++;
    const peak = PART_GAIN[n.inst] * n.vel;
    const kitName = KIT[n.inst];
    const buf = kitName ? this.kit.get(kitName) : undefined;
    const src = (node: AudioScheduledSourceNode, end: number): void => { node.start(t); node.stop(end); this.queued.push({ node, at: t }); this.stats.nodes++; node.onended = () => { try { g.disconnect(); } catch { /* gone */ } }; };
    if (buf) {
      const s = ctx.createBufferSource(); s.buffer = buf; s.connect(g); g.gain.value = peak;
      src(s, t + Math.min(buf.duration, n.inst === 'ohat' ? dur : buf.duration));
      return;
    }
    const env = (attack: number, hold: number, release: number): void => {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
      g.gain.setValueAtTime(Math.max(0.0002, peak), t + attack + hold);
      g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
    };
    switch (n.inst) {
      case 'kick': {
        const o = ctx.createOscillator(); o.type = 'sine';
        o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
        o.connect(g); env(0.003, 0, 0.32); src(o, t + 0.36); return;
      }
      case 'snare': case 'hat': case 'ohat': case 'shaker': case 'crash': {
        const s = ctx.createBufferSource(); s.buffer = this.noise(ctx);
        const f = ctx.createBiquadFilter(); this.stats.nodes++;
        if (n.inst === 'snare') { f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.7; }
        else { f.type = 'highpass'; f.frequency.value = n.inst === 'shaker' ? 6000 : n.inst === 'crash' ? 4500 : 8000; }
        s.connect(f).connect(g);
        const rel = n.inst === 'snare' ? 0.16 : n.inst === 'hat' ? 0.045 : n.inst === 'shaker' ? 0.06 : n.inst === 'ohat' ? Math.min(dur, 0.3) : 2.4;
        env(0.002, 0, rel); src(s, t + rel + 0.02); return;
      }
      case 'bass': {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = n.freq ?? 55;
        o.frequency.setValueAtTime((n.freq ?? 55) * 1.06, t); o.frequency.exponentialRampToValueAtTime(n.freq ?? 55, t + 0.04);
        o.connect(g); env(0.006, Math.max(0, dur * 0.6), Math.max(0.08, dur * 0.4)); src(o, t + dur + 0.05);
        if (!this.lite) {   // a soft second harmonic so a phone speaker hears the line
          const h = ctx.createOscillator(); h.type = 'triangle'; h.frequency.value = (n.freq ?? 55) * 2;
          const hg = ctx.createGain(); hg.gain.value = 0.25; h.connect(hg).connect(g); this.stats.nodes++; src(h, t + dur + 0.05);
        }
        return;
      }
      case 'keys': {
        const kind = this.style.keys;
        const partials: [number, number][] = kind === 'organ' ? [[1, 1], [2, 0.5], [3, 0.3]] : kind === 'glass' ? [[1, 1], [3.01, 0.35]] : [[1, 1], [2, 0.2]];
        const voices = this.lite ? partials.slice(0, 1) : partials;
        for (const [mul, amp] of voices) {
          for (const det of this.lite ? [0] : [-5, 5]) {
            const o = ctx.createOscillator(); o.type = kind === 'organ' ? 'sine' : 'triangle';
            o.frequency.value = (n.freq ?? 220) * mul; o.detune.value = det;
            const og = ctx.createGain(); og.gain.value = amp * (this.lite ? 1 : 0.6); o.connect(og).connect(g); this.stats.nodes++;
            src(o, t + dur + 0.3);
          }
        }
        if (kind === 'organ') env(0.02, Math.max(0, dur - 0.05), 0.12); else env(0.005, 0, Math.max(0.25, dur));
        return;
      }
      case 'pad': {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = n.freq ?? 110;
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; this.stats.nodes++;
        o.connect(f).connect(g); env(Math.min(0.6, dur / 3), dur * 0.5, dur * 0.3); src(o, t + dur + 0.1); return;
      }
      case 'lead': {
        const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = n.freq ?? 440;
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600; this.stats.nodes++;
        o.connect(f).connect(g); env(0.004, dur * 0.4, Math.max(0.06, dur * 0.6)); src(o, t + dur + 0.05); return;
      }
      case 'riser': {
        const s = ctx.createBufferSource(); s.buffer = this.noise(ctx); s.loop = true;
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.5; this.stats.nodes++;
        f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(4200, t + dur);
        s.connect(f).connect(g);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + dur * 0.95); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
        src(s, t + dur + 0.08); return;
      }
    }
  }

  private noise(ctx: BaseAudioContext): AudioBuffer {
    if (this.noiseBuf) return this.noiseBuf;
    const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 2.5), ctx.sampleRate);
    const d = b.getChannelData(0);
    let seed = 20261208;
    for (let i = 0; i < d.length; i++) { seed = (seed * 1664525 + 1013904223) >>> 0; d[i] = seed / 2147483648 - 1; }
    this.noiseBuf = b;
    return b;
  }
}
