/**
 * #34 Combat impact layers & telegraph release cue (behind `audio.p6CombatLayers`, default 0).
 * 5 audibly distinct E10+/T clean-combat stacks synced to #13 hit-stop + #14 telegraph release cue.
 */
import { feel } from '@/lib/feel-panel/feel';
import { clamp01, createNoiseBuffer, resolvePanDest, schedulePhoneBody } from './synthUtil';

export const P6_COMBAT_LAYERS = 1;
export type CombatHitKind = 'light' | 'heavy' | 'launch' | 'parry' | 'guard_break';

export interface CombatImpactOpts {
  kind: CombatHitKind;
  hitStopMs?: number;
  gainScale?: number;
  pan?: number;
  targetId?: string;
}

export function combatLayersOn(): boolean {
  try {
    return feel('audio.p6CombatLayers', P6_COMBAT_LAYERS) >= 0.5;
  } catch {
    return P6_COMBAT_LAYERS >= 0.5;
  }
}

export function classifyAdventureHit(
  outcome: string,
  amount: number,
  launched = false,
): CombatHitKind | null {
  if (outcome === 'parried') return 'parry';
  if (outcome === 'guardBreak') return 'guard_break';
  if (outcome === 'hit') {
    if (launched) return 'launch';
    return amount >= 18 ? 'heavy' : 'light';
  }
  return null;
}

const DEFAULT_HITSTOP_MS: Record<CombatHitKind, number> = {
  light: 40,
  heavy: 70,
  launch: 80,
  parry: 90,
  guard_break: 110,
};

const DUCK_DB_BY_KIND: Record<CombatHitKind, number> = {
  light: 0,
  heavy: 3.5,
  launch: 3.5,
  parry: 3.0,
  guard_break: 5.0,
};

const lastHitByTarget = new WeakMap<AudioContext, Map<string, number>>();
const COMBAT_DEDUP_SEC = 0.035;

export function playCombatImpact(
  ctx: AudioContext,
  dest: AudioNode,
  opts: CombatImpactOpts,
  rand: () => number = Math.random,
): { duckDb: number } {
  const t0 = ctx.currentTime;
  const duckDb = DUCK_DB_BY_KIND[opts.kind];

  if (opts.targetId) {
    let map = lastHitByTarget.get(ctx);
    if (!map) {
      map = new Map();
      lastHitByTarget.set(ctx, map);
    }
    const prev = map.get(opts.targetId);
    if (prev !== undefined && t0 - prev < COMBAT_DEDUP_SEC - 1e-6) {
      return { duckDb: 0 };
    }
    map.set(opts.targetId, t0);
  }

  const out = resolvePanDest(ctx, dest, opts.pan);
  const scale = typeof opts.gainScale === 'number' && Number.isFinite(opts.gainScale) ? Math.max(0, opts.gainScale) : 1;
  const hitStopMs = typeof opts.hitStopMs === 'number' && Number.isFinite(opts.hitStopMs)
    ? Math.max(0, opts.hitStopMs)
    : DEFAULT_HITSTOP_MS[opts.kind];
  const jitter = 1 + (clamp01(rand()) * 2 - 1) * 0.025;
  const tailDur = (baseSec: number) => Math.max(baseSec, hitStopMs / 1000 + 0.04);

  if (opts.kind === 'light') {
    const ns = ctx.createBufferSource();
    ns.buffer = createNoiseBuffer(ctx, 0.06, 'white', 3401);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1850 * jitter;
    bp.Q.value = 1.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(Math.max(0.0001, 0.24 * scale), t0 + 0.0015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.032);
    ns.connect(bp).connect(g).connect(out);
    ns.start(t0);
    ns.stop(t0 + 0.04);

    schedulePhoneBody(ctx, out, t0, 195 * jitter, 115 * jitter, tailDur(0.055), 0.24 * scale);
    return { duckDb };
  }

  if (opts.kind === 'heavy' || opts.kind === 'launch') {
    const coreScale = opts.kind === 'launch' ? scale * 0.85 : scale;
    const ns = ctx.createBufferSource();
    ns.buffer = createNoiseBuffer(ctx, 0.07, 'white', 3402);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2250 * jitter;
    bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(Math.max(0.0001, 0.30 * coreScale), t0 + 0.0015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.038);
    ns.connect(bp).connect(g).connect(out);
    ns.start(t0);
    ns.stop(t0 + 0.045);

    const bodyDur = tailDur(0.115);
    schedulePhoneBody(ctx, out, t0, 165 * jitter, 68 * jitter, bodyDur, 0.36 * coreScale);

    // Warm sub-tail
    const subDur = tailDur(0.13);
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(72 * jitter, t0);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, t0);
    sg.gain.linearRampToValueAtTime(Math.max(0.0001, 0.18 * coreScale), t0 + 0.004);
    sg.gain.exponentialRampToValueAtTime(0.0001, t0 + subDur);
    sub.connect(sg).connect(out);
    sub.start(t0);
    sub.stop(t0 + subDur + 0.01);

    if (opts.kind === 'launch') {
      // Rising air-whoosh + upward energy shimmer
      const wh = ctx.createBufferSource();
      wh.buffer = createNoiseBuffer(ctx, 0.22, 'white', 3403);
      const wbp = ctx.createBiquadFilter();
      wbp.type = 'bandpass';
      wbp.Q.value = 2.0;
      wbp.frequency.setValueAtTime(280, t0);
      wbp.frequency.exponentialRampToValueAtTime(1450, t0 + 0.175);
      const wg = ctx.createGain();
      wg.gain.setValueAtTime(0.0001, t0);
      wg.gain.linearRampToValueAtTime(Math.max(0.0001, 0.22 * scale), t0 + 0.025);
      wg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.175);
      wh.connect(wbp).connect(wg).connect(out);
      wh.start(t0);
      wh.stop(t0 + 0.19);

      const shim = ctx.createOscillator();
      shim.type = 'sine';
      shim.frequency.setValueAtTime(880, t0);
      shim.frequency.exponentialRampToValueAtTime(1320, t0 + 0.145);
      const shg = ctx.createGain();
      shg.gain.setValueAtTime(0.0001, t0);
      shg.gain.linearRampToValueAtTime(Math.max(0.0001, 0.12 * scale), t0 + 0.01);
      shg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.145);
      shim.connect(shg).connect(out);
      shim.start(t0);
      shim.stop(t0 + 0.16);
    }
    return { duckDb };
  }

  if (opts.kind === 'parry') {
    // 3 harmonic modal chime-clang partials + metallic tick; ZERO low thud
    const partials: ReadonlyArray<readonly [number, number, number]> = [
      [920, 0.24, 0.22],
      [1840, 0.16, 0.18],
      [2760, 0.10, 0.13],
    ];
    for (const [hz, gain, decay] of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz * jitter, t0);
      const g = ctx.createGain();
      const d = tailDur(decay);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.0001, gain * scale), t0 + 0.0015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      osc.connect(g).connect(out);
      osc.start(t0);
      osc.stop(t0 + d + 0.01);
    }

    const tick = ctx.createBufferSource();
    tick.buffer = createNoiseBuffer(ctx, 0.03, 'white', 3404);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3600;
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.0001, t0);
    tg.gain.linearRampToValueAtTime(Math.max(0.0001, 0.18 * scale), t0 + 0.001);
    tg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.016);
    tick.connect(hp).connect(tg).connect(out);
    tick.start(t0);
    tick.stop(t0 + 0.022);
    return { duckDb };
  }

  // opts.kind === 'guard_break'
  const shards: ReadonlyArray<readonly [number, number]> = [
    [1250, 0],
    [1780, 0.012],
    [2420, 0.024],
    [3350, 0.038],
  ];
  for (const [hz, off] of shards) {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(hz * jitter, t0 + off);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0 + off);
    g.gain.linearRampToValueAtTime(Math.max(0.0001, 0.18 * scale), t0 + off + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + off + 0.16);
    osc.connect(g).connect(out);
    osc.start(t0 + off);
    osc.stop(t0 + off + 0.17);
  }
  schedulePhoneBody(ctx, out, t0, 135 * jitter, 54 * jitter, tailDur(0.20), 0.38 * scale);
  return { duckDb };
}

export function playTelegraphReleaseCue(
  ctx: AudioContext,
  dest: AudioNode,
  opts: { boss?: boolean; gainScale?: number; pan?: number } = {},
): void {
  const t0 = ctx.currentTime;
  const out = resolvePanDest(ctx, dest, opts.pan);
  const scale = typeof opts.gainScale === 'number' && Number.isFinite(opts.gainScale) ? Math.max(0, opts.gainScale) : 1;
  const f1 = opts.boss ? 554 : 660;
  const f2 = opts.boss ? 830 : 990;
  const peak = (opts.boss ? 0.24 : 0.18) * scale;

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 500;
  hp.connect(out);

  const osc1 = ctx.createOscillator();
  osc1.type = 'triangle';
  osc1.frequency.setValueAtTime(f1, t0);
  const g1 = ctx.createGain();
  g1.gain.setValueAtTime(0.0001, t0);
  g1.gain.linearRampToValueAtTime(Math.max(0.0001, peak), t0 + 0.003);
  g1.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.03);
  osc1.connect(g1).connect(hp);
  osc1.start(t0);
  osc1.stop(t0 + 0.035);

  const osc2 = ctx.createOscillator();
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(f2, t0 + 0.032);
  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.0001, t0 + 0.032);
  g2.gain.linearRampToValueAtTime(Math.max(0.0001, peak * 1.05), t0 + 0.036);
  g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.077);
  osc2.connect(g2).connect(hp);
  osc2.start(t0 + 0.032);
  osc2.stop(t0 + 0.085);
}
