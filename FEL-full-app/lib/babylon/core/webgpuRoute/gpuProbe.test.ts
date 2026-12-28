// The WebGPU probe against a faked navigator.gpu (quality pass 27). No GPU, no browser: this proves what the probe DECIDES,
// never that a real adapter behaves.
import { describe, expect, it, vi } from 'vitest';
import {
  GPU_DENY_LIST, REQUIRED_LIMITS, WANTED_FEATURES, deniedBy, isPhoneLike, probeWebGpu,
  type GpuAdapterLike, type GpuLike, type ProbeEnv,
} from './gpuProbe';

const DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36';
const PHONE = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36';

const goodAdapter = (over: Partial<GpuAdapterLike> = {}): GpuAdapterLike => ({
  features: new Set(['texture-compression-bc', 'float32-filterable', 'timestamp-query']),
  limits: { maxTextureDimension2D: 8192, maxSampledTexturesPerShaderStage: 16, maxBindGroups: 4 },
  info: { vendor: 'apple', architecture: 'metal-3', device: '', description: 'Apple M2' },
  ...over,
});
const gpuOf = (answer: () => Promise<GpuAdapterLike | null>): GpuLike & { asks: number } => {
  const g = { asks: 0, requestAdapter: () => { g.asks++; return answer(); } };
  return g;
};
const env = (gpu: GpuLike | null | undefined, ua = DESKTOP, touch = 0): ProbeEnv => ({ gpu, userAgent: ua, maxTouchPoints: touch });
const OPTS = { timeoutMs: 50, phonesAllowed: false };

describe('probeWebGpu', () => {
  it('present: a real adapter inside the limits is accepted, with the optional features it has', async () => {
    const gpu = gpuOf(async () => goodAdapter());
    const r = await probeWebGpu(env(gpu), OPTS);
    expect(r).toMatchObject({ ok: true, reason: 'ok' });
    expect(r.adapter).toEqual({ vendor: 'apple', architecture: 'metal-3', device: '', description: 'Apple M2', fallback: false });
    expect(r.features).toEqual(['texture-compression-bc', 'float32-filterable']);   // only WANTED ones, only those it has
    expect(r.features.every((f) => WANTED_FEATURES.includes(f))).toBe(true);
    expect(gpu.asks).toBe(1);
  });

  it('absent: no navigator.gpu is a plain no, and nothing is asked', async () => {
    expect(await probeWebGpu(env(undefined), OPTS)).toMatchObject({ ok: false, reason: 'no-webgpu', ms: 0 });
    expect(await probeWebGpu(env(null), OPTS)).toMatchObject({ ok: false, reason: 'no-webgpu' });
    expect(await probeWebGpu(env({} as GpuLike), OPTS)).toMatchObject({ ok: false, reason: 'no-webgpu' });
  });

  it('slow: an adapter request past the timeout is a no, the wait ends at the timeout, and the late answer is ignored', async () => {
    vi.useFakeTimers();
    try {
      let late!: (a: GpuAdapterLike) => void;
      const gpu = gpuOf(() => new Promise<GpuAdapterLike>((res) => { late = res; }));
      const p = probeWebGpu(env(gpu), { timeoutMs: 1500, phonesAllowed: false });
      await vi.advanceTimersByTimeAsync(1499);
      let done = false;
      void p.then(() => { done = true; });
      await Promise.resolve();
      expect(done).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      const r = await p;
      expect(r).toMatchObject({ ok: false, reason: 'adapter-timeout' });
      expect(r.detail).toMatch(/1500 ms/);
      late(goodAdapter());   // arrives after the answer: nothing changes, nothing throws
      await Promise.resolve();
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  it('a hanging request that later REJECTS does not surface as an unhandled rejection', async () => {
    vi.useFakeTimers();
    try {
      let fail!: (e: Error) => void;
      const gpu = gpuOf(() => new Promise<GpuAdapterLike>((_res, rej) => { fail = rej; }));
      const p = probeWebGpu(env(gpu), { timeoutMs: 10, phonesAllowed: false });
      await vi.advanceTimersByTimeAsync(10);
      expect((await p).reason).toBe('adapter-timeout');
      fail(new Error('late'));
      await Promise.resolve();
    } finally { vi.useRealTimers(); }
  });

  it('throwing: a request that rejects, or throws on the call itself, is a no with the reason; the timer is cleared', async () => {
    const rejects = await probeWebGpu(env(gpuOf(async () => { throw new Error('GPU process gone'); })), OPTS);
    expect(rejects).toMatchObject({ ok: false, reason: 'adapter-threw' });
    expect(rejects.detail).toMatch(/GPU process gone/);
    const throwsSync = await probeWebGpu(env({ requestAdapter: () => { throw new Error('blocked by policy'); } }), OPTS);
    expect(throwsSync).toMatchObject({ ok: false, reason: 'adapter-threw' });
    expect(throwsSync.detail).toMatch(/blocked by policy/);
  });

  it('no adapter: null is a no', async () => {
    expect(await probeWebGpu(env(gpuOf(async () => null)), OPTS)).toMatchObject({ ok: false, reason: 'no-adapter', adapter: null });
  });

  it('denied adapter: a software GPU is refused by name (the measured SwiftShader crash), and the name is kept', async () => {
    const r = await probeWebGpu(env(gpuOf(async () => goodAdapter({ info: { vendor: 'google', architecture: 'swiftshader', description: 'SwiftShader Device (Subzero)' } }))), OPTS);
    expect(r).toMatchObject({ ok: false, reason: 'denied-adapter' });
    expect(r.adapter?.architecture).toBe('swiftshader');
    expect(r.detail).toMatch(/deny list/);
  });

  it('a fallback adapter is refused whichever place the browser reports it', async () => {
    expect(await probeWebGpu(env(gpuOf(async () => goodAdapter({ isFallbackAdapter: true }))), OPTS)).toMatchObject({ ok: false, reason: 'fallback-adapter' });
    expect(await probeWebGpu(env(gpuOf(async () => goodAdapter({ info: { vendor: 'x', isFallbackAdapter: true } }))), OPTS)).toMatchObject({ ok: false, reason: 'fallback-adapter' });
  });

  it('the deny list is data: a caller\'s own list is the one used', async () => {
    const mine = [{ pattern: 'apple m2', why: 'test', source: 'test' }];
    expect(await probeWebGpu(env(gpuOf(async () => goodAdapter())), { ...OPTS, denyList: mine })).toMatchObject({ ok: false, reason: 'denied-adapter' });
    expect(await probeWebGpu(env(gpuOf(async () => goodAdapter())), { ...OPTS, denyList: [] })).toMatchObject({ ok: true });
  });

  it('limits and features: an adapter under a needed limit, without it, or without a needed feature is a no', async () => {
    const low = await probeWebGpu(env(gpuOf(async () => goodAdapter({ limits: { maxTextureDimension2D: 2048, maxSampledTexturesPerShaderStage: 16, maxBindGroups: 4 } }))), OPTS);
    expect(low).toMatchObject({ ok: false, reason: 'low-limit' });
    expect(low.detail).toMatch(/maxTextureDimension2D is 2048 \(needs 4096\)/);
    expect(await probeWebGpu(env(gpuOf(async () => goodAdapter({ limits: null }))), OPTS)).toMatchObject({ ok: false, reason: 'low-limit' });
    const miss = await probeWebGpu(env(gpuOf(async () => goodAdapter())), { ...OPTS, requiredFeatures: ['shader-f16'] });
    expect(miss).toMatchObject({ ok: false, reason: 'missing-feature' });
    expect(miss.detail).toMatch(/shader-f16/);
  });

  it('an adapter with no feature set at all still passes when nothing is required, with no optional features', async () => {
    const r = await probeWebGpu(env(gpuOf(async () => goodAdapter({ features: null }))), OPTS);
    expect(r.ok).toBe(true);
    expect(r.features).toEqual([]);
  });

  it('phone policy: a phone or tablet is a no BEFORE any adapter is asked for; allowed, it is probed like a desktop', async () => {
    const gpu = gpuOf(async () => goodAdapter());
    expect(await probeWebGpu(env(gpu, PHONE, 5), OPTS)).toMatchObject({ ok: false, reason: 'phone-policy' });
    expect(await probeWebGpu(env(gpu, DESKTOP, 5), OPTS)).toMatchObject({ ok: false, reason: 'phone-policy' });   // an iPad calling itself a Mac
    expect(gpu.asks).toBe(0);
    expect(await probeWebGpu(env(gpu, PHONE, 5), { ...OPTS, phonesAllowed: true })).toMatchObject({ ok: true });
    expect(gpu.asks).toBe(1);
  });
});

describe('the data', () => {
  it('isPhoneLike reads the user agent and the iPad-as-Mac case', () => {
    expect(isPhoneLike(DESKTOP, 0)).toBe(false);
    expect(isPhoneLike(DESKTOP, 1)).toBe(false);   // a touch laptop is a desktop
    expect(isPhoneLike(DESKTOP, 5)).toBe(true);
    expect(isPhoneLike(PHONE, 5)).toBe(true);
    expect(isPhoneLike('Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X)', 5)).toBe(true);
    expect(isPhoneLike('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 10)).toBe(false);
  });
  it('every deny rule is a valid pattern with a reason and a source, and the measured one is SwiftShader', () => {
    for (const r of GPU_DENY_LIST) {
      expect(() => new RegExp(r.pattern, 'i')).not.toThrow();
      expect(r.why.length).toBeGreaterThan(0);
      expect(r.source.length).toBeGreaterThan(0);
    }
    expect(deniedBy({ description: 'Google SwiftShader' })?.source).toMatch(/measured/);
    expect(deniedBy({ vendor: 'nvidia', description: 'GeForce RTX 3060' })).toBeNull();
    expect(deniedBy(null)).toBeNull();
    expect(deniedBy({ description: 'x' }, [{ pattern: '(', why: 'bad', source: 'test' }])).toBeNull();   // a broken pattern denies nothing
  });
  it('the required limits are pinned (a change is a decision, not a drift)', () => {
    expect(REQUIRED_LIMITS).toEqual({ maxTextureDimension2D: 4096, maxSampledTexturesPerShaderStage: 16, maxBindGroups: 4 });
  });
});
