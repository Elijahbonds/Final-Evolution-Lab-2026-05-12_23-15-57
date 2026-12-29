import { afterEach, describe, expect, it } from 'vitest';
import { installFakeWebAudio, type FakeAudioParam, type FakeAudioContext, type FakeWebAudio } from '@/lib/babylon/music/fakeWebAudio';
import { CrowdMusicDirector } from './crowdMusicDyn';
import {
  MIX_TARGETS,
  clampImpactDuckDb,
  configurePhase6Limiter,
  measureIntegratedLufsAndTruePeak,
  playQuietUiClick,
  scheduleImpactDuck,
} from './mixPhoneOrder';

describe('Phase 6 Audio #35 Crowd/Music Dynamics & #36 Mix/Phone Order', () => {
  let fake: FakeWebAudio | null = null;

  afterEach(() => {
    fake?.uninstall();
    fake = null;
  });

  it('#35 enforces calm <-> intense hysteresis (0.8 s enter, 3.0 s exit) and smooth setTargetAtTime ramps', () => {
    fake = installFakeWebAudio();
    const ctx = new AudioContext();
    const crowdGain = ctx.createGain();
    const crowdFilter = ctx.createBiquadFilter();
    const musicTone = ctx.createBiquadFilter();
    const intenseGain = ctx.createGain();

    const dir = new CrowdMusicDirector();

    // Brief 0.4 s spike above 0.62 must NOT flip calm -> intense
    let snap = dir.step(0.4, { momentum01: 1, runStreak: 2, closeFinish: false });
    expect(snap.musicState).toBe('calm');

    // Sustained >= 0.8 s above 0.62 DOES flip calm -> intense
    snap = dir.step(0.45, { momentum01: 1, runStreak: 2, closeFinish: false });
    expect(snap.musicState).toBe('intense');

    // Brief 1.5 s drop below 0.38 must NOT flip intense -> calm
    snap = dir.step(1.5, { momentum01: 0, runStreak: 0, closeFinish: false });
    expect(snap.musicState).toBe('intense');

    // Sustained >= 3.0 s below 0.38 DOES flip intense -> calm
    snap = dir.step(1.6, { momentum01: 0, runStreak: 0, closeFinish: false });
    expect(snap.musicState).toBe('calm');

    // Reduced motion caps crowd swell at 0.55
    const rm = dir.step(10, { momentum01: 1, runStreak: 5, closeFinish: true, reducedMotion: true });
    expect(rm.crowdLevel01).toBeLessThanOrEqual(0.551);

    // applyToAudio uses setTargetAtTime only (zero step jumps)
    dir.applyToAudio(ctx, { crowdGain, crowdBaseGain: 0.05, crowdFilter, musicTone, intenseGain });
    const cgCalls = (crowdGain.gain as unknown as FakeAudioParam).history;
    const cfCalls = (crowdFilter.frequency as unknown as FakeAudioParam).history;
    const mtCalls = (musicTone.frequency as unknown as FakeAudioParam).history;
    expect(cgCalls.some((c) => c.method === 'setTargetAtTime')).toBe(true);
    expect(cfCalls.some((c) => c.method === 'setTargetAtTime')).toBe(true);
    expect(mtCalls.some((c) => c.method === 'setTargetAtTime')).toBe(true);
  });

  it('#36 enforces bus hierarchy, limiter ceiling, 3-6 dB impact duck clamp, quiet UI click, and LUFS/dBTP meter', () => {
    // Strict bus hierarchy: voice > sfx > ui
    expect(MIX_TARGETS.voiceBaseGain).toBeGreaterThan(MIX_TARGETS.sfxCeilingGain);
    expect(MIX_TARGETS.sfxCeilingGain).toBeGreaterThan(MIX_TARGETS.uiBusGain);
    expect(MIX_TARGETS.uiBusGain).toBeLessThanOrEqual(0.126); // <= -18 dBFS

    // Impact duck clamped to [3.0, 6.0] dB
    expect(clampImpactDuckDb(1.0)).toBe(3.0);
    expect(clampImpactDuckDb(4.5)).toBe(4.5);
    expect(clampImpactDuckDb(12.0)).toBe(6.0);

    fake = installFakeWebAudio();
    const ctx = new AudioContext();
    const limiter = ctx.createDynamicsCompressor();
    configurePhase6Limiter(limiter);
    expect(limiter.threshold.value).toBe(-1.2);
    expect(limiter.ratio.value).toBe(20);
    expect(limiter.attack.value).toBeCloseTo(0.0005, 6);

    const uiBus = ctx.createGain();
    playQuietUiClick(ctx, uiBus, 1.0, 0.8);
    expect((ctx as unknown as FakeAudioContext).starts.length).toBe(2);

    const musicBus = ctx.createGain();
    const crowdDuck = ctx.createGain();
    const appliedDb = scheduleImpactDuck(ctx, musicBus, crowdDuck, 9.0, 1.0, 1.0);
    expect(appliedDb).toBe(6.0);
    const mCalls = (musicBus.gain as unknown as FakeAudioParam).history;
    expect(mCalls.filter((c) => c.method === 'setTargetAtTime').length).toBe(2);

    // Pure-TS LUFS & True Peak meter on -16 dBFS 1 kHz sine
    const sr = 48000;
    const len = sr; // 1 s
    const buf = new Float32Array(len);
    const amp = Math.pow(10, -13 / 20); // ~-16 LUFS RMS for a sine wave
    for (let i = 0; i < len; i++) {
      buf[i] = amp * Math.sin((2 * Math.PI * 1000 * i) / sr);
    }
    const m = measureIntegratedLufsAndTruePeak(buf, sr);
    expect(m.lufs).toBeGreaterThan(-18.5);
    expect(m.lufs).toBeLessThan(-14.5);
    expect(m.truePeakDbtp).toBeLessThan(-1.0);
  });
});
