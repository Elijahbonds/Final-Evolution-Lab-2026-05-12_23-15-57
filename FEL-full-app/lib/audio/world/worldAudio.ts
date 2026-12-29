// quality pass 28 (audit Phase 16, world audio) — THE WORLD LAYER: the models of this folder, made into sound.
//
//   district ambience   districtAmbience.ts → seven looping beds, each filtered noise with slow LFOs (the idiom of SoundKit's
//                       startAmbient and lib/envWeather/beds.ts; `air` and `crowd` ARE beds.ts's wind and crowd loops)
//   weather sound       weatherSound.ts → the rain (beds.ts's rain loop through one more low-pass: the ground, the roof), a gust
//                       (a second wind loop that swells and falls), a far thunder (brown noise, low-passed, a slow swell)
//   the radio           cityRadio.ts → one number handed to the soundtrack (lib/soundtrack setSoundtrackWorldGain); no node here
//
// OFF = NOTHING. mountWorldAudio returns null with the three switches at 0: no node, no listener, no timer, nothing read from
// SoundKit or the soundtrack. Each part builds only its own voices.
//
// WHERE IT PLAYS. Into SoundKit's crowd duck, the node the hub's own ocean bed plays into: the ambience tier of the mix order
// (lib/audio/mixOrder: music and crowd, rank 3). So it rests at the crowd's trim with `audio.mixOrderOn`, steps down the furthest
// under every voice line, goes through the master's glue and limiter, and reaches a recording like everything else.
// THE PLAYER'S SETTINGS. It sounds only while SoundKit.musicOn (the sound switch and the music/ambience switch both on: the hub
// bed's own rule); off, it fades out. It never starts, stops or scales the hub's bed.
// AFTER A GESTURE ONLY. It never builds or resumes the audio context: it waits for SoundKit.audioRunning (the harness's first-input
// unlock), then builds its voices.
// HIDDEN TAB. On `visibilitychange` to hidden every voice fades out and is stopped a moment later; back on screen they are
// rebuilt and fade in. The radio's level is left as it is (the soundtrack has its own hidden rule).
// THE VOICE BUDGET. Ambience beds: 5, a phone 3. Weather: rain, a gust (not on a phone) and one thunder roll at a time. A new bed
// is not built while the beds are at their cap; it waits for a fading one to end.
//
// Nothing here has been heard. Every level is an `assumption:` (docs/FEEL-PANEL.md "quality pass 28").
import { SoundKit } from '@/lib/babylon/audio/SoundKit';
import { buildLoop, noise } from '@/lib/envWeather/beds';
import type { Sky } from '@/lib/envWeather/plan';
import { setSoundtrackWorldGain } from '@/lib/soundtrack/client';
import { WORLD_GAIN_MAX } from '@/lib/soundtrack/player';
import { SPOTS as VENICE_SPOTS } from '@/lib/adventure/venice/layout';
import { dayPartOf, type DayPart } from '@/lib/adventure/city/cityLifePeople';
import {
  AMBIENCE_BEDS, AMBIENCE_SUM_CAP, AmbienceSlew, ambienceTarget, bedGains, bedVoices, budgetBeds, districtWeights, mixOf, recipeOf,
  type AmbienceBed, type BedMix,
} from './districtAmbience';
import { THUNDER, THUNDER_SEC, WeatherSoundModel, thunderPoints, weatherGainMax } from './weatherSound';
import { RadioLevel, planRadios, radioTarget, type RadioPlan } from './cityRadio';
import { takeWeatherSound } from './weatherHandover';
import {
  WORLD_VOLUME_MAX, cityRadioVolume, districtAmbienceVolume, readWorldSwitches, weatherSoundVolume, type WorldSwitches,
} from './worldSwitches';

/**
 * THE HEADROOM FIGURE: with every bed, the rain, a gust and a thunder roll at their most and the two volume knobs at their top
 * (2), the gains this layer asks for sum to no more than this, before the crowd duck (1) and the master (0.55). The sources are
 * filtered noise (well under full scale), and an LFO inside a loop can lift it by up to 1.35 × for a moment (beds.ts's wind).
 * 0.14 ambience + 0.235 weather = 0.375.
 */
export const WORLD_HEADROOM = 0.4;
/** The layer's most at a pair of knob values (worldHeadroom(2, 2) ≤ WORLD_HEADROOM; the test holds it). */
export const worldGainMax = (ambienceVolume: number, weatherVolume: number): number => AMBIENCE_SUM_CAP * Math.max(0, ambienceVolume) + weatherGainMax(weatherVolume);
/** The radio's most over the soundtrack's own in-game level: the knob's top, which is the soundtrack seam's own ceiling. */
export const RADIO_GAIN_MAX = WORLD_VOLUME_MAX;

/** The weather's voices by tier: the rain and one roll everywhere, the gust off a phone. */
export const weatherVoices = (tier: string): { rain: 1; gust: 0 | 1; thunder: 1 } => ({ rain: 1, gust: tier === 'mobile' ? 0 : 1, thunder: 1 });
/** Every voice the layer may hold at once on a tier. */
export const voiceBudget = (tier: string): number => { const w = weatherVoices(tier); return bedVoices(tier) + w.rain + w.gust + w.thunder; };

/** The model is stepped this often (s); the gains glide between steps. */
export const STEP_SEC = 0.1;
/** A gain glides to its new value with this time constant (s): longer than a step, so steps never show. */
export const GLIDE_TC = 0.15;
/** Steps a voice sits at 0 before its nodes are stopped (0.5 s: over three glide time constants). */
export const SILENT_STEPS = 5;
/** Hidden: the fade's time constant (s), and how long after it the voices are stopped (ms). */
export const HIDE_TC = 0.05;
export const HIDE_STOP_MS = 300;
/** The day part is read again this often (s). */
export const PART_EVERY_SEC = 20;

export interface WorldVoice { out: GainNode; stop(): void }

/** One ambience bed on `ctx` into `dest`, its out gain at 0. `air` and `crowd` are lib/envWeather's own loops. */
export function buildBed(ctx: BaseAudioContext, kind: AmbienceBed, dest: AudioNode): WorldVoice {
  if (kind === 'air') return buildLoop(ctx, 'wind', dest);
  if (kind === 'crowd') return buildLoop(ctx, 'crowd', dest);
  const nb = noise(ctx);
  const out = ctx.createGain(); out.gain.value = 0; out.connect(dest);
  const srcs: AudioScheduledSourceNode[] = [];
  const src = (buf: AudioBuffer, rate: number) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; srcs.push(s); return s; };
  const lfo = (hz: number, depth: number, target: AudioParam, type: OscillatorType = 'sine') => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz; const g = ctx.createGain(); g.gain.value = depth; o.connect(g).connect(target); srcs.push(o);
  };
  const filter = (type: BiquadFilterType, f: number, q: number) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  // (each loop's own gain and its LFO depths sum to 1 or less: the out gain is the bed's level)
  if (kind === 'market') {
    // a murmur close by: two voice bands, a syllable flutter quicker than the far crowd's, slow swells
    const g = ctx.createGain(); g.gain.value = 0.6;
    const a = filter('bandpass', 520, 1.1), b = filter('bandpass', 1700, 1.6);
    const s = src(nb.pink, 1.11);
    s.connect(a).connect(g); s.connect(b).connect(g);
    lfo(5.7, 0.16, g.gain, 'triangle'); lfo(0.21, 0.22, g.gain);
    g.connect(out);
  } else if (kind === 'water') {
    // harbour water: low wash that opens and closes slowly
    const f = filter('lowpass', 420, 0.7), g = ctx.createGain(); g.gain.value = 0.5;
    lfo(0.19, 0.3, g.gain); lfo(0.31, 0.18, g.gain); lfo(0.11, 120, f.frequency);
    src(nb.brown, 1).connect(f).connect(g).connect(out);
  } else if (kind === 'insects') {
    // night insects: a narrow high band with a fast chirr, in phrases
    const f = filter('bandpass', 4600, 9), g = ctx.createGain(); g.gain.value = 0.5;
    lfo(17, 0.3, g.gain, 'triangle'); lfo(0.6, 0.2, g.gain);
    src(nb.white, 1.07).connect(f).connect(g).connect(out);
  } else if (kind === 'hum') {
    // a city with no traffic: a low room tone of buildings and far machines, nearly still
    const f = filter('lowpass', 160, 0.7), g = ctx.createGain(); g.gain.value = 0.85;
    lfo(0.05, 0.12, g.gain);
    src(nb.brown, 0.5).connect(f).connect(g).connect(out);
  } else {
    // trees: leaves, a wide high band that moves with the air
    const f = filter('bandpass', 3200, 0.6), g = ctx.createGain(); g.gain.value = 0.55;
    lfo(0.09, 0.28, g.gain); lfo(0.23, 0.15, g.gain); lfo(0.07, 700, f.frequency);
    src(nb.white, 0.93).connect(f).connect(g).connect(out);
  }
  for (const s of srcs) s.start();
  return { out, stop: () => { for (const s of srcs) { try { s.stop(); } catch { /* stopped */ } } try { out.disconnect(); } catch { /* gone */ } } };
}

/** What the layer needs from the rest of the app (the default is the real one; a test hands in a fake). */
export interface WorldAudioEnv {
  /** The running graph, or null before a gesture has unlocked it. Must never build or resume a context. */
  graph(): { ctx: AudioContext; dest: AudioNode } | null;
  /** The player's settings let the ambience sound. */
  allowed(): boolean;
  /** Hand the soundtrack its world gain (null: back to × 1). */
  radioGain(k: number | null): void;
  hidden(): boolean;
  /** Call `fn` when the page is hidden or shown; returns the unsubscribe. */
  onVisibility(fn: () => void): () => void;
  rand(): number;
  part(): DayPart;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
}

export const BROWSER_ENV: WorldAudioEnv = {
  graph() {
    if (!SoundKit.audioRunning) return null;   // never the one to build the context: the harness's first input does that
    const g = SoundKit.graph();
    return g ? { ctx: g.ctx, dest: g.crowdDuck } : null;
  },
  allowed: () => SoundKit.musicOn,
  radioGain: (k) => setSoundtrackWorldGain(k),
  hidden: () => (typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false),
  onVisibility(fn) {
    if (typeof document === 'undefined') return () => {};
    document.addEventListener('visibilitychange', fn);
    return () => document.removeEventListener('visibilitychange', fn);
  },
  rand: Math.random,
  part: () => dayPartOf(typeof window !== 'undefined' ? window.location.search : '', new Date()),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
};

export interface WorldAudioOpts {
  tier: string;
  /** The city's walk-up spots (the radios stand at some of them). */
  spots?: ReadonlyArray<{ id: string; at: readonly [number, number] }>;
  /** Where the player is. */
  at: () => { x: number; z: number };
  /** The room the player is in (its door id), or null. */
  room?: () => string | null;
  /** The sky the weather drew (read only), or null. */
  sky?: () => Sky | null;
  /** A greeting line or an event prompt is on screen. */
  talking?: () => boolean;
  env?: WorldAudioEnv;
  switches?: WorldSwitches;
}

export interface WorldAudioStats {
  on: WorldSwitches;
  suspended: boolean;
  /** Voices alive now, and the tier's cap. */
  voices: number;
  budget: number;
  beds: BedMix;
  bedGainSum: number;
  rain: number;
  gust: number;
  thunderLive: boolean;
  radio: number | null;
  part: DayPart;
}

export interface WorldAudio {
  frame(dt: number): void;
  stats(): WorldAudioStats;
  dispose(): void;
}

/** Mount the world layer for the city, or null with the three switches at 0 (nothing built, nothing read). */
export function mountWorldAudio(o: WorldAudioOpts): WorldAudio | null {
  const on = o.switches ?? readWorldSwitches();
  if (!on.ambience && !on.weather && !on.radio) return null;
  const env = o.env ?? BROWSER_ENV;
  const maxBeds = bedVoices(o.tier), wv = weatherVoices(o.tier);

  // ── state ──
  const slew = new AmbienceSlew();
  const weather = new WeatherSoundModel();
  const radio = new RadioLevel();
  const plan: RadioPlan | null = on.radio ? planRadios([...VENICE_SPOTS, ...(o.spots ?? [])]) : null;
  const beds = new Map<AmbienceBed, WorldVoice>();
  let rain: { voice: WorldVoice; lp: BiquadFilterNode } | null = null;
  let gust: WorldVoice | null = null;
  let thunder: { src: AudioBufferSourceNode; nodes: AudioNode[]; until: number } | null = null;
  let ctxOf: BaseAudioContext | null = null;
  let acc = STEP_SEC, partSec = PART_EVERY_SEC, part: DayPart = 'midday';
  let outdoor: { x: number; z: number } | null = null;
  let suspended = env.hidden(), disposed = false, stopTimer: unknown = null;
  let lastRadio: number | null = null;
  let lastGains: BedMix = mixOf({}), lastRain = 0, lastGust = 0;
  const releaseWeather = on.weather ? takeWeatherSound() : null;   // lib/envWeather's own rain and thunder stand down while this is mounted

  const stopAll = (): void => {
    for (const v of beds.values()) v.stop();
    beds.clear(); silentFor.clear();
    if (rain) { rain.voice.stop(); try { rain.lp.disconnect(); } catch { /* gone */ } rain = null; }
    if (gust) { gust.stop(); gust = null; }
    if (thunder) { try { thunder.src.stop(); } catch { /* stopped */ } for (const n of thunder.nodes) { try { n.disconnect(); } catch { /* gone */ } } thunder = null; }
  };
  /** A voice asked to 0 is stopped only after its gain has had SILENT_STEPS steps to glide there (several time constants). */
  const silentFor = new Map<string, number>();
  const faded = (key: string, silent: boolean): boolean => {
    const n = silent ? (silentFor.get(key) ?? 0) + 1 : 0;
    silentFor.set(key, n);
    return n >= SILENT_STEPS;
  };
  const clearStop = (): void => { if (stopTimer !== null) { env.clearTimeout(stopTimer); stopTimer = null; } };

  const onVis = (): void => {
    if (disposed) return;
    const hidden = env.hidden();
    if (hidden === suspended) return;
    suspended = hidden;
    clearStop();
    if (hidden) {
      // fade every voice out, then stop it; the models start from silence when the page is back
      const g = env.graph();
      const now = g ? g.ctx.currentTime : 0;
      for (const v of [...beds.values(), ...(rain ? [rain.voice] : []), ...(gust ? [gust] : [])]) v.out.gain.setTargetAtTime(0, now, HIDE_TC);
      slew.reset(); weather.reset();
      lastGains = mixOf({}); lastRain = 0; lastGust = 0;
      stopTimer = env.setTimeout(() => { stopTimer = null; stopAll(); }, HIDE_STOP_MS);
    }
  };
  const offVis = env.onVisibility(onVis);

  const step = (dt: number): void => {
    partSec += dt;
    if (partSec >= PART_EVERY_SEC) { partSec = 0; try { part = env.part(); } catch { /* keep the last */ } }
    const p = o.at();
    const room = o.room?.() ?? null;
    // in a room the player stands at the room's bay, not on the map: the district heard is the one the door is in
    if (room === null || !outdoor) outdoor = { x: p.x, z: p.z };
    const g = env.graph();
    const allowed = !suspended && !!g && env.allowed();
    const sky = o.sky?.() ?? null;
    if (g && ctxOf && ctxOf !== g.ctx) stopAll();   // a new context (never in play; a test): the old voices are not this one's
    if (g) ctxOf = g.ctx;
    const now = g ? g.ctx.currentTime : 0;

    if (on.ambience) {
      const want = allowed ? ambienceTarget({ x: outdoor.x, z: outdoor.z, part, indoor: room !== null, sky }) : mixOf({});
      const asked = budgetBeds(want, maxBeds, slew.sounding());
      const level = slew.step(asked, dt);
      const gains = bedGains(level, districtAmbienceVolume());
      lastGains = gains;
      for (const b of AMBIENCE_BEDS) {
        let v = beds.get(b);
        if (!v && g && allowed && gains[b] > 1e-5 && beds.size < maxBeds) { v = buildBed(g.ctx, b, g.dest); beds.set(b, v); }
        if (!v) continue;
        v.out.gain.setTargetAtTime(gains[b], now, GLIDE_TC);
        if (faded(b, level[b] <= 0 && asked[b] <= 0)) { v.stop(); beds.delete(b); }   // faded all the way out: its nodes go
      }
    }

    if (on.weather) {
      const ground = districtWeights(outdoor.x, outdoor.z).map(({ id, w }) => ({ ground: recipeOf(id).ground, w }));
      const w = weather.step(dt, { sky, indoor: room !== null, ground, volume: weatherSoundVolume(), allowed }, env.rand);
      lastRain = w.rain; lastGust = wv.gust ? w.gust : 0;
      if (g) {
        if (!rain && allowed && w.rain > 1e-5) {
          const lp = g.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5; lp.frequency.value = w.rainLowpassHz; lp.connect(g.dest);
          rain = { voice: buildLoop(g.ctx, 'rain', lp), lp };
        }
        if (rain) {
          rain.voice.out.gain.setTargetAtTime(w.rain, now, GLIDE_TC);
          rain.lp.frequency.setTargetAtTime(w.rainLowpassHz, now, GLIDE_TC);
          if (faded('rain', w.rain <= 0)) { rain.voice.stop(); try { rain.lp.disconnect(); } catch { /* gone */ } rain = null; }
        }
        if (wv.gust) {
          if (!gust && allowed && w.gust > 1e-5) gust = buildLoop(g.ctx, 'wind', g.dest);
          if (gust) {
            gust.out.gain.setTargetAtTime(w.gust, now, GLIDE_TC);
            if (faded('gust', w.gust <= 0)) { gust.stop(); gust = null; }
          }
        }
        if (thunder && now >= thunder.until) { for (const n of thunder.nodes) { try { n.disconnect(); } catch { /* gone */ } } thunder = null; }
        if (w.thunder !== null && w.thunder > 1e-5 && allowed && !thunder) {
          const src = g.ctx.createBufferSource(); src.buffer = noise(g.ctx).brown; src.playbackRate.value = 0.55 + 0.15 * env.rand();
          const lp = g.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.7; lp.frequency.value = THUNDER.lowpassHz;
          const tg = g.ctx.createGain();
          tg.gain.setValueAtTime(0, now);
          for (const pt of thunderPoints(w.thunder).slice(1)) tg.gain.linearRampToValueAtTime(pt.gain, now + pt.t);
          src.connect(lp).connect(tg).connect(g.dest);
          src.start(now); src.stop(now + THUNDER_SEC + 0.1);
          thunder = { src, nodes: [src, lp, tg], until: now + THUNDER_SEC + 0.1 };
        }
      }
    }

    if (on.radio && plan) {
      const k = Math.min(RADIO_GAIN_MAX, WORLD_GAIN_MAX, radio.step(dt, radioTarget(plan, p.x, p.z, room), !!o.talking?.(), cityRadioVolume()));
      if (lastRadio === null || Math.abs(k - lastRadio) > 0.004 || (k === 0) !== (lastRadio === 0)) { lastRadio = k; env.radioGain(k); }
    }
  };

  const voices = (): number => beds.size + (rain ? 1 : 0) + (gust ? 1 : 0) + (thunder ? 1 : 0);
  return {
    frame(dt) {
      if (disposed) return;
      acc += Math.max(0, Number.isFinite(dt) ? dt : 0);
      if (acc < STEP_SEC) return;
      const d = acc; acc = 0;
      step(d);
    },
    stats: () => ({
      on: { ...on }, suspended, voices: voices(), budget: voiceBudget(o.tier), beds: slew.now(),
      bedGainSum: AMBIENCE_BEDS.reduce((s, b) => s + lastGains[b], 0), rain: lastRain, gust: lastGust, thunderLive: !!thunder,
      radio: lastRadio, part,
    }),
    dispose() {
      if (disposed) return;
      disposed = true;
      clearStop();
      offVis();
      stopAll();
      releaseWeather?.();
      if (on.radio) env.radioGain(null);   // the soundtrack's level is its own again
    },
  };
}
