/**
 * Shared procedural WebAudio synthesis helpers for FEL Quality Phase 6 (#31–#36).
 * 100% in-house TypeScript / WebAudio — zero binary audio files or external URLs.
 */

export function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function dbToGain(db: number): number {
  if (!Number.isFinite(db)) return 1;
  return Math.pow(10, db / 20);
}

/**
 * Anti-repeat variation selector: guaranteed to return an index in [0, count - 1]
 * with result !== prev whenever count > 1.
 */
export function nextVariation(prev: number, count: number, rand: () => number = Math.random): number {
  if (count <= 1) return 0;
  const r = clamp01(rand());
  const raw = Math.min(count - 1, Math.floor(r * count));
  if (prev < 0 || prev >= count) return raw;
  if (raw !== prev) return raw;
  return (prev + 1 + Math.floor(clamp01(rand()) * (count - 1))) % count;
}

const noiseCache = new WeakMap<AudioContext, Map<string, AudioBuffer>>();

/**
 * Deterministic procedural noise buffer, cached per (AudioContext, color, length)
 * to avoid per-hit allocations.
 */
export function createNoiseBuffer(
  ctx: AudioContext,
  seconds: number,
  color: 'white' | 'pink' | 'brown' = 'white',
  seed = 1337,
): AudioBuffer {
  const sr = ctx.sampleRate || 44100;
  const samples = Math.max(64, Math.ceil(sr * Math.max(0.02, seconds)));
  const key = `${color}:${samples}:${seed}`;
  let map = noiseCache.get(ctx);
  if (!map) {
    map = new Map();
    noiseCache.set(ctx, map);
  }
  const cached = map.get(key);
  if (cached) return cached;

  const buf = ctx.createBuffer(1, samples, sr);
  const data = buf.getChannelData(0);
  let s = (seed >>> 0) || 1;
  let b0 = 0, b1 = 0, b2 = 0, last = 0;
  for (let i = 0; i < samples; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const white = (s / 4294967296) * 2 - 1;
    if (color === 'brown') {
      last = (last + 0.02 * white) / 1.02;
      data[i] = Math.max(-1, Math.min(1, last * 3.2));
    } else if (color === 'pink') {
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.1848) * 0.22));
    } else {
      data[i] = white;
    }
  }
  map.set(key, buf);
  return buf;
}

/**
 * Optional stereo pan routing helper that degrades cleanly when StereoPannerNode
 * is unavailable (e.g. older engines or minimal FakeAudioContext).
 */
export function resolvePanDest(ctx: AudioContext, dest: AudioNode, pan?: number): AudioNode {
  if (typeof pan !== 'number' || !Number.isFinite(pan) || Math.abs(pan) < 1e-3) return dest;
  const clamped = Math.max(-1, Math.min(1, pan));
  const anyCtx = ctx as unknown as { createStereoPanner?: () => StereoPannerNode };
  if (typeof anyCtx.createStereoPanner === 'function') {
    const p = anyCtx.createStereoPanner();
    p.pan.value = clamped;
    p.connect(dest);
    return p;
  }
  return dest;
}

/**
 * Synthesizes the 120–300 Hz phone-speaker translation harmonic (sine + gentle
 * 2nd-harmonic triangle at -9 dB) so low impacts survive the phone preset's
 * masterHpHz: 120 high-pass filter.
 */
export function schedulePhoneBody(
  ctx: AudioContext,
  dest: AudioNode,
  t0: number,
  freqStartHz: number,
  freqEndHz: number,
  durSec: number,
  peakGain: number,
): void {
  const safeDur = Math.max(0.015, Number.isFinite(durSec) ? durSec : 0.08);
  const safeGain = Math.max(0.0001, Number.isFinite(peakGain) ? peakGain : 0.2);
  const fStart = Math.max(40, Number.isFinite(freqStartHz) ? freqStartHz : 170);
  const fEnd = Math.max(30, Number.isFinite(freqEndHz) ? freqEndHz : 85);

  const osc1 = ctx.createOscillator();
  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(fStart, t0);
  osc1.frequency.exponentialRampToValueAtTime(fEnd, t0 + safeDur);
  const g1 = ctx.createGain();
  g1.gain.setValueAtTime(0.0001, t0);
  g1.gain.linearRampToValueAtTime(safeGain, t0 + 0.002);
  g1.gain.exponentialRampToValueAtTime(0.0001, t0 + safeDur);
  osc1.connect(g1).connect(dest);
  osc1.start(t0);
  osc1.stop(t0 + safeDur + 0.01);

  // 2nd harmonic in 120–300 Hz phone-speaker translation band at -9 dB
  const phoneStart = Math.min(300, Math.max(120, fStart * 1.45));
  const phoneEnd = Math.min(280, Math.max(120, fEnd * 1.55));
  const osc2 = ctx.createOscillator();
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(phoneStart, t0);
  osc2.frequency.exponentialRampToValueAtTime(phoneEnd, t0 + safeDur * 0.85);
  const g2 = ctx.createGain();
  const h2Gain = Math.max(0.0001, safeGain * dbToGain(-9));
  g2.gain.setValueAtTime(0.0001, t0);
  g2.gain.linearRampToValueAtTime(h2Gain, t0 + 0.002);
  g2.gain.exponentialRampToValueAtTime(0.0001, t0 + safeDur * 0.85);
  osc2.connect(g2).connect(dest);
  osc2.start(t0);
  osc2.stop(t0 + safeDur + 0.01);
}
