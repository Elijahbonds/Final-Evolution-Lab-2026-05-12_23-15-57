/**
 * ENV · WEATHER — the places' sound beds (lane/env-weather, 2026-12-15; env.ambientBeds, and the rain and thunder of env.weather*).
 * Original procedural audio, made here from noise (the owner's sound rule, 2026-11-12: free CC0 recordings or synthesised; nothing to
 * license; credited in lib/credits/credits.ts as our own work):
 *
 *   wind    brown noise through a band-pass (≈ 520 Hz) that drifts, with slow gusts
 *   crowd   a distant murmur: pink-ish noise through two voice bands (≈ 380 Hz and 1.1 kHz), a syllable flutter and slow swells
 *   brook   a trickle: white noise through a narrow band (≈ 2.2 kHz) bubbling at random
 *   rain    white noise high-passed (≈ 1 kHz) and low-passed (≈ 7 kHz): the hiss of rain on the ground
 *   cues    the breakers, songbirds and gulls are natureSfx's own cues (wave, chirp, gull); thunder is a far low rumble with a slow swell
 *
 * RESPECTS THE PLAYER'S SETTINGS: everything plays into SoundKit's SFX bus (the player's SFX level, the voice ducking, the output
 * preset) and only while the world's own bed is actually sounding (SoundKit.sampleState().bed !== 'none': the music/ambience switch
 * on, a bed chosen) and the sound is not muted (SoundKit.muted). Off, it fades out within a second. It never starts, stops or scales
 * the world's own bed: env-restore's `world.drainSound` scales that one, and the places' living layers here (birds, gulls, the crowd)
 * follow the same life level through its soundGain() (passed in as `life`), and the place's own layers (wind, waves, the brook) take
 * the same gain env-restore gives the bed (bedGain(drawn, world.drainSound), passed in as `place`), so a drained world is quieter in
 * both. Rain and thunder are the weather's, never scaled by the life.
 */
import { SoundKit } from '../babylon/audio/SoundKit';
import { playNature } from '../babylon/audio/natureSfx';
import { BED_CUES, BED_GAIN, cueWait, type BedLayer, type Sky } from './plan';
import { weatherSoundTaken } from '../audio/world/weatherHandover';   // quality pass 28 (audio.weatherSoundOn, 0): the city's world layer makes the rain and thunder itself

export type Loop = 'wind' | 'crowd' | 'brook' | 'rain';
interface Voice { out: GainNode; stop(): void }

const NOISE_SEC = 4;
let bufs: { ctx: BaseAudioContext; white: AudioBuffer; brown: AudioBuffer; pink: AudioBuffer } | null = null;
/** Three looping noise buffers per context (built once). */
export function noise(ctx: BaseAudioContext): { white: AudioBuffer; brown: AudioBuffer; pink: AudioBuffer } {
  if (bufs && bufs.ctx === ctx) return bufs;
  const n = Math.ceil(ctx.sampleRate * NOISE_SEC);
  const white = ctx.createBuffer(1, n, ctx.sampleRate), brown = ctx.createBuffer(1, n, ctx.sampleRate), pink = ctx.createBuffer(1, n, ctx.sampleRate);
  const w = white.getChannelData(0), b = brown.getChannelData(0), p = pink.getChannelData(0);
  let last = 0, b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < n; i++) {
    const x = Math.random() * 2 - 1;
    w[i] = x;
    last = (last + 0.02 * x) / 1.02; b[i] = last * 3.2;
    b0 = 0.99765 * b0 + x * 0.099046; b1 = 0.963 * b1 + x * 0.2965164; b2 = 0.57 * b2 + x * 1.0526913;   // Paul Kellet's economy pink
    p[i] = (b0 + b1 + b2 + x * 0.1848) * 0.2;
  }
  // fade the loop's seam (a click every four seconds otherwise)
  for (const d of [w, b, p]) { const f = Math.floor(ctx.sampleRate * 0.02); for (let i = 0; i < f; i++) { const k = i / f; d[i] *= k; d[n - 1 - i] *= k; } }
  bufs = { ctx, white, brown, pink };
  return bufs;
}

/** Build one continuous layer on `ctx` into `dest` (exported for the rig's offline level check). Its out gain starts at 0.
 *  'hum' is not one of the places' layers (mountBeds never builds it): the hoops courts' own beds ask for it (audio/court/courtBed.ts,
 *  owner 2026-12-25): a low room tone, brown noise under a low-pass (≈ 170 Hz) with a little of it through a band at 420 Hz so a phone's
 *  small speaker carries a trace of it, breathing very slowly. */
export function buildLoop(ctx: BaseAudioContext, kind: Loop | 'hum', dest: AudioNode): Voice {
  const nb = noise(ctx);
  const out = ctx.createGain(); out.gain.value = 0; out.connect(dest);
  const srcs: AudioScheduledSourceNode[] = [];
  const src = (buf: AudioBuffer, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; srcs.push(s); return s; };
  const lfo = (hz: number, depth: number, target: AudioParam, type: OscillatorType = 'sine') => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz; const g = ctx.createGain(); g.gain.value = depth; o.connect(g).connect(target); srcs.push(o);
  };
  const bp = (f: number, q: number) => { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; return b; };
  if (kind === 'wind') {
    const f = bp(520, 0.9), g = ctx.createGain(); g.gain.value = 0.8;
    lfo(0.07, 180, f.frequency); lfo(0.13, 0.35, g.gain); lfo(0.031, 0.2, g.gain);
    src(nb.brown, 0.9).connect(f).connect(g).connect(out);
  } else if (kind === 'crowd') {
    const g = ctx.createGain(); g.gain.value = 0.75;
    const a = bp(380, 1.4), b = bp(1100, 1.8);
    const s = src(nb.pink, 1.03);
    s.connect(a).connect(g); s.connect(b).connect(g);
    lfo(4.3, 0.12, g.gain, 'triangle'); lfo(0.09, 0.2, g.gain);
    g.connect(out);
  } else if (kind === 'brook') {
    const f = bp(2200, 3), g = ctx.createGain(); g.gain.value = 0.6;
    lfo(7.1, 0.25, g.gain, 'triangle'); lfo(3.3, 0.2, g.gain); lfo(0.4, 500, f.frequency);
    src(nb.white, 0.97).connect(f).connect(g).connect(out);
  } else if (kind === 'hum') {
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 170; lp.Q.value = 0.7;
    const g = ctx.createGain(); g.gain.value = 0.9; lfo(0.05, 0.1, g.gain);
    const s = src(nb.brown, 0.8), thin = ctx.createGain(); thin.gain.value = 0.18;
    s.connect(lp).connect(g); s.connect(bp(420, 1.2)).connect(thin).connect(g);
    g.connect(out);
  } else {
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1000; hp.Q.value = 0.5;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000; lp.Q.value = 0.5;
    const g = ctx.createGain(); g.gain.value = 0.9; lfo(0.17, 0.08, g.gain);
    src(nb.white, 1).connect(hp).connect(lp).connect(g).connect(out);
  }
  for (const s of srcs) s.start();
  return { out, stop: () => { for (const s of srcs) { try { s.stop(); } catch { /* stopped */ } } try { out.disconnect(); } catch { /* gone */ } } };
}

/** A far thunder roll on `ctx` into `dest`: brown noise low-passed (≈ 160 Hz), a slow swell in and a long tail. */
export function playThunder(ctx: BaseAudioContext, dest: AudioNode, volume: number, pan = 0): number {
  const c = BED_CUES.thunder;
  const t = ctx.currentTime;
  const s = ctx.createBufferSource(); s.buffer = noise(ctx).brown; s.playbackRate.value = 0.55 + Math.random() * 0.15;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160 + Math.random() * 60; lp.Q.value = 0.7;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.32 * volume), t + c.attackSec);
  g.gain.setTargetAtTime(0.12 * volume, t + c.attackSec, 0.6);
  g.gain.setTargetAtTime(0.0001, t + c.attackSec + 1.4, 1.0);
  let tail: AudioNode = g;
  if (pan && typeof (ctx as AudioContext).createStereoPanner === 'function') { const p = (ctx as AudioContext).createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); tail = g.connect(p); }
  s.connect(lp).connect(g); tail.connect(dest);
  s.start(t); s.stop(t + c.sec + 0.5);
  return t + c.sec;
}

export interface BedsInput {
  /** The places' layers' levels here (plan.bedMixAt × the sky's scale), 0..1 each; null = the places' beds are off. */
  mix: Record<BedLayer, number> | null;
  /** The sky (rain and thunder follow it, with or without the places' beds). */
  sky: Sky;
  /** × for the living layers (birds, gulls, the crowd): env-restore's soundGain() where a world's life is mounted, else 1. */
  life: number;
  /**
   * × for the place's own layers (wind, waves, the brook): the gain env-restore gives the world's bed at its drawn level
   * (lib/worldLife/level.ts bedGain(drawn, world.drainSound)), so a drained world's places hush with its bed; 1 where no life is
   * mounted. Rain and thunder are weather, not life: never scaled by it. Absent = 1.
   */
  place?: number;
  /** Rain and thunder may sound (a world with weather). */
  weatherSound: boolean;
  /** × the volume of the scheduled cues (a wave, a bird, a gull), not how often they come. Absent = 1, as before. The hoops courts' beds
   *  set it (audio/court/courtBed.ts, owner 2026-12-25): under a crowd a bird at its world volume peaks 18 dB over the crowd bed. */
  cueTrim?: number;
}

export interface Beds { update(dt: number, i: BedsInput): void; levels(): Record<string, number>; dispose(): void }

/** Pure: the loops' gains for an input, with the player's settings allowing sound (`allowed`) or not (every loop 0). */
export function bedLoopLevels(i: BedsInput, allowed: boolean): Record<Loop, number> {
  const life = Math.max(0, Math.min(1, i.life));
  const place = Math.max(0, Math.min(1, i.place ?? 1));
  const m = i.mix;
  return {
    wind: allowed && m ? BED_GAIN.wind * m.wind * place : 0,
    crowd: allowed && m ? BED_GAIN.crowd * m.crowd * life : 0,
    brook: allowed && m ? BED_GAIN.brook * m.brook * place : 0,
    rain: allowed && i.weatherSound ? (i.sky.rain > 0.02 ? (BED_GAIN.rain + (BED_GAIN.stormRain - BED_GAIN.rain) * i.sky.storm) * Math.min(1, 0.3 + 0.7 * i.sky.rain) : 0) : 0,
  };
}

/** The beds: built lazily once the game's audio context exists, faded by gain, torn down on dispose. */
export function mountBeds(rand: () => number = Math.random): Beds {
  const loops = new Map<Loop, Voice>();
  const level: Record<string, number> = { wind: 0, crowd: 0, brook: 0, rain: 0 };
  const wait: Record<'waves' | 'birds' | 'gulls' | 'thunder', number> = { waves: 1.5, birds: 1, gulls: 3, thunder: 6 };
  let disposed = false;
  return {
    update(dt, i) {
      if (disposed) return;
      const g0 = SoundKit.graph();
      // the player's settings: muted, or the world's own bed silent (the ambience off), and every layer fades out
      const allowed = !!g0 && !SoundKit.muted && SoundKit.sampleState().bed !== 'none';
      const life = Math.max(0, Math.min(1, i.life));
      const place = Math.max(0, Math.min(1, i.place ?? 1));
      const m = i.mix, trim = Math.max(0, i.cueTrim ?? 1);
      const taken = weatherSoundTaken();   // quality pass 28: false unless audio.weatherSoundOn and the city is mounted
      const want = bedLoopLevels(taken ? { ...i, weatherSound: false } : i, allowed);
      if (!g0) return;
      const { ctx, sfx } = g0;
      for (const k of ['wind', 'crowd', 'brook', 'rain'] as Loop[]) {
        level[k] = want[k];
        let v = loops.get(k);
        if (!v && want[k] > 1e-4) { v = buildLoop(ctx, k, sfx); loops.set(k, v); }
        if (v) v.out.gain.setTargetAtTime(want[k], ctx.currentTime, 0.35);
      }
      if (!allowed) return;
      // the scheduled cues
      const cue = (name: 'waves' | 'birds' | 'gulls', lvl: number, play: () => void) => {
        wait[name] -= dt;
        if (wait[name] > 0) return;
        const w = cueWait(BED_CUES[name], lvl, rand());
        wait[name] = Number.isFinite(w) ? w : 2;   // a silent layer re-checks every 2 s
        if (Number.isFinite(w)) play();
      };
      if (m) {
        cue('waves', m.waves, () => playNature('wave', { volume: BED_CUES.waves.volume * Math.min(1, m.waves) * place * trim, pitch: 0.85 + 0.3 * rand(), pan: rand() * 0.8 - 0.4 }));
        cue('birds', m.birds * life, () => playNature('chirp', { volume: BED_CUES.birds.volume * Math.min(1, m.birds) * trim, pitch: 0.8 + 0.5 * rand(), pan: rand() * 1.6 - 0.8 }));
        cue('gulls', m.gulls * life, () => playNature('gull', { volume: BED_CUES.gulls.volume * Math.min(1, m.gulls) * trim, pitch: 0.9 + 0.25 * rand(), pan: rand() * 1.6 - 0.8 }));
      }
      if (i.weatherSound && !taken && i.sky.storm > 0.05) {
        wait.thunder -= dt;
        if (wait.thunder <= 0) { wait.thunder = cueWait(BED_CUES.thunder, i.sky.storm, rand()); playThunder(ctx, sfx, BED_CUES.thunder.volume * Math.min(1, i.sky.storm), rand() * 1.2 - 0.6); }
      }
    },
    levels: () => ({ ...level }),
    dispose() {
      disposed = true;
      for (const v of loops.values()) v.stop();
      loops.clear();
    },
  };
}

/**
 * PROBE ONLY (the rig's listening check, dev / agent runs): each layer rendered offline for 8 s at its level-1 gain, beside a copy of
 * the worlds' own beds (SoundKit.startAmbient's ocean and wind: brown noise band-passed, the same gains and breathing), as RMS dBFS
 * before the master. The layers and the beds reach the master through gain-1 buses at the default volumes, so these compare directly.
 */
export async function measureBeds(): Promise<Record<string, number>> {
  const Ctor = (globalThis as { OfflineAudioContext?: typeof OfflineAudioContext }).OfflineAudioContext;
  if (!Ctor) return {};
  const SR = 22050, SEC = 8;
  const rms = (b: AudioBuffer) => { const d = b.getChannelData(0); let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i]; return +(10 * Math.log10(s / d.length + 1e-20)).toFixed(1); };
  const peak = (b: AudioBuffer) => { const d = b.getChannelData(0); let p = 0; for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i])); return +(20 * Math.log10(p + 1e-20)).toFixed(1); };
  const out: Record<string, number> = {};
  const bed = async (kind: 'ocean' | 'wind') => {
    const ctx = new Ctor(1, SR * SEC, SR);
    const src = ctx.createBufferSource(); src.buffer = noise(ctx).brown; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = kind === 'ocean' ? 500 : 1400; bp.Q.value = 0.4;
    const g = ctx.createGain(); g.gain.value = kind === 'ocean' ? 0.07 : 0.04;
    const lfo = ctx.createOscillator(); lfo.frequency.value = kind === 'ocean' ? 0.45 : 0.3; const lg = ctx.createGain(); lg.gain.value = g.gain.value * 0.4;
    lfo.connect(lg).connect(g.gain); lfo.start(); src.connect(bp).connect(g).connect(ctx.destination); src.start();
    out[`bed.${kind}`] = rms(await ctx.startRendering());
  };
  await bed('ocean'); await bed('wind');
  for (const [k, gain] of [['wind', BED_GAIN.wind], ['crowd', BED_GAIN.crowd], ['brook', BED_GAIN.brook], ['rain', BED_GAIN.rain], ['stormRain', BED_GAIN.stormRain]] as const) {
    const ctx = new Ctor(1, SR * SEC, SR);
    const v = buildLoop(ctx, k === 'stormRain' ? 'rain' : k, ctx.destination);
    v.out.gain.value = gain;
    out[`layer.${k}`] = rms(await ctx.startRendering());
  }
  const tctx = new Ctor(1, SR * SEC, SR);
  playThunder(tctx, tctx.destination, BED_CUES.thunder.volume);
  const tb = await tctx.startRendering();
  out['thunder.peak'] = peak(tb); out['thunder.rms'] = rms(tb);
  return out;
}
