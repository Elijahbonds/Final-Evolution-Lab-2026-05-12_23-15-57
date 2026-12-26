// owner 2026-12-25: each court has its own sound bed under the crowd (court.ownSound). Which layers each place asks for, the knob-off
// identity, and the life of the voices on a counted fake of the audio graph: they start only while the crowd bed sounds, they play into
// the SFX bus (so the SFX level and the voice duck apply), they go quiet when the crowd does, and none outlives dispose.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NullEngine, Scene } from '@babylonjs/core';

// ── a counted fake of the game's audio graph ──
interface FakeParam { value: number; setTargetAtTime(v: number): void; setValueAtTime(v: number): void }
const param = (value = 0): FakeParam => ({ value, setTargetAtTime(v) { this.value = v; }, setValueAtTime(v) { this.value = v; } });
const fake = vi.hoisted(() => ({ live: new Set<object>(), started: 0, stopped: 0, intoSfx: 0, bed: 'sample' as 'sample' | 'synth' | 'none', muted: false, graph: null as unknown }));
function makeGraph() {
  const node = (extra: Record<string, unknown> = {}) => ({ connect(to: { isSfx?: boolean }) { if (to?.isSfx) fake.intoSfx++; return to; }, disconnect() { /* gone */ }, ...extra });
  const source = () => { const s = node({ buffer: null, loop: false, playbackRate: param(1), frequency: param(1), type: 'sine', start() { fake.started++; fake.live.add(s); }, stop() { if (fake.live.delete(s)) fake.stopped++; } }); return s; };
  const ctx = {
    sampleRate: 200, currentTime: 0,
    createBuffer: (_c: number, n: number) => ({ getChannelData: () => new Float32Array(n) }),
    createGain: () => node({ gain: param(1) }),
    createBiquadFilter: () => node({ type: 'bandpass', frequency: param(1), Q: param(1) }),
    createBufferSource: source, createOscillator: source,
  };
  return { ctx, sfx: node({ isSfx: true, gain: param(1) }) };
}
vi.mock('../SoundKit', () => ({ SoundKit: { graph: () => fake.graph, get muted() { return fake.muted; }, sampleState: () => ({ bed: fake.bed }) } }));
const knobs = new Map<string, number>();
vi.mock('@/lib/feel-panel/feel', () => ({ feel: (id: string, def: number) => (knobs.has(id) ? knobs.get(id)! : def) }));

import { COURT_BEDS, COURT_OWN_SOUND, COURT_OWN_SOUND_LEVEL, HUM_GAIN, courtBedMix, createCourtBed, mountCourtBed } from './courtBed';
import { mountBeds } from '@/lib/envWeather/beds';
import { BED_GAIN } from '@/lib/envWeather/plan';
import { COURT_LOCATION_IDS } from '../../nexus/courtLocations';

beforeEach(() => { fake.live.clear(); fake.started = fake.stopped = fake.intoSfx = 0; fake.bed = 'sample'; fake.muted = false; fake.graph = makeGraph(); knobs.clear(); });
const run = (b: { update(dt: number): void }, frames = 8): void => { for (let i = 0; i < frames; i++) b.update(0.05); };   // 0.4 s: before the first scheduled cue

describe('which bed each court selects', () => {
  it('every court has a bed, of the place: waves at Venice, birds and leaves in the two parks, a hum in Orbit, wind and the city on the roof', () => {
    expect(Object.keys(COURT_BEDS).sort()).toEqual([...COURT_LOCATION_IDS].sort());
    const on = (id: string): string[] => Object.entries(courtBedMix(id, true)!).filter(([, v]) => v > 0).map(([k]) => k).sort();
    expect(on('venice')).toEqual(['gulls', 'waves', 'wind']);
    expect(on('blossom')).toEqual(['birds', 'wind']);
    expect(on('canopy')).toEqual(['birds', 'wind']);
    expect(on('orbit')).toEqual(['hum', 'wind']);
    expect(on('rooftop')).toEqual(['hum', 'wind']);
  });
  it('never the envWeather crowd layer (the crowd is SoundKit\'s own bed), every level 0..1, and the level knob multiplies them', () => {
    for (const id of COURT_LOCATION_IDS) {
      const m = courtBedMix(id, true)!;
      expect(m.crowd, id).toBe(0); expect(m.brook, id).toBe(0);
      for (const v of Object.values(m)) { expect(v, id).toBeGreaterThanOrEqual(0); expect(v, id).toBeLessThanOrEqual(1); }
    }
    expect(courtBedMix('rooftop', true, 0.5)).toEqual({ hum: 0.3, wind: 0.4, crowd: 0, brook: 0, waves: 0, birds: 0, gulls: 0 });
  });
  it('knob off, level 0 or an unknown place: nothing (null)', () => {
    for (const id of COURT_LOCATION_IDS) expect(courtBedMix(id, false), id).toBeNull();
    expect(courtBedMix('rooftop', true, 0)).toBeNull(); expect(courtBedMix('nowhere', true)).toBeNull(); expect(courtBedMix(undefined, true)).toBeNull();
  });
});

describe('the court\'s bed on the audio graph', () => {
  it('knob off: nothing is built, nothing starts, nothing is hung on the scene (the crowd alone, as before)', () => {
    knobs.set('court.ownSound', 0);
    expect(createCourtBed('rooftop')).toBeNull();
    const scene = new Scene(new NullEngine()), before = scene.onBeforeRenderObservable.observers.length;
    expect(mountCourtBed(scene)).toBeNull();
    expect(scene.onBeforeRenderObservable.observers.length).toBe(before); expect((scene.metadata ?? {}).felCourtBed).toBeUndefined();
    expect([fake.started, fake.intoSfx]).toEqual([0, 0]);
    scene.dispose();
  });
  it('starts under a sounding crowd bed, at the table\'s levels, into the SFX bus', () => {
    const b = createCourtBed('rooftop', true, 1, mountBeds(() => 0.5))!;
    run(b);
    const s = b.state();
    expect(s.allowed).toBe(true); expect(s.humBuilt).toBe(true);
    expect(s.levels.wind).toBeCloseTo(BED_GAIN.wind * 0.8, 9); expect(s.levels.hum).toBeCloseTo(HUM_GAIN * 0.6, 9);
    expect([s.levels.crowd, s.levels.brook, s.levels.rain]).toEqual([0, 0, 0]);
    expect(fake.started).toBeGreaterThan(0); expect(fake.live.size).toBe(fake.started);
    expect(fake.intoSfx).toBe(2);   // the wind loop and the hum, both into the SFX bus: its level and its duck under a voice are theirs
    b.dispose();
  });
  it('is silent while the crowd bed is (ambience off, or before the first input) and when sound is muted; it comes back with them', () => {
    fake.bed = 'none';
    const b = createCourtBed('orbit', true, 1, mountBeds(() => 0.5))!;
    run(b);
    expect(b.state().allowed).toBe(false); expect(b.state().levels.hum).toBe(0); expect(fake.started).toBe(0);
    fake.bed = 'synth'; run(b);
    expect(b.state().levels.hum).toBeCloseTo(HUM_GAIN * COURT_BEDS.orbit.hum!, 9); expect(fake.started).toBeGreaterThan(0);
    fake.muted = true; run(b);
    expect(b.state().levels.hum).toBe(0);
    b.dispose();
  });
  it('no bed leaks after dispose: every source that started is stopped, and a late update builds nothing', () => {
    for (const id of COURT_LOCATION_IDS) {
      const b = createCourtBed(id, true, 1, mountBeds(() => 0.5))!;
      run(b);
      b.dispose();
      expect(fake.live.size, id).toBe(0); expect(fake.stopped, id).toBe(fake.started);
      const n = fake.started; run(b); b.dispose();
      expect(fake.started, id).toBe(n); expect(b.state().disposed, id).toBe(true);
    }
  });
  it('mounted on a scene: stepped by its frames, and the handle\'s dispose takes the observer, the voices and the probe\'s hook away', () => {
    knobs.set('court.ownSound', 1);
    const engine = new NullEngine(); (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60;
    const scene = new Scene(engine), before = scene.onBeforeRenderObservable.observers.length;
    const h = mountCourtBed(scene)!;   // no page, no pick: Venice
    expect(h.state().location).toBe('venice');
    for (let i = 0; i < 20; i++) scene.onBeforeRenderObservable.notifyObservers(scene);
    expect(h.state().levels.wind).toBeCloseTo(BED_GAIN.wind * COURT_BEDS.venice.wind!, 9); expect(fake.live.size).toBeGreaterThan(0);
    h.dispose();
    expect(scene.onBeforeRenderObservable.hasObservers()).toBe(before > 0); expect((scene.metadata ?? {}).felCourtBed).toBeUndefined(); expect(fake.live.size).toBe(0);
    const n = fake.started; for (let i = 0; i < 20; i++) scene.onBeforeRenderObservable.notifyObservers(scene);
    expect(fake.started).toBe(n); expect(fake.live.size).toBe(0);
    scene.dispose();
  });
  it('ship values beside their constants', () => { expect([0, 1]).toContain(COURT_OWN_SOUND); expect(COURT_OWN_SOUND_LEVEL).toBe(1); });
});
