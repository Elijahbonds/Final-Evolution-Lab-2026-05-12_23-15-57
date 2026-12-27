import { afterEach, describe, expect, it } from 'vitest';
import { installFakeWebAudio, type FakeAudioContext, type FakeWebAudio } from '@/lib/babylon/music/fakeWebAudio';
import { PlantWeightSynth, PLANT_COOLDOWN_SEC, resolveCourtSurface } from './plantWeightSfx';
import { CUT_COOLDOWN_SEC, CUT_SQUEAK_IDLE, playCutSqueak, tickCutSqueak } from './cutSqueakSfx';
import { nextVariation } from './synthUtil';

describe('Phase 6 Audio #31 Plant Weight & #32 Cut Squeaks', () => {
  let fake: FakeWebAudio | null = null;

  afterEach(() => {
    fake?.uninstall();
    fake = null;
  });

  it('#31 resolves wood vs asphalt court surfaces cleanly', () => {
    expect(resolveCourtSurface('indoor_arena')).toBe('wood');
    expect(resolveCourtSurface('dojo_court')).toBe('wood');
    expect(resolveCourtSurface('hardwood_gym')).toBe('wood');
    expect(resolveCourtSurface('venice_street')).toBe('asphalt');
    expect(resolveCourtSurface('crossroads_park')).toBe('asphalt');
    expect(resolveCourtSurface(null)).toBe('asphalt');
  });

  it('#31 never repeats the same variation back-to-back across 20 consecutive plants', () => {
    fake = installFakeWebAudio();
    const ctx = new AudioContext();
    const dest = ctx.createGain();
    const synth = new PlantWeightSynth();

    let prev = -1;
    let t = 0;
    for (let i = 0; i < 20; i++) {
      const r = synth.play(ctx, dest, {
        surface: 'wood',
        grade: i % 3 === 0 ? 'perfect' : i % 3 === 1 ? 'early' : 'good',
        speed01: 0.75,
        kind: 'plant',
        actorId: 'hero',
      }, t, () => 0.1);
      expect(r.played).toBe(true);
      expect(r.variation).not.toBe(prev);
      prev = r.variation;
      t += PLANT_COOLDOWN_SEC + 0.05;
    }

    // Direct anti-repeat utility check with constant RNG
    let v = -1;
    for (let i = 0; i < 12; i++) {
      const n = nextVariation(v, 4, () => 0);
      expect(n).not.toBe(v);
      v = n;
    }
  });

  it('#31 enforces 90 ms per-actor cooldown and plays wood/asphalt/takeoff cleanly', () => {
    fake = installFakeWebAudio();
    const ctx = new AudioContext();
    const dest = ctx.createGain();
    const synth = new PlantWeightSynth();

    const r1 = synth.play(ctx, dest, { surface: 'asphalt', grade: 'good', speed01: 0.8, kind: 'plant', actorId: 'a1' }, 1.0);
    expect(r1.played).toBe(true);
    const r2 = synth.play(ctx, dest, { surface: 'asphalt', grade: 'good', speed01: 0.8, kind: 'plant', actorId: 'a1' }, 1.04);
    expect(r2.played).toBe(false);
    const r3 = synth.play(ctx, dest, { surface: 'asphalt', grade: 'good', speed01: 0.8, kind: 'takeoff', actorId: 'a1' }, 1.12);
    expect(r3.played).toBe(true);
    expect((ctx as unknown as FakeAudioContext).starts.length).toBeGreaterThanOrEqual(4);
  });

  it('#32 produces zero squeaks while standing still or slow walking for 600 frames', () => {
    let st = { ...CUT_SQUEAK_IDLE };
    for (let i = 0; i < 300; i++) {
      const r = tickCutSqueak(st, 0, 0, 1 / 60, true);
      st = r.state;
      expect(r.strength).toBe(0);
      expect(r.kind).toBe('none');
    }
    for (let i = 0; i < 300; i++) {
      const r = tickCutSqueak(st, 1.0, 0.2, 1 / 60, true);
      st = r.state;
      expect(r.strength).toBe(0);
      expect(r.kind).toBe('none');
    }
  });

  it('#32 fires on hard lateral cut, hard stop, and pivot while respecting 280 ms cooldown', () => {
    fake = installFakeWebAudio();
    const ctx = new AudioContext();
    const dest = ctx.createGain();

    // Establish sprint velocity
    let st = { ...CUT_SQUEAK_IDLE };
    st = tickCutSqueak(st, 5.0, 0, 1 / 60, true).state;
    // Wait out any initial accel cooldown if triggered
    st = { ...st, cooldown: 0 };

    // Lateral cut (90-degree change at high speed)
    const cut = tickCutSqueak(st, 0, 5.0, 1 / 60, true);
    expect(cut.strength).toBeGreaterThan(0);
    expect(cut.kind).toBe('pivot');
    expect(cut.state.cooldown).toBeCloseTo(CUT_COOLDOWN_SEC, 5);
    playCutSqueak(ctx, dest, cut.strength, cut.kind as 'pivot', cut.state.lastVariation);

    // Immediate next frame must be blocked by cooldown
    const blocked = tickCutSqueak(cut.state, -5.0, 0, 1 / 60, true);
    expect(blocked.strength).toBe(0);

    // Hard stop after cooldown expires
    const ready = { prevVx: 5.0, prevVz: 0, cooldown: 0, lastVariation: cut.state.lastVariation };
    const stop = tickCutSqueak(ready, 0.1, 0, 1 / 60, true);
    expect(stop.strength).toBeGreaterThan(0);
    expect(stop.kind).toBe('stop');
    expect(stop.state.lastVariation).not.toBe(ready.lastVariation);
    playCutSqueak(ctx, dest, stop.strength, 'stop', stop.state.lastVariation);

    // Airborne never squeaks
    const air = tickCutSqueak({ prevVx: 5.0, prevVz: 0, cooldown: 0, lastVariation: 0 }, 0, 0, 1 / 60, false);
    expect(air.strength).toBe(0);
    expect((ctx as unknown as FakeAudioContext).starts.length).toBeGreaterThanOrEqual(3);
  });
});
