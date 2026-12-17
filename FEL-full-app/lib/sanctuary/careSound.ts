/**
 * THE CARE SOUNDS (lane/finish-p6, 2026-12-15; phase 6: "a care sound plays on the frame"). Original procedural audio, made here in
 * code from oscillators and noise (the owner's sound rule, 2026-11-12: free CC0 recordings or synthesised; nothing to license),
 * credited in lib/credits/credits.ts ("Sanctuary care sounds"). The art list still asks for recorded ones (docs/ART-PROMPTS.md §2):
 * these are the stand-in that a recording replaces, not a final sound.
 *
 *   pet     a purr and a "mrrp": a low triangle with a fast tremolo, then a small rising chirp
 *   feed    a crunch and a gulp: three short bursts of band-passed noise, then a falling sine
 *   play    the toss and a yip: a swept band of noise (the throw), then a quick rising-falling sine
 *   train   "hup, hup": two short triangle blips a fifth apart, and a bright ping
 *   refuse  "hmph": a low falling sine with a breath of noise
 *   nope    a press it could not take: one soft, short blip
 *
 * A smaller creature sounds higher (`pitch`: the mode passes 1.22 for a hatchling, 1.1, 1.0 for the last stage), so growth is heard
 * too. RESPECTS THE PLAYER'S SETTINGS, as natureSfx does: everything plays into SoundKit's SFX bus (the player's SFX level, the
 * voice ducking, the output preset) and nothing plays while the sound is muted (SoundKit.muted) or the SFX level is 0. It never
 * starts, stops or scales the garden's ambience bed (the wind, or the music/ambience switch): it is an effect, not a bed.
 *
 * Every cue starts at the audio clock's "now" (its first part at 0 s), so it is heard on the frame of the press.
 */

import { SoundKit } from '@/lib/babylon/audio/SoundKit';
import type { CareCue } from './careAnswer';

/** sanctuary.careSoundOn: 1 = a care press plays its cue; 0 = silent, as before. */
export const SANCTUARY_CARE_SOUND_ON = 1;
/** sanctuary.careSoundLevel: the cues' level (× each part's peak). */
export const CARE_SOUND_LEVEL = 1;

/** One part of a cue: an oscillator gliding f0 → f1, or noise through a band-pass gliding f0 → f1; `am` Hz tremolo (0 none). */
export interface CuePart { src: 'osc' | 'noise'; wave?: OscillatorType; f0: number; f1: number; at: number; dur: number; peak: number; am?: number; q?: number }

/** The parts of a cue at `pitch` (pure: the test reads them). */
export function cueParts(cue: CareCue, pitch = 1): CuePart[] {
  const p = Math.max(0.5, Math.min(2, pitch));
  switch (cue) {
    case 'pet': return [
      { src: 'osc', wave: 'triangle', f0: 170 * p, f1: 150 * p, at: 0, dur: 0.34, peak: 0.11, am: 23 },
      { src: 'osc', wave: 'sine', f0: 620 * p, f1: 1050 * p, at: 0.26, dur: 0.12, peak: 0.07 },
    ];
    case 'feed': return [
      { src: 'noise', f0: 2600, f1: 2200, at: 0, dur: 0.045, peak: 0.12, q: 1.4 },
      { src: 'noise', f0: 2300, f1: 2000, at: 0.075, dur: 0.045, peak: 0.1, q: 1.4 },
      { src: 'noise', f0: 2500, f1: 2100, at: 0.15, dur: 0.045, peak: 0.09, q: 1.4 },
      { src: 'osc', wave: 'sine', f0: 420 * p, f1: 190 * p, at: 0.24, dur: 0.11, peak: 0.08 },
    ];
    case 'play': return [
      { src: 'noise', f0: 600, f1: 2200, at: 0, dur: 0.2, peak: 0.07, q: 2 },
      { src: 'osc', wave: 'sine', f0: 880 * p, f1: 1500 * p, at: 0.05, dur: 0.08, peak: 0.08 },
      { src: 'osc', wave: 'sine', f0: 1500 * p, f1: 1150 * p, at: 0.13, dur: 0.08, peak: 0.06 },
    ];
    case 'train': return [
      { src: 'osc', wave: 'triangle', f0: 520 * p, f1: 540 * p, at: 0, dur: 0.07, peak: 0.1 },
      { src: 'osc', wave: 'triangle', f0: 780 * p, f1: 800 * p, at: 0.12, dur: 0.07, peak: 0.1 },
      { src: 'osc', wave: 'sine', f0: 1560 * p, f1: 1560 * p, at: 0.24, dur: 0.18, peak: 0.05 },
    ];
    case 'refuse': return [
      { src: 'osc', wave: 'sine', f0: 300 * p, f1: 210 * p, at: 0, dur: 0.2, peak: 0.1 },
      { src: 'noise', f0: 900, f1: 700, at: 0, dur: 0.16, peak: 0.03, q: 0.8 },
    ];
    case 'nope': default: return [
      { src: 'osc', wave: 'sine', f0: 660 * p, f1: 600 * p, at: 0, dur: 0.06, peak: 0.05 },
    ];
  }
}

/** The pitch for a creature's stage: a hatchling sounds highest. */
export function cuePitch(stage: number): number { return [1.22, 1.1, 1][Math.max(0, Math.min(2, Math.round(stage)))]; }

/** What the rig reads: each cue asked for, when (performance.now(), so on the virtual clock under the probes), and whether it played. */
export interface CueLog { cue: CareCue; at: number; played: boolean; why?: string }
const log: CueLog[] = [];
export function careCueLog(): readonly CueLog[] { return log; }

let noiseBuf: { ctx: BaseAudioContext; buf: AudioBuffer } | null = null;
function noise(ctx: AudioContext): AudioBuffer {
  if (noiseBuf && noiseBuf.ctx === ctx) return noiseBuf.buf;
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.5), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  noiseBuf = { ctx, buf };
  return buf;
}

/** Play a care cue now. A no-op while muted, with the SFX level at 0, with the switch off, or before an audio context can exist. */
export function playCareCue(cue: CareCue, o: { pitch?: number; level?: number; on?: boolean } = {}): boolean {
  const note = (played: boolean, why?: string): boolean => { if (log.length > 200) log.shift(); log.push({ cue, at: performance.now(), played, why }); return played; };
  if (o.on === false) return note(false, 'off');
  if (SoundKit.muted) return note(false, 'muted');
  if (SoundKit.getVolumes().sfx <= 0) return note(false, 'sfx 0');
  const g0 = SoundKit.graph();
  if (!g0) return note(false, 'no audio context');
  const { ctx, sfx } = g0;
  const level = Math.max(0, o.level ?? CARE_SOUND_LEVEL);
  if (level <= 0) return note(false, 'level 0');
  const t0 = ctx.currentTime;
  for (const part of cueParts(cue, o.pitch ?? 1)) {
    const s = t0 + part.at, e = s + part.dur;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, s);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, part.peak * level), s + Math.min(0.012, part.dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, e);
    let src: AudioScheduledSourceNode;
    if (part.src === 'osc') {
      const osc = ctx.createOscillator();
      osc.type = part.wave ?? 'sine';
      osc.frequency.setValueAtTime(part.f0, s);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, part.f1), e);
      src = osc;
      if (part.am) {
        const lfo = ctx.createOscillator(), depth = ctx.createGain();
        lfo.frequency.value = part.am; depth.gain.value = 0.5;
        const trem = ctx.createGain(); trem.gain.value = 0.5;
        lfo.connect(depth).connect(trem.gain);
        osc.connect(trem).connect(g);
        lfo.start(s); lfo.stop(e + 0.02);
      } else osc.connect(g);
    } else {
      const n = ctx.createBufferSource();
      n.buffer = noise(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = part.q ?? 1;
      bp.frequency.setValueAtTime(part.f0, s);
      bp.frequency.exponentialRampToValueAtTime(Math.max(20, part.f1), e);
      n.connect(bp).connect(g);
      src = n;
    }
    g.connect(sfx);
    src.start(s);
    src.stop(e + 0.02);
  }
  return note(true);
}
