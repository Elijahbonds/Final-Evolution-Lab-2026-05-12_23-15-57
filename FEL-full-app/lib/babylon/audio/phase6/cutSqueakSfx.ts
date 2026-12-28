/**
 * #32 Sneaker squeaks tied to cuts, stops, and pivots (behind `audio.p6CutSqueaks`, default 0).
 * Strict zero-squeak deadzone while standing still or slow walking; detects lateral cuts and
 * pivots via vector acceleration, with 0.28 s cooldown and 4-variation anti-repeat.
 */
import { feel } from '@/lib/feel-panel/feel';
import { clamp01, createNoiseBuffer, nextVariation, resolvePanDest } from './synthUtil';

export const P6_CUT_SQUEAKS = 0;
export const CUT_DEADZONE_SPEED_MPS = 1.8;
export const CUT_MIN_ACCEL_MPS2 = 14.0;
export const CUT_FULL_ACCEL_MPS2 = 38.0;
export const CUT_COOLDOWN_SEC = 0.28;
export const CUT_MAX_VOICES = 2;

export interface CutSqueakState {
  prevVx: number;
  prevVz: number;
  cooldown: number;
  lastVariation: number;
}

export const CUT_SQUEAK_IDLE: CutSqueakState = {
  prevVx: 0,
  prevVz: 0,
  cooldown: 0,
  lastVariation: -1,
};

export interface CutSqueakResult {
  state: CutSqueakState;
  strength: number;
  kind: 'none' | 'stop' | 'cut' | 'pivot';
}

export function cutSqueaksOn(): boolean {
  try {
    return feel('audio.p6CutSqueaks', P6_CUT_SQUEAKS) >= 0.5;
  } catch {
    return P6_CUT_SQUEAKS >= 0.5;
  }
}

export function tickCutSqueak(
  state: CutSqueakState,
  vx: number,
  vz: number,
  dt: number,
  grounded: boolean,
  rand: () => number = Math.random,
): CutSqueakResult {
  const safeVx = Number.isFinite(vx) ? vx : 0;
  const safeVz = Number.isFinite(vz) ? vz : 0;
  const safeDt = Number.isFinite(dt) ? dt : 0;
  const cooldown = Math.max(0, state.cooldown - Math.max(0, safeDt));

  if (safeDt <= 1e-5) {
    return { state: { ...state, cooldown }, strength: 0, kind: 'none' };
  }

  const prevSpeed = Math.hypot(state.prevVx, state.prevVz);
  const speed = Math.hypot(safeVx, safeVz);

  // Strict zero-squeak deadzone
  if (!grounded || cooldown > 0 || (prevSpeed < CUT_DEADZONE_SPEED_MPS && speed < CUT_DEADZONE_SPEED_MPS)) {
    return {
      state: { prevVx: safeVx, prevVz: safeVz, cooldown, lastVariation: state.lastVariation },
      strength: 0,
      kind: 'none',
    };
  }

  const accel = Math.hypot(safeVx - state.prevVx, safeVz - state.prevVz) / safeDt;
  const decel = (prevSpeed - speed) / safeDt;

  if (accel < CUT_MIN_ACCEL_MPS2) {
    return {
      state: { prevVx: safeVx, prevVz: safeVz, cooldown, lastVariation: state.lastVariation },
      strength: 0,
      kind: 'none',
    };
  }

  let kind: 'stop' | 'cut' | 'pivot';
  if (decel >= CUT_MIN_ACCEL_MPS2 && speed < prevSpeed * 0.45) {
    kind = 'stop';
  } else {
    const dot = prevSpeed > 1e-4 ? (safeVx * state.prevVx + safeVz * state.prevVz) / (prevSpeed * Math.max(speed, 1e-4)) : 1;
    kind = prevSpeed >= CUT_DEADZONE_SPEED_MPS && dot < 0.35 ? 'pivot' : 'cut';
  }

  const rawStrength = (accel - CUT_MIN_ACCEL_MPS2) / (CUT_FULL_ACCEL_MPS2 - CUT_MIN_ACCEL_MPS2);
  const strength = Math.max(0.08, clamp01(rawStrength));
  const lastVariation = nextVariation(state.lastVariation, 4, rand);

  return {
    state: { prevVx: safeVx, prevVz: safeVz, cooldown: CUT_COOLDOWN_SEC, lastVariation },
    strength,
    kind,
  };
}

const F1_TABLE = [2150, 2380, 2610, 2850] as const;
const F2_TABLE = [3350, 3660, 3980, 4300] as const;

export function playCutSqueak(
  ctx: AudioContext,
  dest: AudioNode,
  strength: number,
  kind: 'stop' | 'cut' | 'pivot',
  variation: number,
  pan?: number,
): void {
  const s = clamp01(strength);
  if (s <= 0) return;
  const idx = ((variation % 4) + 4) % 4;
  const t0 = ctx.currentTime;
  const out = resolvePanDest(ctx, dest, pan);
  const freqScale = 1 + 0.18 * s;
  const f1 = F1_TABLE[idx] * freqScale;
  const f2 = F2_TABLE[idx] * freqScale;
  const peak = 0.09 + 0.14 * s;

  const scheduleChirp = (startAt: number, durSec: number, gainPeak: number, startMul: number, endMul: number): void => {
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, Math.max(0.08, durSec + 0.02), 'white', 3201 + idx);

    const bp1 = ctx.createBiquadFilter();
    bp1.type = 'bandpass';
    bp1.Q.value = 11;
    bp1.frequency.setValueAtTime(f1 * startMul, startAt);
    bp1.frequency.linearRampToValueAtTime(f1 * endMul, startAt + durSec);

    const bp2 = ctx.createBiquadFilter();
    bp2.type = 'bandpass';
    bp2.Q.value = 13;
    bp2.frequency.setValueAtTime(f2 * startMul, startAt);
    bp2.frequency.linearRampToValueAtTime(f2 * endMul, startAt + durSec);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, startAt);
    g1.gain.linearRampToValueAtTime(Math.max(0.0001, gainPeak), startAt + 0.004);
    g1.gain.exponentialRampToValueAtTime(0.0001, startAt + durSec);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, startAt);
    g2.gain.linearRampToValueAtTime(Math.max(0.0001, gainPeak * 0.6), startAt + 0.004);
    g2.gain.exponentialRampToValueAtTime(0.0001, startAt + durSec);

    src.connect(bp1).connect(g1).connect(out);
    src.connect(bp2).connect(g2).connect(out);
    src.start(startAt);
    src.stop(startAt + durSec + 0.01);
  };

  if (kind === 'pivot') {
    scheduleChirp(t0, 0.04, peak * 0.9, 0.96, 1.1);
    scheduleChirp(t0 + 0.046, 0.035, peak * 0.78, 1.05, 0.94);
  } else if (kind === 'stop') {
    scheduleChirp(t0, 0.055 + 0.05 * s, peak, 1.04, 0.96);
  } else {
    scheduleChirp(t0, 0.055 + 0.05 * s, peak, 0.95, 1.12);
  }
}
