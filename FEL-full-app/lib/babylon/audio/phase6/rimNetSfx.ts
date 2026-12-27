/**
 * #33 Rim, backboard, and net sounds (behind `audio.p6RimNetSfx`, default 0).
 * 1:1 mapping with Phase 4 #23 (RimPlayKind -> 4 distinct procedural audio outcomes:
 * swish, rim_in, rim_out, backboard), ±3.5% jitter, -2.5 dB/bounce damping, 45 ms dedup.
 */
import { feel } from '@/lib/feel-panel/feel';
import { clamp01, createNoiseBuffer, dbToGain, resolvePanDest, schedulePhoneBody } from './synthUtil';

export const P6_RIM_NET_SFX = 0;
export type RimAudioOutcome = 'swish' | 'rim_in' | 'rim_out' | 'backboard';

export function rimNetSfxOn(): boolean {
  try {
    return feel('audio.p6RimNetSfx', P6_RIM_NET_SFX) >= 0.5;
  } catch {
    return P6_RIM_NET_SFX >= 0.5;
  }
}

const RIM_IN_KINDS: ReadonlySet<string> = new Set([
  'roll_in',
  'rattle_in',
  'back_iron_in',
  'roll_around_in',
]);

const RIM_OUT_KINDS: ReadonlySet<string> = new Set([
  'front_iron',
  'back_iron',
  'side_iron',
  'in_and_out',
  'roll_off',
  'back_iron_high',
]);

/** 1:1 mapping with Phase 4 #23 (RimPlayKind -> 4 distinct audio outcomes). */
export function mapRimPlayToAudio(
  kind: string,
  touchOn?: 'rim' | 'iron' | 'glass' | 'net',
): RimAudioOutcome | null {
  if (touchOn === 'glass' || kind === 'glass_out') return 'backboard';
  if (kind === 'swish') return 'swish';
  if (RIM_IN_KINDS.has(kind)) return 'rim_in';
  if (RIM_OUT_KINDS.has(kind)) return 'rim_out';
  if (kind === 'airball') return null;
  if (touchOn === 'net') return 'swish';
  if (touchOn === 'rim' || touchOn === 'iron') return 'rim_out';
  return null;
}

export interface RimSfxOpts {
  strength01?: number;
  bounceIndex?: number;
  pan?: number;
  dedupKey?: string;
}

const lastRimTouchByKey = new WeakMap<AudioContext, Map<string, number>>();
const RIM_DEDUP_SEC = 0.045;

export function playRimNetOutcome(
  ctx: AudioContext,
  dest: AudioNode,
  outcome: RimAudioOutcome,
  opts: RimSfxOpts = {},
  rand: () => number = Math.random,
): void {
  const t0 = ctx.currentTime;
  if (opts.dedupKey) {
    let map = lastRimTouchByKey.get(ctx);
    if (!map) {
      map = new Map();
      lastRimTouchByKey.set(ctx, map);
    }
    const prev = map.get(opts.dedupKey);
    if (prev !== undefined && t0 - prev < RIM_DEDUP_SEC - 1e-6) return;
    map.set(opts.dedupKey, t0);
  }

  const out = resolvePanDest(ctx, dest, opts.pan);
  const strength = 0.65 + 0.35 * clamp01(opts.strength01 ?? 0.85);
  const bounceIdx = Math.max(0, Math.min(4, Math.floor(opts.bounceIndex ?? 0)));
  const damp = dbToGain(-2.5 * bounceIdx);
  const scale = strength * damp;
  const jitter = 1 + (clamp01(rand()) * 2 - 1) * 0.035;

  if (outcome === 'swish') {
    // Zero iron partials: nylon whip sweep + cord snap
    const ns = ctx.createBufferSource();
    ns.buffer = createNoiseBuffer(ctx, 0.24, 'white', 3301);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(1800 * jitter, t0);
    bp.frequency.exponentialRampToValueAtTime(4200 * jitter, t0 + 0.065);
    bp.frequency.exponentialRampToValueAtTime(1350 * jitter, t0 + 0.19);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(Math.max(0.0001, 0.34 * scale), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.19);
    ns.connect(bp).connect(g).connect(out);
    ns.start(t0);
    ns.stop(t0 + 0.21);

    const snap = ctx.createBufferSource();
    snap.buffer = createNoiseBuffer(ctx, 0.04, 'white', 3302);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3400 * jitter;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, t0);
    sg.gain.linearRampToValueAtTime(Math.max(0.0001, 0.16 * scale), t0 + 0.002);
    sg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.018);
    snap.connect(hp).connect(sg).connect(out);
    snap.start(t0);
    snap.stop(t0 + 0.025);
    return;
  }

  if (outcome === 'rim_in') {
    // 3 warm forgiving hollow-iron modal partials + trailing net brush at +55 ms
    const partials: ReadonlyArray<readonly [number, number, number]> = [
      [420, 0.22, 0.21],
      [890, 0.14, 0.17],
      [1680, 0.08, 0.12],
    ];
    for (const [hz, gain, decay] of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz * jitter, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.0001, gain * scale), t0 + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
      osc.connect(g).connect(out);
      osc.start(t0);
      osc.stop(t0 + decay + 0.01);
    }

    const net = ctx.createBufferSource();
    net.buffer = createNoiseBuffer(ctx, 0.15, 'white', 3303);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2200 * jitter;
    bp.Q.value = 1.8;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t0 + 0.055);
    ng.gain.linearRampToValueAtTime(Math.max(0.0001, 0.15 * scale), t0 + 0.068);
    ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.165);
    net.connect(bp).connect(ng).connect(out);
    net.start(t0 + 0.055);
    net.stop(t0 + 0.175);
    return;
  }

  if (outcome === 'rim_out') {
    // 4 harder brick-iron partials + bracket phone-body thud + ZERO net brush
    const partials: ReadonlyArray<readonly [number, number, number]> = [
      [515, 0.28, 0.32],
      [1140, 0.20, 0.26],
      [2160, 0.13, 0.19],
      [3120, 0.07, 0.13],
    ];
    for (const [hz, gain, decay] of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz * jitter, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.0001, gain * scale), t0 + 0.0015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
      osc.connect(g).connect(out);
      osc.start(t0);
      osc.stop(t0 + decay + 0.01);
    }
    schedulePhoneBody(ctx, out, t0, 180 * jitter, 95 * jitter, 0.085, 0.26 * scale);
    return;
  }

  // outcome === 'backboard'
  schedulePhoneBody(ctx, out, t0, 155 * jitter, 82 * jitter, 0.11, 0.30 * scale);

  const plate = ctx.createBufferSource();
  plate.buffer = createNoiseBuffer(ctx, 0.14, 'pink', 3304);
  const pbp = ctx.createBiquadFilter();
  pbp.type = 'bandpass';
  pbp.frequency.value = 580 * jitter;
  pbp.Q.value = 3.5;
  const pg = ctx.createGain();
  pg.gain.setValueAtTime(0.0001, t0);
  pg.gain.linearRampToValueAtTime(Math.max(0.0001, 0.18 * scale), t0 + 0.002);
  pg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.095);
  plate.connect(pbp).connect(pg).connect(out);
  plate.start(t0);
  plate.stop(t0 + 0.105);

  const slap = ctx.createBufferSource();
  slap.buffer = createNoiseBuffer(ctx, 0.05, 'white', 3305);
  const sbp = ctx.createBiquadFilter();
  sbp.type = 'bandpass';
  sbp.frequency.value = 1600 * jitter;
  sbp.Q.value = 1.6;
  const sg = ctx.createGain();
  sg.gain.setValueAtTime(0.0001, t0);
  sg.gain.linearRampToValueAtTime(Math.max(0.0001, 0.20 * scale), t0 + 0.0015);
  sg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.022);
  slap.connect(sbp).connect(sg).connect(out);
  slap.start(t0);
  slap.stop(t0 + 0.03);
}
