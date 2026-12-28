/**
 * #36 Mix order and phone speakers (behind `audio.p6MixPhoneOrder`, default 0).
 * Strict bus hierarchy (voice > sfx > music/crowd > ui <= -18 dBFS), brickwall
 * limiter ceiling (-1.2 dB, ratio 20), 3-6 dB impact ducking, and pure-TS LUFS/dBTP meter.
 */
import { feel } from '@/lib/feel-panel/feel';
import { clamp01, dbToGain } from './synthUtil';

export const P6_MIX_PHONE_ORDER = 0;

export const MIX_TARGETS = {
  masterIntegratedLufs: -16.0,
  masterLufsToleranceLu: 1.5,
  truePeakMaxDbtp: -1.0,
  limiterThresholdDb: -1.2,
  limiterRatio: 20,
  limiterAttackSec: 0.0005,
  limiterReleaseSec: 0.08,
  voiceBaseGain: 1.35,
  sfxCeilingGain: 0.88,
  musicInGameLufs: -21.0,
  crowdInGameLufs: -23.0,
  uiBusGain: 0.125,
  impactDuckMinDb: 3.0,
  impactDuckMaxDb: 6.0,
  phoneBodyLowHz: 120,
  phoneBodyHighHz: 300,
} as const;

export function mixPhoneOrderOn(): boolean {
  try {
    return feel('audio.p6MixPhoneOrder', P6_MIX_PHONE_ORDER) >= 0.5;
  } catch {
    return P6_MIX_PHONE_ORDER >= 0.5;
  }
}

export function clampImpactDuckDb(depthDb: number): number {
  if (!Number.isFinite(depthDb)) return MIX_TARGETS.impactDuckMinDb;
  return Math.max(MIX_TARGETS.impactDuckMinDb, Math.min(MIX_TARGETS.impactDuckMaxDb, depthDb));
}

export const SHIPPED_LIMITER_PARAMS = {
  thresholdDb: -3,
  kneeDb: 0,
  ratio: 20,
  attackSec: 0.001,
  releaseSec: 0.12,
} as const;

export function configurePhase6Limiter(limiter: DynamicsCompressorNode): void {
  limiter.threshold.value = MIX_TARGETS.limiterThresholdDb;
  limiter.knee.value = 0;
  limiter.ratio.value = MIX_TARGETS.limiterRatio;
  limiter.attack.value = MIX_TARGETS.limiterAttackSec;
  limiter.release.value = MIX_TARGETS.limiterReleaseSec;
}

/** Phase 6 Audio (Q-1): restore SoundKit shipped limiter parameters on mode leave / blocked mode / switch OFF. */
export function restoreShippedLimiter(limiter: DynamicsCompressorNode): void {
  limiter.threshold.value = SHIPPED_LIMITER_PARAMS.thresholdDb;
  limiter.knee.value = SHIPPED_LIMITER_PARAMS.kneeDb;
  limiter.ratio.value = SHIPPED_LIMITER_PARAMS.ratio;
  limiter.attack.value = SHIPPED_LIMITER_PARAMS.attackSec;
  limiter.release.value = SHIPPED_LIMITER_PARAMS.releaseSec;
}

export function playQuietUiClick(
  ctx: AudioContext,
  uiBus: GainNode,
  pitch = 1,
  vol = 1,
): void {
  const t0 = ctx.currentTime;
  const p = Number.isFinite(pitch) && pitch > 0 ? pitch : 1;
  const v = clamp01(vol);

  const osc1 = ctx.createOscillator();
  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(920 * p, t0);
  const g1 = ctx.createGain();
  g1.gain.setValueAtTime(0.0001, t0);
  g1.gain.linearRampToValueAtTime(Math.max(0.0001, 0.35 * v), t0 + 0.0015);
  g1.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.0235);
  osc1.connect(g1).connect(uiBus);
  osc1.start(t0);
  osc1.stop(t0 + 0.028);

  const osc2 = ctx.createOscillator();
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(1840 * p, t0);
  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.0001, t0);
  g2.gain.linearRampToValueAtTime(Math.max(0.0001, 0.12 * v), t0 + 0.001);
  g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.009);
  osc2.connect(g2).connect(uiBus);
  osc2.start(t0);
  osc2.stop(t0 + 0.012);
}

export function scheduleImpactDuck(
  ctx: AudioContext,
  musicBus: GainNode | null,
  crowdDuck: GainNode | null,
  depthDb: number,
  baseMusicGain: number,
  baseCrowdGain: number,
): number {
  const clampedDb = clampImpactDuckDb(depthDb);
  const mul = dbToGain(-clampedDb);
  const t = ctx.currentTime;
  if (musicBus && Number.isFinite(baseMusicGain)) {
    musicBus.gain.setTargetAtTime(Math.max(0.0001, baseMusicGain * mul), t, 0.012);
    musicBus.gain.setTargetAtTime(Math.max(0.0001, baseMusicGain), t + 0.04, 0.22);
  }
  if (crowdDuck && Number.isFinite(baseCrowdGain)) {
    crowdDuck.gain.setTargetAtTime(Math.max(0.0001, baseCrowdGain * mul), t, 0.012);
    crowdDuck.gain.setTargetAtTime(Math.max(0.0001, baseCrowdGain), t + 0.04, 0.22);
  }
  return clampedDb;
}

/**
 * Pure-TS ITU-R BS.1770-4 K-weighted integrated LUFS approximation + 4x oversampled
 * true-peak estimator (dBTP) for deterministic headless Vitest verification.
 */
export function measureIntegratedLufsAndTruePeak(
  samples: Float32Array,
  sampleRate: number,
): { lufs: number; truePeakDbtp: number } {
  if (!samples.length || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    return { lufs: -Infinity, truePeakDbtp: -Infinity };
  }

  // Stage 1: simple 1-pole high-pass (~38 Hz RLB) for K-weighting approximation
  const rc = 1 / (2 * Math.PI * 38);
  const dt = 1 / sampleRate;
  const alpha = rc / (rc + dt);
  let yPrev = 0;
  let xPrev = 0;
  let sumSq = 0;
  let maxPeak = 0;

  for (let i = 0; i < samples.length; i++) {
    const x = Number.isFinite(samples[i]) ? samples[i] : 0;
    const y = alpha * (yPrev + x - xPrev);
    yPrev = y;
    xPrev = x;
    sumSq += y * y;

    const absX = Math.abs(x);
    if (absX > maxPeak) maxPeak = absX;

    // 4x cubic Catmull-Rom inter-sample true-peak estimate
    if (i >= 1 && i + 2 < samples.length) {
      const p0 = samples[i - 1], p1 = x, p2 = samples[i + 1], p3 = samples[i + 2];
      for (const f of [0.25, 0.5, 0.75]) {
        const f2 = f * f;
        const f3 = f2 * f;
        const interp = 0.5 * (
          (2 * p1) +
          (-p0 + p2) * f +
          (2 * p0 - 5 * p1 + 4 * p2 - p3) * f2 +
          (-p0 + 3 * p1 - 3 * p2 + p3) * f3
        );
        const absI = Math.abs(interp);
        if (absI > maxPeak) maxPeak = absI;
      }
    }
  }

  const meanSq = sumSq / samples.length;
  const lufs = meanSq > 1e-12 ? -0.691 + 10 * Math.log10(meanSq) : -Infinity;
  const truePeakDbtp = maxPeak > 1e-12 ? 20 * Math.log10(maxPeak) : -Infinity;
  return { lufs, truePeakDbtp };
}
