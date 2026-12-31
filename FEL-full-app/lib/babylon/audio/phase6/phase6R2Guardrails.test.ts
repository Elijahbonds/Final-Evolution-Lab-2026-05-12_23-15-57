import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { SoundKit } from '../SoundKit';
import { phase6AudioAllowed } from './phase6Guard';
import { MIX_TARGETS, SHIPPED_LIMITER_PARAMS } from './mixPhoneOrder';
import { StorySfx } from '../../adventure/audio/storySfx';
import { createAdventureBus } from '../../adventure/contracts';

class FakeParam {
  value: number;
  calls: string[] = [];
  constructor(v = 0) { this.value = v; }
  setValueAtTime(v: number) { this.value = v; this.calls.push('setValueAtTime'); }
  linearRampToValueAtTime(v: number) { this.value = v; this.calls.push('linearRampToValueAtTime'); }
  exponentialRampToValueAtTime(v: number) { this.value = v; this.calls.push('exponentialRampToValueAtTime'); }
  setTargetAtTime(v: number) { this.value = v; this.calls.push('setTargetAtTime'); }
  cancelScheduledValues() { this.calls.push('cancelScheduledValues'); }
}

class FakeNode {
  connectedTo: FakeNode[] = [];
  connect(dest: FakeNode) { this.connectedTo.push(dest); return dest; }
  disconnect() {}
}

class FakeGainNode extends FakeNode { gain = new FakeParam(1); }
class FakeFilterNode extends FakeNode { type = 'lowpass'; frequency = new FakeParam(1000); Q = new FakeParam(1); gain = new FakeParam(0); }
class FakeCompressorNode extends FakeNode {
  threshold = new FakeParam(-3);
  knee = new FakeParam(0);
  ratio = new FakeParam(20);
  attack = new FakeParam(0.001);
  release = new FakeParam(0.12);
}
class FakeOscillatorNode extends FakeNode {
  type = 'sine';
  frequency = new FakeParam(440);
  started = false;
  start() { this.started = true; }
  stop() {}
}
class FakeBufferSourceNode extends FakeNode {
  buffer: unknown = null;
  loop = false;
  playbackRate = new FakeParam(1);
  started = false;
  start() { this.started = true; }
  stop() {}
}

class FakeAudioContext {
  currentTime = 1.0;
  sampleRate = 48000;
  state = 'running';
  destination = new FakeNode();
  gains: FakeGainNode[] = [];
  filters: FakeFilterNode[] = [];
  compressors: FakeCompressorNode[] = [];
  oscillators: FakeOscillatorNode[] = [];
  sources: FakeBufferSourceNode[] = [];
  createGain() { const n = new FakeGainNode(); this.gains.push(n); return n as unknown as GainNode; }
  createBiquadFilter() { const n = new FakeFilterNode(); this.filters.push(n); return n as unknown as BiquadFilterNode; }
  createDynamicsCompressor() { const n = new FakeCompressorNode(); this.compressors.push(n); return n as unknown as DynamicsCompressorNode; }
  createOscillator() { const n = new FakeOscillatorNode(); this.oscillators.push(n); return n as unknown as OscillatorNode; }
  createBufferSource() { const n = new FakeBufferSourceNode(); this.sources.push(n); return n as unknown as AudioBufferSourceNode; }
  createBuffer(ch: number, len: number, sr: number) {
    const data = new Float32Array(len);
    return { numberOfChannels: ch, length: len, sampleRate: sr, getChannelData: () => data } as unknown as AudioBuffer;
  }
  resume() { return Promise.resolve(); }
}

function resetSoundKitSingleton(fakeCtx: FakeAudioContext) {
  const sk = SoundKit as unknown as Record<string, unknown>;
  sk.ctx = null;
  sk.master = null;
  sk.out = null;
  sk.voiceBus = null;
  sk.voiceIn = null;
  sk.voiceHp = null;
  sk.presence = null;
  sk.voiceTrim = null;
  sk.masterHp = null;
  sk.glue = null;
  sk.glueTrim = null;
  sk.crowdDuck = null;
  sk.musicBus = null;
  sk.sfxBus = null;
  sk.uiBus = null;
  sk.limiterNode = null;
  sk.crowdGain = null;
  sk.crowdFilter = null;
  sk.activeModeId = null;
  sk.sfxEnabled = true;
  sk.p6MusicToneProvider = null;
  sk.p6RunStreak = 0;
  sk.p6CloseFinish = false;
  sk.p6LastAmbientMs = 0;
  (globalThis as unknown as Record<string, unknown>).window = {
    AudioContext: function () { return fakeCtx; },
    location: { pathname: '/play/onevone' },
  };
}

const APP_ROOT = path.resolve(__dirname, '../../../..');
const readSrc = (rel: string) => fs.readFileSync(path.join(APP_ROOT, rel), 'utf8');

describe('Phase 6 Audio r2 guardrails and wiring (Q-1 through Q-9)', () => {
  let fakeCtx: FakeAudioContext;
  const origWindow = (globalThis as unknown as Record<string, unknown>).window;

  beforeEach(() => {
    resetFeelForTests();
    setFeelUser(true);
    setFeelSession(null);
    fakeCtx = new FakeAudioContext();
    resetSoundKitSingleton(fakeCtx);
  });

  afterEach(() => {
    resetFeelForTests();
    (globalThis as unknown as Record<string, unknown>).window = origWindow;
  });

  it('Q-4: creates zero uiBus node in SoundKit.ensure() when all Phase 6 switches are OFF, and lazily creates uiBus only when p6MixPhoneOrder is ON', () => {
    setFeelOverride('audio.p6MixPhoneOrder', 0);   // it ships 1 since 2026-12-30
    const gOff = SoundKit.graph();
    expect(gOff).not.toBeNull();
    expect(gOff!.ui).toBeUndefined();
    const gainsOff = fakeCtx.gains.length;

    SoundKit.setActiveMode('onevone');
    SoundKit.play('uiTick');
    expect(SoundKit.graph()!.ui).toBeUndefined();
    expect(fakeCtx.gains.length).toBe(gainsOff + 1); // only shipped uiTick envelope gain, no uiBus

    setFeelOverride('audio.p6MixPhoneOrder', 1);
    SoundKit.play('uiTick');
    expect(SoundKit.graph()!.ui).toBeDefined();
  });

  it('Q-1 & Q-2: applies Phase 6 limiter only in allowed mode with switch ON, and restores shipped limiter on teardown/dunk/karate/switch OFF', () => {
    setFeelOverride('audio.p6MixPhoneOrder', 1);
    SoundKit.graph();
    const limiter = fakeCtx.compressors[0];
    expect(limiter.threshold.value).toBe(SHIPPED_LIMITER_PARAMS.thresholdDb);

    SoundKit.setActiveMode('onevone');
    expect(limiter.threshold.value).toBe(MIX_TARGETS.limiterThresholdDb);
    expect(limiter.attack.value).toBe(MIX_TARGETS.limiterAttackSec);
    expect(limiter.release.value).toBe(MIX_TARGETS.limiterReleaseSec);

    // Entering dunk must restore shipped limiter
    SoundKit.setActiveMode('dunk');
    expect(limiter.threshold.value).toBe(SHIPPED_LIMITER_PARAMS.thresholdDb);
    expect(limiter.attack.value).toBe(SHIPPED_LIMITER_PARAMS.attackSec);
    expect(limiter.release.value).toBe(SHIPPED_LIMITER_PARAMS.releaseSec);

    // Entering allowed mode again re-applies, then leaving via teardown (null) restores shipped limiter
    SoundKit.setActiveMode('threevthree');
    expect(limiter.threshold.value).toBe(MIX_TARGETS.limiterThresholdDb);
    SoundKit.setActiveMode(null);
    expect(limiter.threshold.value).toBe(SHIPPED_LIMITER_PARAMS.thresholdDb);

    // Leaving to dunkduel or karate restores shipped limiter
    SoundKit.setActiveMode('threepoint');
    expect(limiter.threshold.value).toBe(MIX_TARGETS.limiterThresholdDb);
    SoundKit.setActiveMode('dunkduel');
    expect(limiter.threshold.value).toBe(SHIPPED_LIMITER_PARAMS.thresholdDb);

    SoundKit.setActiveMode('karate-vs');
    expect(limiter.threshold.value).toBe(MIX_TARGETS.limiterThresholdDb);
    SoundKit.setActiveMode('karate');
    expect(limiter.threshold.value).toBe(SHIPPED_LIMITER_PARAMS.thresholdDb);

    // ModeHarness clears activeModeId on teardown
    const harnessSrc = readSrc('lib/babylon/core/ModeHarness.ts');
    expect(harnessSrc).toContain('SoundKit.setActiveMode(null);');
  });

  it('Q-3: phase6Graph(), impactDuck(), and StorySfx.telegraphRelease() schedule zero sources when SoundKit is muted', () => {
    setFeelOverride('audio.p6CombatLayers', 1);
    setFeelOverride('audio.p6MixPhoneOrder', 1);
    SoundKit.setActiveMode('adventure');
    SoundKit.setEnabled(false);
    expect(SoundKit.muted).toBe(true);
    expect(SoundKit.phase6Graph()).toBeNull();

    const oscBefore = fakeCtx.oscillators.length;
    const srcBefore = fakeCtx.sources.length;
    SoundKit.impactDuck(5);

    const bus = createAdventureBus();
    const sfx = new StorySfx(bus, {
      playerId: 'p1',
      partnerId: null,
      actor: (id) => ({ id, kind: id === 'b1' ? 'boss' : 'player', pos: { x: 0, y: 0, z: 0 } }) as never,
      swingLock: () => null,
    }, () => {});
    sfx.telegraphRelease('b1');
    sfx.dispose();

    expect(fakeCtx.oscillators.length).toBe(oscBefore);
    expect(fakeCtx.sources.length).toBe(srcBefore);
  });

  it('Q-5: StorySfx preserves shipped exhaust tell on wind-up start and fires Phase 6 release cue strictly on telegraphRelease()', () => {
    setFeelOverride('audio.p6CombatLayers', 1);
    SoundKit.setActiveMode('adventure');
    const played: string[] = [];
    const bus = createAdventureBus();
    const sfx = new StorySfx(bus, {
      playerId: 'p1',
      partnerId: null,
      actor: (id) => ({ id, kind: id === 'b1' ? 'boss' : 'player', pos: { x: 1, y: 0, z: 0 } }) as never,
      swingLock: () => null,
    }, (name) => { played.push(name); });

    const oscBeforeTell = fakeCtx.oscillators.length;
    bus.emit('telegraph', { actorId: 'b1', attackId: 'slam', tellSec: 0.6 });
    expect(played).toContain('exhaust');
    expect(fakeCtx.oscillators.length).toBe(oscBeforeTell);

    sfx.telegraphRelease('b1');
    expect(fakeCtx.oscillators.length).toBeGreaterThan(oscBeforeTell);
    sfx.dispose();

    const combatSrc = readSrc('lib/babylon/adventure/combat/index.ts');
    expect(combatSrc).toContain("if (rt.windup && brain.attacking && brain.phase === 'strike' && !!brain.attack)");
    expect(combatSrc).toContain('onTelegraphRelease?.(a.id)');
  });

  it('Q-6, Q-7, Q-8, Q-9 & route guard: runtime wiring covers rim_in/swish, resolveCourtSurface/takeoff, CourtMusic toneNode/bigPlay, Karate VS guard_break, and route blocking', () => {
    // Route blocking tests (reads window.location.pathname)
    const loc = (globalThis as unknown as { window: { location: { pathname: string } } }).window.location;
    loc.pathname = '/play/dunk'; expect(phase6AudioAllowed('onevone')).toBe(false);
    loc.pathname = '/play/dunkduel'; expect(phase6AudioAllowed('onevone')).toBe(false);
    loc.pathname = '/play/karate'; expect(phase6AudioAllowed('onevone')).toBe(false);
    loc.pathname = '/play/karate-vs'; expect(phase6AudioAllowed('karate-vs')).toBe(true);
    loc.pathname = '/play/onevone'; expect(phase6AudioAllowed('onevone')).toBe(true);

    // Q-6 & Q-7: OneVOne, ThreeVThree, ThreePoint
    const oneSrc = readSrc('lib/babylon/modes/OneVOneMode.ts');
    const threeSrc = readSrc('lib/babylon/modes/ThreeVThreeMode.ts');
    const tpSrc = readSrc('lib/babylon/modes/ThreePointMode.ts');
    for (const src of [oneSrc, threeSrc, tpSrc]) {
      expect(src).toContain('resolveCourtSurface(');
      expect(src).not.toContain("surface: 'asphalt'");
      expect(src).toContain("kind: 'takeoff'");
      expect(src).toContain("playRimNetOutcome(g.ctx, g.sfx, 'swish'");
      expect(src).toContain('.play?.kind');
      expect(src).toContain('SoundKit.phase6Graph()');
      expect(src).toContain('SoundKit.setPhase6CrowdContext(');
      expect(src).toContain('SoundKit.triggerPhase6BigPlay(');
    }

    // Q-8: CourtMusic toneNode registered + SoundKit wires musicTone & real dt
    const musicSrc = readSrc('lib/babylon/audio/court/CourtMusic.ts');
    expect(musicSrc).toContain('SoundKit.registerMusicToneProvider(() => this.toneNode())');
    expect(musicSrc).toContain('SoundKit.registerMusicToneProvider(null)');

    setFeelOverride('audio.p6CrowdMusicDyn', 1);
    SoundKit.graph();
    SoundKit.setActiveMode('onevone');
    const toneFilter = fakeCtx.createBiquadFilter();
    const crowdGain = fakeCtx.createGain();
    (SoundKit as unknown as Record<string, unknown>).crowdGain = crowdGain;
    SoundKit.registerMusicToneProvider(() => toneFilter);
    SoundKit.setPhase6CrowdContext({ runStreak: 4, closeFinish: true });
    SoundKit.setAmbientLevel(0.9);
    SoundKit.triggerPhase6BigPlay(0.9);
    expect((toneFilter.frequency as unknown as FakeParam).calls).toContain('setTargetAtTime');
    SoundKit.registerMusicToneProvider(null);

    // Q-9: Karate VS guard_break + light/heavy/launch
    const kvsSrc = readSrc('lib/babylon/modes/KarateVSMode.ts');
    expect(kvsSrc).toContain("kind: 'guard_break'");
    expect(kvsSrc).toContain("route.fx === 3 ? 'launch' : route.fx === 2 ? 'heavy' : 'light'");
  });
});

describe('Phase 6 Audio r3 guardrails (R2-B-1, R2-Q-6, R2-Q-7)', () => {
  it('R2-B-1: ThreeVThreeMode preserves shipped tickScuff(..., dt, true) and passes grounded only to tickCutSqueak', () => {
    const src3v3 = fs.readFileSync(path.resolve(__dirname, '../../modes/ThreeVThreeMode.ts'), 'utf8');
    expect(src3v3).toContain('tickScuff(scuff, Math.hypot(me.drib.vel.x, me.drib.vel.z), dt, true)');
    expect(src3v3).not.toContain('tickScuff(scuff, Math.hypot(me.drib.vel.x, me.drib.vel.z), dt, grounded)');
    expect(src3v3).toContain('const grounded = !dunking && !shooting && !me.floored;');
    expect(src3v3).toContain('tickCutSqueak(p6CutState, me.drib.vel.x, me.drib.vel.z, dt, grounded)');
  });

  it('R2-Q-6: OneVOneMode tip-in swish routes through playRimNetOutcome behind rimNetSfxOn', () => {
    const src1v1 = fs.readFileSync(path.resolve(__dirname, '../../modes/OneVOneMode.ts'), 'utf8');
    const tipIdx = src1v1.indexOf('[1V1-BOARD] TIP-IN');
    expect(tipIdx).toBeGreaterThan(-1);
    const tipWindow = src1v1.slice(Math.max(0, tipIdx - 420), tipIdx);
    expect(tipWindow).toContain("playRimNetOutcome(g.ctx, g.sfx, 'swish'");
  });

  it('R2-Q-7: 1v1 releaseJumper and 3v3 jump-shot launch wire plantWeight kind: takeoff', () => {
    const src1v1 = fs.readFileSync(path.resolve(__dirname, '../../modes/OneVOneMode.ts'), 'utf8');
    const relIdx = src1v1.indexOf('function releaseJumper(');
    expect(relIdx).toBeGreaterThan(-1);
    expect(src1v1.slice(relIdx, relIdx + 650)).toContain("kind: 'takeoff'");

    const src3v3 = fs.readFileSync(path.resolve(__dirname, '../../modes/ThreeVThreeMode.ts'), 'utf8');
    const takeoffMatches = src3v3.match(/kind: 'takeoff'/g) ?? [];
    expect(takeoffMatches.length).toBeGreaterThanOrEqual(3);
  });
});
