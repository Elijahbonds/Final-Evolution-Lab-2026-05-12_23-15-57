// quality pass 28 (audit Phase 16, world audio): the layer, on the clock-only Web Audio stand-in (lib/babylon/music/fakeWebAudio:
// nodes that connect to nothing and remember what they were told). Nothing here is heard: the tests prove what is built, when,
// how many, at what gains, and that it all goes away.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeAudioContext, type FakeNode } from '@/lib/babylon/music/fakeWebAudio';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { stripComments } from '@/lib/testing/sourceScan';
import { SKIES, type Sky } from '@/lib/envWeather/plan';
import { mountBeds } from '@/lib/envWeather/beds';
import type { DayPart } from '@/lib/adventure/city/cityLifePeople';
import { AMBIENCE_BEDS, AMBIENCE_SUM_CAP, BED_VOICES, bedVoices } from './districtAmbience';
import { RAIN_GAIN_MAX, RAIN_TONE, THUNDER, THUNDER_SEC, weatherGainMax } from './weatherSound';
import { weatherSoundTaken } from './weatherHandover';
import { CITY_RADIO_ON, DISTRICT_AMBIENCE_ON, WEATHER_SOUND_ON, WORLD_VOLUME_MAX, readWorldSwitches } from './worldSwitches';
import {
  HIDE_STOP_MS, RADIO_GAIN_MAX, STEP_SEC, WORLD_HEADROOM, buildBed, mountWorldAudio, voiceBudget, weatherVoices, worldGainMax,
  type WorldAudioEnv, type WorldAudioOpts,
} from './worldAudio';

afterEach(() => { resetFeelForTests(); vi.useRealTimers(); });
const knob = (id: string, v: number) => { setFeelUser(true); setFeelSession(null); setFeelOverride(id, v); };
const allOff = () => { for (const id of ['audio.districtAmbienceOn', 'audio.weatherSoundOn', 'audio.cityRadioOn']) knob(id, 0); };
const rng = (seed: number) => { let x = seed; return () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; }; };

/** A fake context that counts every node it makes. */
function countingCtx() {
  const ctx = new FakeAudioContext();
  const made: FakeNode[] = [];
  for (const m of ['createGain', 'createBiquadFilter', 'createOscillator', 'createBufferSource', 'createStereoPanner'] as const) {
    const orig = (ctx as unknown as Record<string, (...a: unknown[]) => FakeNode>)[m].bind(ctx);
    (ctx as unknown as Record<string, unknown>)[m] = (...a: unknown[]) => { const n = orig(...a); made.push(n); return n; };
  }
  /** Sources started and not stopped. */
  const live = () => ctx.starts.filter((s) => s.src?.stoppedAt === null).length;
  /** Looping buffer sources started and not stopped: one per continuous voice. */
  const loops = () => ctx.starts.filter((s) => s.kind === 'buffer' && s.src?.loop && s.src.stoppedAt === null).length;
  return { ctx, made, live, loops };
}

interface Rig {
  env: WorldAudioEnv;
  state: { running: boolean; allowed: boolean; hidden: boolean; part: DayPart; graphAsks: number };
  radio: Array<number | null>;
  vis: Set<() => void>;
  timers: Map<number, () => void>;
  dest: FakeNode;
  c: ReturnType<typeof countingCtx>;
  setHidden(h: boolean): void;
  runTimers(): void;
}
function rig(): Rig {
  const c = countingCtx();
  const dest = c.ctx.destination;
  const state = { running: true, allowed: true, hidden: false, part: 'evening' as DayPart, graphAsks: 0 };
  const radio: Array<number | null> = [], vis = new Set<() => void>(), timers = new Map<number, () => void>();
  let id = 0;
  const env: WorldAudioEnv = {
    graph: () => { state.graphAsks++; return state.running ? { ctx: c.ctx as unknown as AudioContext, dest: dest as unknown as AudioNode } : null; },
    allowed: () => state.allowed,
    radioGain: (k) => { radio.push(k); },
    hidden: () => state.hidden,
    onVisibility: (fn) => { vis.add(fn); return () => { vis.delete(fn); }; },
    rand: rng(1234),
    part: () => state.part,
    setTimeout: (fn) => { timers.set(++id, fn); return id; },
    clearTimeout: (t) => { timers.delete(t as number); },
  };
  return {
    env, state, radio, vis, timers, dest, c,
    setHidden(h) { state.hidden = h; for (const fn of [...vis]) fn(); },
    runTimers() { for (const [k, fn] of [...timers]) { timers.delete(k); fn(); } },
  };
}
const ALL = { ambience: true, weather: true, radio: true };
/** Run `sec` seconds of frames at 60 Hz, moving the audio clock with them. */
function run(a: { frame(dt: number): void }, r: Rig, sec: number, each?: () => void): void {
  const DT = 1 / 60;
  for (let t = 0; t < sec; t += DT) { r.c.ctx.currentTime += DT; a.frame(DT); each?.(); }
}
/** (the Commons at a piece centre: its fast-travel stop stands on a crossing, half in Soundcheck Row) */
const COMMONS = { x: 320, z: 32 }, MARKET = { x: 608, z: 192 }, HARBOR = { x: 416, z: 512 };
const lastGain = (n: FakeNode): number => (n as unknown as { gain: { value: number } }).gain.value;

describe('off is nothing', () => {
  it('the three switches ship 1 (owner 2026-12-30), and with them at 0 the layer does not exist: no node, no listener, no timer, nothing asked', () => {
    expect([DISTRICT_AMBIENCE_ON, WEATHER_SOUND_ON, CITY_RADIO_ON]).toEqual([1, 1, 1]);
    allOff();
    expect(readWorldSwitches()).toEqual({ ambience: false, weather: false, radio: false });
    const r = rig();
    let asked = 0;
    const a = mountWorldAudio({ tier: 'desktop', at: () => { asked++; return COMMONS; }, room: () => { asked++; return null; }, sky: () => { asked++; return SKIES.storm; }, talking: () => { asked++; return true; }, env: r.env });
    expect(a).toBeNull();
    expect(r.c.made).toHaveLength(0); expect(r.vis.size).toBe(0); expect(r.timers.size).toBe(0);
    expect(r.state.graphAsks).toBe(0); expect(r.radio).toEqual([]); expect(asked).toBe(0);
    expect(weatherSoundTaken()).toBe(false);
  });

  it('each switch builds only its own part', () => {
    // the radio alone: a number for the soundtrack, never an audio node
    let r = rig();
    let a = mountWorldAudio({ tier: 'desktop', at: () => COMMONS, sky: () => SKIES.storm, spots: [{ id: 'com.courts', at: [COMMONS.x, COMMONS.z] }], env: r.env, switches: { ambience: false, weather: false, radio: true } })!;
    run(a, r, 30);
    expect(r.c.made).toHaveLength(0); expect(r.radio.length).toBeGreaterThan(0); expect(weatherSoundTaken()).toBe(false);
    a.dispose();
    // the ambience alone: beds, no rain in a storm, the soundtrack never touched
    r = rig();
    a = mountWorldAudio({ tier: 'desktop', at: () => COMMONS, sky: () => SKIES.storm, env: r.env, switches: { ambience: true, weather: false, radio: false } })!;
    run(a, r, 30);
    expect(r.c.loops()).toBeGreaterThan(0); expect(a.stats().rain).toBe(0); expect(a.stats().thunderLive).toBe(false); expect(r.radio).toEqual([]);
    expect(weatherSoundTaken()).toBe(false);
    a.dispose();
    // the weather alone under a clear sky: nothing at all is built
    r = rig();
    a = mountWorldAudio({ tier: 'desktop', at: () => COMMONS, sky: () => null, env: r.env, switches: { ambience: false, weather: true, radio: false } })!;
    run(a, r, 30);
    expect(r.c.made).toHaveLength(0);
    a.dispose();
  });

  it('the feel knobs are the switches', () => {
    allOff(); knob('audio.districtAmbienceOn', 1);
    expect(readWorldSwitches()).toEqual({ ambience: true, weather: false, radio: false });
    knob('audio.weatherSoundOn', 1); knob('audio.cityRadioOn', 1);
    expect(readWorldSwitches()).toEqual(ALL);
    const r = rig();
    const a = mountWorldAudio({ tier: 'desktop', at: () => COMMONS, env: r.env });
    expect(a).not.toBeNull();
    a!.dispose();
  });
});

describe('after a gesture only', () => {
  it('builds nothing until the audio context is running, then fades in from silence', () => {
    const r = rig();
    r.state.running = false;
    const a = mountWorldAudio({ tier: 'desktop', at: () => COMMONS, sky: () => SKIES.storm, env: r.env, switches: ALL })!;
    run(a, r, 10);
    expect(r.c.made).toHaveLength(0); expect(a.stats().voices).toBe(0);
    r.state.running = true;   // the harness's first input unlocked SoundKit
    run(a, r, STEP_SEC * 2);
    expect(a.stats().voices).toBeGreaterThan(0);
    expect(a.stats().bedGainSum).toBeLessThan(AMBIENCE_SUM_CAP * 0.2);   // a fraction of a second in: still near silence
    run(a, r, 6);
    expect(a.stats().bedGainSum).toBeGreaterThan(AMBIENCE_SUM_CAP * 0.3);
    a.dispose();
  });

  it('the real environment never builds or resumes the context itself', () => {
    const src = stripComments(readFileSync('lib/audio/world/worldAudio.ts', 'utf8'));
    expect(src).toMatch(/if \(!SoundKit\.audioRunning\) return null;/);
    for (const banned of ['.unlock(', '.resume(', 'new AudioContext', 'webkitAudioContext', '.suspend(', '.close(']) expect(src.includes(banned), banned).toBe(false);
  });
});

describe('district ambience', () => {
  it('every voice plays into the destination it was given, with its gain written as a glide (never a set)', () => {
    const r = rig();
    const a = mountWorldAudio({ tier: 'desktop', at: () => MARKET, env: r.env, switches: { ambience: true, weather: false, radio: false } })!;
    run(a, r, 8);
    const outs = r.c.made.filter((n) => n.kind === 'gain' && n.outputs.includes(r.dest));
    expect(outs.length).toBe(a.stats().voices);
    for (const o of outs) {
      const h = (o as unknown as { gain: { history: Array<{ method: string }> } }).gain.history;
      expect(h.length).toBeGreaterThan(0);
      expect(h.every((c) => c.method === 'setTargetAtTime')).toBe(true);
    }
    a.dispose();
  });

  it('the market sounds like the market and the Commons like the Commons; walking between them never passes the cap or the budget', () => {
    const r = rig();
    let at = { ...MARKET };
    const a = mountWorldAudio({ tier: 'desktop', at: () => at, env: r.env, switches: { ambience: true, weather: false, radio: false } })!;
    run(a, r, 10);
    const market = a.stats().beds;
    expect(market.market).toBeGreaterThan(market.trees);
    at = { ...COMMONS };   // a fast travel
    let prev = a.stats().beds;
    run(a, r, 12, () => {
      const s = a.stats();
      expect(s.bedGainSum).toBeLessThanOrEqual(AMBIENCE_SUM_CAP + 1e-9);
      expect(s.voices).toBeLessThanOrEqual(bedVoices('desktop'));
      expect(r.c.loops()).toBeLessThanOrEqual(bedVoices('desktop'));
      for (const b of AMBIENCE_BEDS) expect(Math.abs(s.beds[b] - prev[b])).toBeLessThanOrEqual(0.5 * 0.25 + 1e-9);   // never more than one model step's rise
      prev = s.beds;
    });
    const commons = a.stats().beds;
    expect(commons.trees).toBeGreaterThan(commons.market * 5);
    a.dispose();
  });

  it('a phone holds three beds at most, a desktop five, through a tour of every district', () => {
    for (const tier of ['mobile', 'desktop']) {
      const r = rig();
      let at = { ...MARKET };
      const a = mountWorldAudio({ tier, at: () => at, env: r.env, switches: { ambience: true, weather: false, radio: false } })!;
      const stops = [MARKET, COMMONS, HARBOR, { x: 288, z: -320 }, { x: 800, z: -128 }, { x: 12, z: -20 }, { x: 352, z: 256 }, { x: 608, z: 52 }];
      let most = 0;
      for (const s of stops) { at = { ...s }; run(a, r, 7, () => { most = Math.max(most, r.c.loops()); expect(r.c.loops()).toBeLessThanOrEqual(bedVoices(tier)); }); }
      expect(most).toBe(bedVoices(tier));
      a.dispose();
    }
    expect(BED_VOICES.mobile).toBe(3); expect(BED_VOICES.other).toBe(5);
  });

  it('in a room it is quieter, and the district heard is the one outside the door (not the room\'s bay)', () => {
    const r = rig();
    let at = { ...MARKET }, room: string | null = null;
    const a = mountWorldAudio({ tier: 'desktop', at: () => at, room: () => room, env: r.env, switches: { ambience: true, weather: false, radio: false } })!;
    run(a, r, 10);
    const out = a.stats();
    room = 'sr.records'; at = { x: 5000, z: 5000 };   // the room's bay is far off the map
    run(a, r, 10);
    const inside = a.stats();
    expect(inside.bedGainSum).toBeLessThan(out.bedGainSum * 0.5);
    expect(inside.beds.market).toBeGreaterThan(0);   // still the market, behind a wall
    a.dispose();
  });

  it('follows the part of the day', () => {
    const r = rig();
    const a = mountWorldAudio({ tier: 'desktop', at: () => COMMONS, env: r.env, switches: { ambience: true, weather: false, radio: false } })!;
    r.state.part = 'midday';
    run(a, r, 30);
    expect(a.stats().beds.insects).toBe(0);
    r.state.part = 'night';
    run(a, r, 40);
    expect(a.stats().part).toBe('night'); expect(a.stats().beds.insects).toBeGreaterThan(0.3);
    a.dispose();
  });

  it('muted (the player\'s switch off) it fades out and its nodes are stopped', () => {
    const r = rig();
    const a = mountWorldAudio({ tier: 'desktop', at: () => HARBOR, env: r.env, switches: { ambience: true, weather: false, radio: false } })!;
    run(a, r, 8);
    expect(r.c.loops()).toBeGreaterThan(0);
    r.state.allowed = false;
    run(a, r, 8);
    expect(a.stats().bedGainSum).toBe(0); expect(a.stats().voices).toBe(0); expect(r.c.live()).toBe(0);
    r.state.allowed = true;
    run(a, r, 4);
    expect(a.stats().voices).toBeGreaterThan(0);
    a.dispose();
  });

  it('each of the seven beds can be built, stops every source it started, and starts silent', () => {
    for (const b of AMBIENCE_BEDS) {
      const c = countingCtx();
      const v = buildBed(c.ctx as unknown as BaseAudioContext, b, c.ctx.destination as unknown as AudioNode);
      expect(lastGain(v.out as unknown as FakeNode), b).toBe(0);
      expect(c.loops(), b).toBe(1);   // one noise source a bed
      expect(c.live(), b).toBeLessThanOrEqual(4);   // and at most three slow LFOs
      v.stop();
      expect(c.live(), b).toBe(0);
    }
  });
});

describe('weather sound', () => {
  const W = { ambience: false, weather: true, radio: false };
  it('rain under a rainy sky, through one more low-pass that closes in a room; nothing under a clear one', () => {
    const r = rig();
    let sky: Sky | null = SKIES.rain, room: string | null = null;
    const a = mountWorldAudio({ tier: 'desktop', at: () => MARKET, room: () => room, sky: () => sky, env: r.env, switches: W })!;
    run(a, r, 10);
    const outdoors = a.stats().rain;
    expect(outdoors).toBeGreaterThan(0); expect(outdoors).toBeLessThanOrEqual(RAIN_GAIN_MAX);
    const lps = r.c.made.filter((n) => (n as unknown as { type?: string }).type === 'lowpass' && n.outputs.includes(r.dest)) as unknown as Array<{ frequency: { value: number } }>;
    expect(lps).toHaveLength(1);
    expect(lps[0].frequency.value).toBeCloseTo(RAIN_TONE.hard.lowpassHz, 3);   // the market is stone
    room = 'sr.records';
    run(a, r, 5);
    expect(lps[0].frequency.value).toBeCloseTo(RAIN_TONE.indoor.lowpassHz, 3);
    expect(a.stats().rain).toBeCloseTo(outdoors * RAIN_TONE.indoor.k, 6);
    room = null; sky = null;
    run(a, r, 12);
    expect(a.stats().rain).toBe(0); expect(a.stats().voices).toBe(0); expect(r.c.live()).toBe(0);
    a.dispose();
  });

  it('softer on grass than on stone', () => {
    const levels: number[] = [];
    for (const at of [MARKET, COMMONS]) {
      const r = rig();
      const a = mountWorldAudio({ tier: 'desktop', at: () => at, sky: () => SKIES.rain, env: r.env, switches: W })!;
      run(a, r, 10);
      levels.push(a.stats().rain);
      a.dispose();
    }
    expect(levels[1]).toBeCloseTo(levels[0] * RAIN_TONE.soft.k, 6);
  });

  it('a thunder roll is a slow ramp from nothing to a bounded top and back to nothing, one at a time', () => {
    const r = rig();
    const a = mountWorldAudio({ tier: 'desktop', at: () => MARKET, sky: () => ({ cover: 1, rain: 1, storm: 1 }), env: r.env, switches: W })!;
    let most = 0;
    run(a, r, 180, () => { most = Math.max(most, a.stats().voices); });
    expect(most).toBeLessThanOrEqual(3);   // the rain, a gust, one roll
    const rolls = r.c.made.filter((n) => n.kind === 'gain').map((n) => (n as unknown as { gain: { history: Array<{ method: string; value?: number; time?: number }> } }).gain.history)
      .filter((h) => h.some((c) => c.method === 'linearRampToValueAtTime'));
    expect(rolls.length).toBeGreaterThan(2);
    for (const h of rolls) {
      expect(h[0]).toMatchObject({ method: 'setValueAtTime', value: 0 });
      const ramps = h.slice(1);
      expect(ramps.every((c) => c.method === 'linearRampToValueAtTime')).toBe(true);
      const t0 = h[0].time!, top = Math.max(...ramps.map((c) => c.value!));
      expect(top).toBeLessThanOrEqual(THUNDER.peakGain + 1e-12); expect(top).toBeGreaterThan(0);
      expect(ramps[ramps.length - 1].value).toBe(0); expect(ramps[ramps.length - 1].time! - t0).toBeCloseTo(THUNDER_SEC, 9);
      // 0.3 s in it is still under 15 % of its top
      for (const c of ramps) if (c.time! - t0 <= 0.3) expect(c.value!).toBeLessThan(top * 0.15);
      // and the top is not reached before the attack is over
      const firstTop = ramps.find((c) => c.value! >= top - 1e-12)!;
      expect(firstTop.time! - t0).toBeGreaterThanOrEqual(THUNDER.attackSec - 1e-9);
    }
    // rolls never overlap
    const starts = rolls.map((h) => h[0].time!).sort((p, q) => p - q);
    for (let i = 1; i < starts.length; i++) expect(starts[i] - starts[i - 1]).toBeGreaterThanOrEqual(THUNDER_SEC);
    a.dispose();
  });

  it('a phone has no gust voice', () => {
    expect(weatherVoices('mobile')).toEqual({ rain: 1, gust: 0, thunder: 1 }); expect(weatherVoices('desktop')).toEqual({ rain: 1, gust: 1, thunder: 1 });
    const r = rig();
    const a = mountWorldAudio({ tier: 'mobile', at: () => MARKET, sky: () => ({ cover: 1, rain: 1, storm: 1 }), env: r.env, switches: W })!;
    let most = 0;
    run(a, r, 120, () => { most = Math.max(most, a.stats().voices); expect(a.stats().gust).toBe(0); });
    expect(most).toBeLessThanOrEqual(2);
    a.dispose();
  });

  it('while it is mounted the older weather beds make no rain and no thunder; before and after they do, exactly as before', () => {
    const storm = { mix: null, sky: { cover: 1, rain: 1, storm: 1 }, life: 1, weatherSound: true };
    const r = rig();
    expect(weatherSoundTaken()).toBe(false);
    const a = mountWorldAudio({ tier: 'desktop', at: () => MARKET, env: r.env, switches: W })!;
    expect(weatherSoundTaken()).toBe(true);
    const b = mountWorldAudio({ tier: 'desktop', at: () => MARKET, env: r.env, switches: W })!;   // a second mount (a remount racing a teardown)
    a.dispose(); a.dispose();
    expect(weatherSoundTaken()).toBe(true);
    b.dispose();
    expect(weatherSoundTaken()).toBe(false);
    // lib/envWeather/beds.ts reads the same flag (its own update needs SoundKit's graph: here only that the source asks)
    const beds = stripComments(readFileSync('lib/envWeather/beds.ts', 'utf8'));
    expect(beds).toMatch(/const taken = weatherSoundTaken\(\);/);
    expect(beds).toMatch(/bedLoopLevels\(taken \? \{ \.\.\.i, weatherSound: false \} : i, allowed\)/);
    expect(beds).toMatch(/i\.weatherSound && !taken && i\.sky\.storm > 0\.05/);
    // and in node (no audio graph) the older beds still run without a throw
    const old = mountBeds();
    expect(() => old.update(0.1, storm)).not.toThrow();
    old.dispose();
  });
});

describe('the radio', () => {
  const R = { ambience: false, weather: false, radio: true };
  it('hands the soundtrack one number: nothing far from a set, the full level at it, a dip under a line, and it gives the level back', () => {
    const r = rig();
    let at = { x: 900, z: -400 }, talking = false;
    const a = mountWorldAudio({ tier: 'desktop', at: () => at, talking: () => talking, spots: [{ id: 'com.courts', at: [COMMONS.x, COMMONS.z] }], env: r.env, switches: R })!;
    run(a, r, 3);
    expect(a.stats().radio).toBe(0);
    at = { ...COMMONS };
    let prev = 0;
    run(a, r, 4, () => { const k = a.stats().radio!; expect(k).toBeGreaterThanOrEqual(prev - 1e-9); expect(k - prev).toBeLessThanOrEqual(0.8 * 0.25 + 1e-9); prev = k; });
    expect(a.stats().radio).toBeCloseTo(1, 2);
    talking = true;
    run(a, r, 2);
    expect(a.stats().radio).toBeCloseTo(0.35, 2);
    talking = false;
    run(a, r, 4);
    expect(a.stats().radio).toBeCloseTo(1, 2);
    for (const k of r.radio) { expect(k).not.toBeNull(); expect(k!).toBeGreaterThanOrEqual(0); expect(k!).toBeLessThanOrEqual(RADIO_GAIN_MAX); }
    expect(r.c.made).toHaveLength(0);   // no audio node: the song is the soundtrack's own
    a.dispose();
    expect(r.radio[r.radio.length - 1]).toBeNull();   // × 1 again: the soundtrack as before
  });

  it('does not flood the soundtrack: standing still it stops writing', () => {
    const r = rig();
    const a = mountWorldAudio({ tier: 'desktop', at: () => COMMONS, spots: [{ id: 'com.courts', at: [COMMONS.x, COMMONS.z] }], env: r.env, switches: R })!;
    run(a, r, 10);
    const n = r.radio.length;
    run(a, r, 30);
    expect(r.radio.length).toBe(n);
    a.dispose();
  });

  it('the knob at its top is the ceiling', () => {
    knob('audio.cityRadioVolume', WORLD_VOLUME_MAX);
    const r = rig();
    const a = mountWorldAudio({ tier: 'desktop', at: () => COMMONS, spots: [{ id: 'com.courts', at: [COMMONS.x, COMMONS.z] }], env: r.env, switches: R })!;
    run(a, r, 10);
    expect(a.stats().radio).toBeCloseTo(RADIO_GAIN_MAX, 2);
    expect(Math.max(...(r.radio as number[]))).toBeLessThanOrEqual(RADIO_GAIN_MAX);
    a.dispose();
  });
});

describe('headroom', () => {
  it('the figure: with every bed, a storm\'s rain, a gust and a roll at their most and both knobs at their top, the gains sum to 0.375, under 0.4', () => {
    expect(WORLD_HEADROOM).toBe(0.4);
    expect(worldGainMax(WORLD_VOLUME_MAX, WORLD_VOLUME_MAX)).toBeLessThanOrEqual(WORLD_HEADROOM);
    expect(worldGainMax(WORLD_VOLUME_MAX, WORLD_VOLUME_MAX)).toBeCloseTo(AMBIENCE_SUM_CAP * 2 + weatherGainMax(2), 12);
    expect(worldGainMax(1, 1)).toBeLessThan(0.2);
    expect(RADIO_GAIN_MAX).toBe(2);
  });

  it('a running layer in the loudest place, in a full storm, knobs at their top, never asks for more', () => {
    knob('audio.districtAmbienceVolume', WORLD_VOLUME_MAX); knob('audio.weatherSoundVolume', WORLD_VOLUME_MAX); knob('audio.cityRadioVolume', WORLD_VOLUME_MAX);
    const r = rig();
    let at = { ...MARKET };
    const a = mountWorldAudio({ tier: 'desktop', at: () => at, sky: () => ({ cover: 1, rain: 1, storm: 1 }), spots: [{ id: 'com.courts', at: [MARKET.x, MARKET.z] }], env: r.env, switches: ALL })!;
    let top = 0, i = 0;
    const stops = [MARKET, { x: 608, z: 52 }, HARBOR, COMMONS];
    run(a, r, 240, () => {
      if (++i % 1800 === 0) at = { ...stops[(i / 1800) % stops.length] };
      const s = a.stats();
      const sum = s.bedGainSum + s.rain + s.gust + (s.thunderLive ? THUNDER.peakGain * WORLD_VOLUME_MAX : 0);
      top = Math.max(top, sum);
      expect(sum).toBeLessThanOrEqual(WORLD_HEADROOM);
      expect(s.voices).toBeLessThanOrEqual(voiceBudget('desktop'));
    });
    expect(top).toBeGreaterThan(0.15);   // and it did get loud: the bound was tested, not idle
    // every gain any node of the layer was ever told is inside the figure too
    for (const n of r.c.made.filter((q) => q.kind === 'gain' && q.outputs.includes(r.dest))) {
      for (const c of (n as unknown as { gain: { history: Array<{ value?: number }> } }).gain.history) if (c.value !== undefined) { expect(c.value).toBeGreaterThanOrEqual(0); expect(c.value).toBeLessThanOrEqual(WORLD_HEADROOM); }
    }
    a.dispose();
  });

  it('the voice budget: eight on a desktop, five on a phone', () => {
    expect(voiceBudget('desktop')).toBe(8); expect(voiceBudget('mobile')).toBe(5);
  });
});

describe('hidden tab', () => {
  it('hidden: every voice fades and is stopped a moment later; shown again they are rebuilt from silence', () => {
    const r = rig();
    const a = mountWorldAudio({ tier: 'desktop', at: () => MARKET, sky: () => SKIES.storm, env: r.env, switches: ALL })!;
    run(a, r, 12);
    expect(a.stats().voices).toBeGreaterThan(2); expect(r.c.live()).toBeGreaterThan(0);
    const outs = r.c.made.filter((n) => n.kind === 'gain' && n.outputs.includes(r.dest));
    r.setHidden(true);
    expect(a.stats().suspended).toBe(true);
    for (const o of outs) if ((o as unknown as { gain: { history: Array<{ method: string }> } }).gain.history.every((c) => c.method === 'setTargetAtTime')) expect(lastGain(o)).toBe(0);
    expect(r.timers.size).toBe(1);
    r.runTimers();   // HIDE_STOP_MS later
    expect(a.stats().voices).toBe(0); expect(r.c.live()).toBe(0);
    // frames while hidden (a browser may still tick) build nothing
    const made = r.c.made.length;
    run(a, r, 5);
    expect(r.c.made.length).toBe(made); expect(a.stats().bedGainSum).toBe(0); expect(a.stats().rain).toBe(0);
    r.setHidden(false);
    run(a, r, STEP_SEC * 2);
    expect(a.stats().suspended).toBe(false); expect(a.stats().voices).toBeGreaterThan(0);
    expect(a.stats().bedGainSum).toBeLessThan(AMBIENCE_SUM_CAP * 0.2);   // from silence, not from where it was
    a.dispose();
    expect(HIDE_STOP_MS).toBeGreaterThanOrEqual(200);
  });

  it('shown again before the stop: the stop is cancelled', () => {
    const r = rig();
    const a = mountWorldAudio({ tier: 'desktop', at: () => MARKET, env: r.env, switches: ALL })!;
    run(a, r, 8);
    r.setHidden(true); r.setHidden(false);
    expect(r.timers.size).toBe(0);
    run(a, r, 3);
    expect(a.stats().voices).toBeGreaterThan(0);
    a.dispose();
  });

  it('mounted while hidden: silent until shown', () => {
    const r = rig();
    r.state.hidden = true;
    const a = mountWorldAudio({ tier: 'desktop', at: () => MARKET, sky: () => SKIES.storm, env: r.env, switches: ALL })!;
    run(a, r, 10);
    expect(r.c.made).toHaveLength(0);
    r.setHidden(false);
    run(a, r, 2);
    expect(a.stats().voices).toBeGreaterThan(0);
    a.dispose();
  });
});

describe('disposal', () => {
  const mk = (o: Partial<WorldAudioOpts>, r: Rig) => mountWorldAudio({ tier: 'desktop', at: () => MARKET, sky: () => ({ cover: 1, rain: 1, storm: 1 }), spots: [{ id: 'com.courts', at: [MARKET.x, MARKET.z] }], env: r.env, switches: ALL, ...o })!;

  it('leaves no source running, no node connected to the mix, no listener and no timer', () => {
    const r = rig();
    const a = mk({}, r);
    run(a, r, 60);
    expect(r.c.live()).toBeGreaterThan(0); expect(r.vis.size).toBe(1);
    a.dispose();
    expect(r.c.live()).toBe(0);
    expect(r.c.made.filter((n) => n.outputs.includes(r.dest))).toHaveLength(0);
    expect(r.vis.size).toBe(0); expect(r.timers.size).toBe(0);
    expect(weatherSoundTaken()).toBe(false);
    expect(a.stats().voices).toBe(0);
    // and it is dead: frames after it build nothing, a second dispose does nothing
    const made = r.c.made.length, radio = r.radio.length;
    run(a, r, 5); a.dispose();
    expect(r.c.made.length).toBe(made); expect(r.radio.length).toBe(radio);
  });

  it('disposed while hidden with the stop still pending: the timer is cleared and the voices are stopped now', () => {
    const r = rig();
    const a = mk({}, r);
    run(a, r, 20);
    r.setHidden(true);
    expect(r.timers.size).toBe(1);
    a.dispose();
    expect(r.timers.size).toBe(0); expect(r.c.live()).toBe(0); expect(r.vis.size).toBe(0);
  });

  it('disposed in the middle of a thunder roll: the roll is stopped and unhooked', () => {
    const r = rig();
    const a = mk({}, r);
    let done = false;
    run(a, r, 120, () => { if (!done && a.stats().thunderLive) { done = true; a.dispose(); } });
    expect(done).toBe(true);
    expect(r.c.live()).toBe(0);
    expect(r.c.made.filter((n) => n.outputs.includes(r.dest))).toHaveLength(0);
  });

  it('with the real timers: a hide then a dispose leaves nothing on the clock', () => {
    vi.useFakeTimers();
    const r = rig();
    const env: WorldAudioEnv = { ...r.env, setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (id) => clearTimeout(id as ReturnType<typeof setTimeout>) };
    const a = mk({ env }, r);
    run(a, r, 10);
    r.setHidden(true);
    expect(vi.getTimerCount()).toBe(1);
    a.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('CityMode', () => {
  it('mounts it once, ticks it, and disposes it; and passes read-only thunks', () => {
    const src = stripComments(readFileSync('lib/babylon/modes/CityMode.ts', 'utf8'));
    expect(src.match(/mountWorldAudio\(/g)).toHaveLength(1);
    expect(src).toMatch(/worldAudio\?\.frame\(dt\);/);
    expect(src).toMatch(/worldAudio\?\.dispose\(\);/);
    expect(src).toMatch(/sky: \(\) => two\?\.sky\(\) \?\? null/);
  });
});
