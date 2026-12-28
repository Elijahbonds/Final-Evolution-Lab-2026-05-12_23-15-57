// webgpuRoute/gpuProbe — CAN THIS DEVICE RUN THE WEBGPU ROUTE? (quality pass 27, audit Phase 16)
//
// Asked BEFORE any engine is made and without touching the game's canvas: navigator.gpu, one adapter request held to a
// timeout, the adapter's name against a deny list, the features and limits the game needs, and the phone policy. A "no" here
// costs nothing to undo: no WebGPU engine was ever built, so the page makes its WebGL engine exactly as it always has.
//
// Pure apart from the adapter request it is handed: no Babylon, no DOM. Unit-tested with a faked navigator.gpu.
//
// What is sourced and what is a guess:
//   - the software-adapter rule is SOURCED: docs/PHONE-PERF-CHECK.md (2026-11-12) measured Babylon's WebGPU engine on Google
//     SwiftShader: it starts, the device is lost within about a second, and the tab crashes;
//   - every other deny entry, every limit and the phone policy are `assumption:` until a real device says otherwise.

export interface GpuAdapterInfoLike { vendor?: string; architecture?: string; device?: string; description?: string; isFallbackAdapter?: boolean }
export interface GpuAdapterLike {
  features?: { has(name: string): boolean } | null;
  limits?: Record<string, number> | null;
  info?: GpuAdapterInfoLike | null;
  isFallbackAdapter?: boolean;
}
export interface GpuLike { requestAdapter(options?: unknown): Promise<GpuAdapterLike | null> }

export type ProbeReason =
  | 'ok'
  /** The browser has no navigator.gpu. */
  | 'no-webgpu'
  /** A phone or tablet, and the phone switch is off. */
  | 'phone-policy'
  | 'adapter-timeout'
  | 'adapter-threw'
  /** requestAdapter answered null. */
  | 'no-adapter'
  /** A software adapter (the browser's fallback). */
  | 'fallback-adapter'
  /** The adapter's name is on the deny list. */
  | 'denied-adapter'
  | 'missing-feature'
  | 'low-limit';

export interface ProbeResult {
  ok: boolean;
  reason: ProbeReason;
  /** One plain line for the console, the badge and the proof record. */
  detail: string;
  adapter: { vendor: string; architecture: string; device: string; description: string; fallback: boolean } | null;
  /** The optional features this adapter has, to ask the device for (WANTED_FEATURES ∩ the adapter's). */
  features: string[];
  /** How long the adapter request took (ms); 0 when none was made. */
  ms: number;
}

/** One deny rule: a case-insensitive pattern tried against "vendor architecture device description". */
export interface DenyRule { pattern: string; why: string; source: string }

/**
 * THE DENY LIST, as data. Add a line when a real device misbehaves; never remove one without a measurement.
 * The patterns are regular expressions, case ignored.
 */
export const GPU_DENY_LIST: readonly DenyRule[] = [
  { pattern: 'swiftshader', why: 'a software GPU: the device is lost within a second and the tab crashes', source: 'docs/PHONE-PERF-CHECK.md 2026-11-12 (measured)' },
  { pattern: 'llvmpipe|lavapipe|softpipe', why: 'a software GPU', source: 'assumption: the same class as SwiftShader, never measured' },
  { pattern: 'microsoft basic render', why: 'a software GPU (the Windows fallback driver)', source: 'assumption: the same class as SwiftShader, never measured' },
];

/** Features the route cannot run without. Empty: Babylon 9.23's WebGPU engine asks for none by default (webgpuEngine.pure.js initAsync). */
export const REQUIRED_FEATURES: readonly string[] = [];

/**
 * Features asked for when the adapter has them. Without these on the DEVICE, Babylon reports no compressed-texture support
 * (webgpuEngine.pure.js `_initializeLimits`: astc / s3tc / etc2 / bptc read the device's enabled features) and the KTX2
 * textures are transcoded to plain RGBA: several times the texture memory of the WebGL path. float32-filterable is what
 * `textureFloatLinearFiltering` reads.
 */
export const WANTED_FEATURES: readonly string[] = ['texture-compression-bc', 'texture-compression-etc2', 'texture-compression-astc', 'float32-filterable'];

/**
 * assumption: the least an adapter must offer, for three values the game leans on (a 4096 shadow or atlas texture, 16
 * sampled textures in a PBR fragment stage, 4 bind groups). Each is at or under the WebGPU specification's default limit
 * as the agent remembers it (8192 / 16 / 4; not re-read here), so an adapter under them is a compatibility-mode or broken
 * one. Not tuned on any device.
 */
export const REQUIRED_LIMITS: Readonly<Record<string, number>> = {
  maxTextureDimension2D: 4096,
  maxSampledTexturesPerShaderStage: 16,
  maxBindGroups: 4,
};

/** Pure: a phone or a tablet (the tier rule's own signals: a touch screen with a mobile user agent, or an iPad calling itself a Mac). */
export function isPhoneLike(userAgent: string, maxTouchPoints: number): boolean {
  if (/iPhone|iPad|iPod|Android|Mobile/i.test(userAgent)) return true;
  return /Macintosh/.test(userAgent) && maxTouchPoints > 1;
}

/** Pure: the first deny rule this adapter matches, or null. */
export function deniedBy(info: GpuAdapterInfoLike | null | undefined, list: readonly DenyRule[] = GPU_DENY_LIST): DenyRule | null {
  const name = [info?.vendor, info?.architecture, info?.device, info?.description].filter(Boolean).join(' ');
  if (!name) return null;
  for (const r of list) {
    try { if (new RegExp(r.pattern, 'i').test(name)) return r; } catch { /* a bad pattern denies nothing */ }
  }
  return null;
}

export interface ProbeEnv {
  /** navigator.gpu, or undefined. */
  gpu: GpuLike | null | undefined;
  userAgent: string;
  maxTouchPoints: number;
}

export interface ProbeOptions {
  timeoutMs: number;
  /** The phone switch, or an explicit ask on this device. */
  phonesAllowed: boolean;
  denyList?: readonly DenyRule[];
  requiredFeatures?: readonly string[];
  requiredLimits?: Readonly<Record<string, number>>;
  wantedFeatures?: readonly string[];
  now?: () => number;
}

const no = (reason: ProbeReason, detail: string, ms = 0, adapter: ProbeResult['adapter'] = null): ProbeResult => ({ ok: false, reason, detail, adapter, features: [], ms });

/** Ask once. Never throws, never waits past the timeout, never touches a canvas. */
export async function probeWebGpu(env: ProbeEnv, o: ProbeOptions): Promise<ProbeResult> {
  const now = o.now ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
  if (!env.gpu || typeof env.gpu.requestAdapter !== 'function') return no('no-webgpu', 'this browser has no WebGPU');
  // the policy first: a phone that is not allowed never even asks for an adapter
  if (!o.phonesAllowed && isPhoneLike(env.userAgent, env.maxTouchPoints)) return no('phone-policy', 'phones and tablets stay on WebGL (gpu.webgpuPhones is 0)');

  const t0 = now();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let adapter: GpuAdapterLike | null = null;
  try {
    const TIMED_OUT = Symbol('timeout');
    const ask = Promise.resolve().then(() => env.gpu!.requestAdapter());
    ask.catch(() => { /* a late rejection after the timeout is nobody's problem */ });
    const got = await Promise.race<GpuAdapterLike | null | typeof TIMED_OUT>([
      ask,
      new Promise<typeof TIMED_OUT>((res) => { timer = setTimeout(() => res(TIMED_OUT), Math.max(0, o.timeoutMs)); }),
    ]);
    if (got === TIMED_OUT) return no('adapter-timeout', `the adapter request took longer than ${Math.round(o.timeoutMs)} ms`, now() - t0);
    adapter = got;
  } catch (e) {
    return no('adapter-threw', `the adapter request failed (${String((e as Error)?.message ?? e).slice(0, 80)})`, now() - t0);
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
  const ms = now() - t0;
  if (!adapter) return no('no-adapter', 'this device gave no WebGPU adapter', ms);

  const info = adapter.info ?? null;
  const fallback = adapter.isFallbackAdapter === true || info?.isFallbackAdapter === true;
  const named = { vendor: info?.vendor ?? '', architecture: info?.architecture ?? '', device: info?.device ?? '', description: info?.description ?? '', fallback };
  if (fallback) return no('fallback-adapter', 'the only adapter is the browser\'s software fallback', ms, named);
  const rule = deniedBy(info, o.denyList);
  if (rule) return no('denied-adapter', `this GPU is on the deny list: ${rule.why}`, ms, named);

  const has = (f: string) => { try { return adapter!.features?.has(f) === true; } catch { return false; } };
  const missing = (o.requiredFeatures ?? REQUIRED_FEATURES).filter((f) => !has(f));
  if (missing.length) return no('missing-feature', `the adapter lacks ${missing.join(', ')}`, ms, named);
  const limits = o.requiredLimits ?? REQUIRED_LIMITS;
  for (const k of Object.keys(limits)) {
    const v = adapter.limits?.[k];
    if (!(typeof v === 'number' && v >= limits[k])) return no('low-limit', `the adapter's ${k} is ${typeof v === 'number' ? v : 'unknown'} (needs ${limits[k]})`, ms, named);
  }
  return { ok: true, reason: 'ok', detail: 'WebGPU adapter accepted', adapter: named, features: (o.wantedFeatures ?? WANTED_FEATURES).filter(has), ms };
}
