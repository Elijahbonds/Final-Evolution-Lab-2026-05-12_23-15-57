// The WebGPU route with every outside thing faked (quality pass 27): the ask, the allow list, the latch, the probe, the
// engine's start, and above all what is LEFT BEHIND when WebGPU does not hold. No GPU: this proves the route's decisions.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const k = vi.hoisted(() => ({ values: {} as Record<string, number> }));
vi.mock('@/lib/feel-panel/feel', () => ({ feel: (id: string, def: number) => (id in k.values ? k.values[id] : def) }));

import { _resetRoute, lastRouteOutcome, routeAskFrom, routeOutcomeOf, routeWanted, runWebGpuRoute, type RouteDeps } from './engineRoute';
import { LATCH_KEY, _resetRouteCounters, routeCounters, type StorageLike } from './counters';
import { WEBGPU_ROUTE_MODES, routeAllowsMode } from './modeAllow';
import type { GpuAdapterLike, GpuLike } from './gpuProbe';

const DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0';
const adapter = (): GpuAdapterLike => ({
  features: new Set(['texture-compression-bc']),
  limits: { maxTextureDimension2D: 8192, maxSampledTexturesPerShaderStage: 16, maxBindGroups: 4 },
  info: { vendor: 'apple', architecture: 'metal-3', description: 'Apple M2' },
});
function memStore(): StorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return { map, getItem: (x) => map.get(x) ?? null, setItem: (x, v) => { map.set(x, v); }, removeItem: (x) => { map.delete(x); } };
}
class Obs { fns: Array<() => void> = []; add(fn: () => void) { this.fns.push(fn); return fn; } remove(fn: unknown) { this.fns = this.fns.filter((f) => f !== fn); } fire() { for (const f of [...this.fns]) f(); } }

/** A stand-in for the engines on one canvas: counts what is alive, and whether the canvas was taken. */
function world(init: (e: FakeGpu) => Promise<unknown> = async (e) => { e.tookCanvas = true; }) {
  const w = {
    live: new Set<FakeGpu>(), built: 0, features: null as readonly string[] | null, gpuAsks: 0, abandonedLate: null as Promise<unknown> | null,
    gpu: { requestAdapter: async () => { w.gpuAsks++; return adapter(); } } as GpuLike,
    make(features: readonly string[]) { w.built++; w.features = features; const e = new FakeGpu(); w.live.add(e); return { engine: e, init: () => init(e) }; },
    abandon(e: FakeGpu, late: Promise<unknown> | null) { w.live.delete(e); e.disposed = true; w.abandonedLate = late; return { canvasTaken: e.tookCanvas }; },
  };
  return w;
}
class FakeGpu { disposed = false; tookCanvas = false; onContextLostObservable = new Obs(); onEndFrameObservable = new Obs(); }

function deps(w: ReturnType<typeof world>, over: Partial<RouteDeps<FakeGpu>> = {}): RouteDeps<FakeGpu> {
  return {
    modeId: 'threepoint', makeWebGpu: (f) => w.make(f), abandon: (e, late) => w.abandon(e, late),
    search: '', gpu: w.gpu, userAgent: DESKTOP, maxTouchPoints: 0, devHooks: () => false, ownerAllowed: async () => false,
    storage: memStore(), probeTimeoutMs: 50, initTimeoutMs: 50, confirmFrames: 3, log: () => {}, ...over,
  };
}

beforeEach(() => { k.values = {}; _resetRouteCounters(); _resetRoute(); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('is the route wanted at all', () => {
  it('the knob 0 and no ?engine=route: not wanted (createEngine never calls the route)', () => {
    expect(routeWanted('')).toBe(false);
    expect(routeWanted('?playtest=1&engine=webgpu')).toBe(false);
    expect(routeWanted('?engine=webgl')).toBe(false);
  });
  it('the knob, or ?engine=route, wants it', () => {
    expect(routeWanted('?engine=route')).toBe(true);
    expect(routeAskFrom('?a=1&engine=ROUTE')).toBe(true);
    expect(routeAskFrom('?engine=router')).toBe(false);
    k.values['gpu.webgpuRoute'] = 1;
    expect(routeWanted('')).toBe(true);
  });
});

describe('the allow list', () => {
  it('starts with one mode, unproven', () => {
    expect(WEBGPU_ROUTE_MODES.map((m) => m.mode)).toEqual(['threepoint']);
    expect(WEBGPU_ROUTE_MODES.every((m) => m.proof === 'unproven' && m.why.length > 0)).toBe(true);
    expect(routeAllowsMode('threepoint')).toBe(true);
    for (const no of ['onevone', 'dunk', 'city', 'adventure', '', null, undefined]) expect(routeAllowsMode(no)).toBe(false);
  });
  it('is honoured: a mode off the list never reaches the probe or an engine, whoever asks', async () => {
    k.values['gpu.webgpuRoute'] = 1;
    const w = world();
    for (const search of ['', '?engine=route']) {
      const r = await runWebGpuRoute(deps(w, { modeId: 'onevone', search, devHooks: () => true }));
      expect(r.engine).toBeNull();
      expect(r.outcome).toMatchObject({ backend: 'webgl', reason: 'mode-not-allowed', abandoned: false, canvasTaken: false });
    }
    expect(await runWebGpuRoute(deps(w, { modeId: null }))).toMatchObject({ engine: null, outcome: { reason: 'mode-not-allowed' } });
    expect(w.gpuAsks).toBe(0);
    expect(w.built).toBe(0);
    expect(routeCounters().fallbacks).toEqual({ 'mode-not-allowed': 3 });
  });
});

describe('who may ask', () => {
  it('?engine=route from a visitor (not dev, not the owner) is as if nothing was typed: no probe, no engine', async () => {
    const w = world();
    const r = await runWebGpuRoute(deps(w, { search: '?engine=route' }));
    expect(r).toMatchObject({ engine: null, outcome: { reason: 'ask-not-allowed', explicit: true } });
    expect(w.gpuAsks + w.built).toBe(0);
  });
  it('?engine=route on a dev build, or from the owner, runs; the owner is asked only when it is not a dev build', async () => {
    const w = world();
    const owner = vi.fn(async () => true);
    expect((await runWebGpuRoute(deps(w, { search: '?engine=route', devHooks: () => true, ownerAllowed: owner }))).outcome.backend).toBe('webgpu');
    expect(owner).not.toHaveBeenCalled();
    expect((await runWebGpuRoute(deps(w, { search: '?engine=route', ownerAllowed: owner }))).outcome.backend).toBe('webgpu');
    expect(owner).toHaveBeenCalledTimes(1);
  });
  it('the knob needs no ask and no owner check', async () => {
    k.values['gpu.webgpuRoute'] = 1;
    const owner = vi.fn(async () => false);
    const r = await runWebGpuRoute(deps(world(), { ownerAllowed: owner }));
    expect(r.outcome).toMatchObject({ backend: 'webgpu', reason: 'webgpu', explicit: false });
    expect(owner).not.toHaveBeenCalled();
  });
});

describe('WebGPU starts', () => {
  beforeEach(() => { k.values['gpu.webgpuRoute'] = 1; });

  it('one engine, started, asked for the adapter\'s optional features; the outcome is kept for it', async () => {
    const w = world();
    const r = await runWebGpuRoute(deps(w));
    expect(r.engine).toBeInstanceOf(FakeGpu);
    expect(w.live.size).toBe(1);
    expect(w.built).toBe(1);
    expect(w.features).toEqual(['texture-compression-bc']);
    expect(routeOutcomeOf(r.engine)).toBe(r.outcome);
    expect(lastRouteOutcome()).toBe(r.outcome);
    expect(r.outcome.probe?.adapter?.description).toBe('Apple M2');
    expect(r.outcome.detail).toMatch(/WebGPU route on Apple M2/);
    expect(routeCounters()).toMatchObject({ asked: 1, webgpu: 1, abandoned: 0, fallbacks: {} });
  });

  it('the session latch says "trying" until real frames confirm the start, then clears', async () => {
    const w = world(), storage = memStore();
    const r = await runWebGpuRoute(deps(w, { storage }));
    expect(storage.map.get(LATCH_KEY)).toBe('trying');
    r.engine!.onEndFrameObservable.fire(); r.engine!.onEndFrameObservable.fire();
    expect(storage.map.get(LATCH_KEY)).toBe('trying');
    r.engine!.onEndFrameObservable.fire();
    expect(storage.map.has(LATCH_KEY)).toBe(false);
    expect(r.engine!.onEndFrameObservable.fns.length).toBe(0);   // the frame counter took itself off
  });

  it('a device lost later is counted and latches the tab to WebGL for the next load; frames do not clear it', async () => {
    const w = world(), storage = memStore();
    const r = await runWebGpuRoute(deps(w, { storage }));
    r.engine!.onContextLostObservable.fire();
    for (let i = 0; i < 5; i++) r.engine!.onEndFrameObservable.fire();
    expect(storage.map.get(LATCH_KEY)).toBe('bad:device-lost');
    expect(routeCounters().deviceLost).toBe(1);
    const again = await runWebGpuRoute(deps(world(), { storage }));
    expect(again).toMatchObject({ engine: null, outcome: { reason: 'session-latch' } });
  });
});

describe('WebGPU does not hold: exactly nothing is left behind', () => {
  beforeEach(() => { k.values['gpu.webgpuRoute'] = 1; });

  it('the probe says no: no engine was ever built, the canvas is untouched, the latch is not set', async () => {
    const storage = memStore();
    const cases: Array<[Partial<RouteDeps<FakeGpu>>, string]> = [
      [{ gpu: null }, 'no-webgpu'],
      [{ gpu: { requestAdapter: async () => null } }, 'no-adapter'],
      [{ gpu: { requestAdapter: async () => { throw new Error('x'); } } }, 'adapter-threw'],
      [{ gpu: { requestAdapter: async () => ({ ...adapter(), info: { description: 'Google SwiftShader' } }) } }, 'denied-adapter'],
      [{ userAgent: 'Mozilla/5.0 (Linux; Android 14) Mobile', maxTouchPoints: 5 }, 'phone-policy'],
    ];
    for (const [over, probeReason] of cases) {
      const w = world();
      const r = await runWebGpuRoute(deps(w, { storage, ...over }));
      expect(r.engine, probeReason).toBeNull();
      expect(r.outcome, probeReason).toMatchObject({ backend: 'webgl', reason: 'probe', abandoned: false, canvasTaken: false });
      expect(r.outcome.probe?.reason).toBe(probeReason);
      expect(w.built, probeReason).toBe(0);
    }
    expect(storage.map.size).toBe(0);
    expect(routeCounters().fallbacks).toEqual({ 'no-webgpu': 1, 'no-adapter': 1, 'adapter-threw': 1, 'denied-adapter': 1, 'phone-policy': 1 });
  });

  it('a slow adapter: the route answers at the timeout with no engine', async () => {
    vi.useFakeTimers();
    const w = world();
    const p = runWebGpuRoute(deps(w, { gpu: { requestAdapter: () => new Promise(() => {}) }, probeTimeoutMs: 1500 }));
    await vi.advanceTimersByTimeAsync(1500);
    const r = await p;
    expect(r.outcome.probe?.reason).toBe('adapter-timeout');
    expect(w.built).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('the phone switch, or an explicit ask on the device, lets a phone through the policy', async () => {
    const phone = { userAgent: 'Mozilla/5.0 (Linux; Android 14) Mobile', maxTouchPoints: 5 };
    k.values['gpu.webgpuPhones'] = 1;
    expect((await runWebGpuRoute(deps(world(), phone))).outcome.backend).toBe('webgpu');
    k.values['gpu.webgpuPhones'] = 0;
    expect((await runWebGpuRoute(deps(world(), { ...phone, search: '?engine=route' }))).outcome.backend).toBe('webgpu');
  });

  it('the engine fails to start: it is disposed BEFORE the answer, no engine is returned, zero are alive, the tab is latched', async () => {
    const w = world(async () => { throw new Error('no device'); });
    const storage = memStore();
    const r = await runWebGpuRoute(deps(w, { storage }));
    expect(r.engine).toBeNull();
    expect(w.built).toBe(1);
    expect(w.live.size).toBe(0);   // the caller now makes ONE WebGL engine: one engine in all
    expect(r.outcome).toMatchObject({ backend: 'webgl', reason: 'init-threw', abandoned: true, canvasTaken: false });
    expect(r.outcome.detail).toMatch(/failed to start \(no device\)/);
    expect(w.abandonedLate).toBeNull();
    expect(storage.map.get(LATCH_KEY)).toBe('bad:init-threw');
    expect(routeCounters()).toMatchObject({ webgpu: 0, abandoned: 1, fallbacks: { 'init-threw': 1 } });
  });

  it('init throws on the call itself, or the engine cannot even be built: the same clean no', async () => {
    const w = world();
    const sync = await runWebGpuRoute(deps(w, { makeWebGpu: (f) => { const m = w.make(f); return { engine: m.engine, init: () => { throw new Error('sync'); } }; } }));
    expect(sync.outcome).toMatchObject({ reason: 'init-threw', abandoned: true });
    expect(w.live.size).toBe(0);
    const built = await runWebGpuRoute(deps(world(), { makeWebGpu: () => { throw new Error('ctor'); } }));
    expect(built).toMatchObject({ engine: null, outcome: { reason: 'construct-threw', abandoned: false } });
  });

  it('the engine is slow to start: at the timeout it is disposed, the still-running start is handed over for clean-up, no engine is returned', async () => {
    vi.useFakeTimers();
    let finish!: () => void;
    const w = world((e) => new Promise<void>((res) => { finish = () => { e.tookCanvas = true; res(); }; }));
    const p = runWebGpuRoute(deps(w, { initTimeoutMs: 6000 }));
    await vi.advanceTimersByTimeAsync(5999);
    expect(w.live.size).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    const r = await p;
    expect(r.engine).toBeNull();
    expect(w.live.size).toBe(0);
    expect(r.outcome).toMatchObject({ reason: 'init-timeout', abandoned: true, canvasTaken: false });
    expect(r.outcome.detail).toMatch(/6000 ms/);
    expect(w.abandonedLate).toBeInstanceOf(Promise);   // abandon.ts destroys the device if it ever arrives
    finish();
    await Promise.resolve();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('a failure AFTER the canvas was taken is reported as such (WebGL cannot use that canvas: the page needs a reload, which the latch makes WebGL)', async () => {
    const w = world(async (e) => { e.tookCanvas = true; throw new Error('swap chain'); });
    const storage = memStore();
    const r = await runWebGpuRoute(deps(w, { storage }));
    expect(r.outcome).toMatchObject({ reason: 'init-threw', canvasTaken: true });
    expect(r.outcome.detail).toMatch(/reload the page/);
    expect(w.live.size).toBe(0);
    expect((await runWebGpuRoute(deps(world(), { storage }))).outcome.reason).toBe('session-latch');
  });
});

describe('the session latch', () => {
  beforeEach(() => { k.values['gpu.webgpuRoute'] = 1; });

  it('a tab that finds "trying" (the last start never confirmed: a crash, a hang) stays on WebGL without touching the GPU', async () => {
    const storage = memStore();
    storage.setItem(LATCH_KEY, 'trying');
    const w = world();
    const r = await runWebGpuRoute(deps(w, { storage }));
    expect(r).toMatchObject({ engine: null, outcome: { reason: 'session-latch' } });
    expect(w.gpuAsks + w.built).toBe(0);
  });
  it('an explicit ask clears it (a person saying: try again on this device)', async () => {
    const storage = memStore();
    storage.setItem(LATCH_KEY, 'bad:init-threw');
    const r = await runWebGpuRoute(deps(world(), { storage, search: '?engine=route', devHooks: () => true }));
    expect(r.outcome.backend).toBe('webgpu');
  });
  it('storage that throws (a private window) never breaks the route', async () => {
    const bad: StorageLike = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
    expect((await runWebGpuRoute(deps(world(), { storage: bad }))).outcome.backend).toBe('webgpu');
  });
});

describe('the counters are local', () => {
  it('nothing in the route\'s files reaches the network', async () => {
    const { readFileSync, readdirSync } = await import('node:fs');
    const dir = 'lib/babylon/core/webgpuRoute';
    for (const f of readdirSync(dir)) {
      if (!f.endsWith('.ts') || f.endsWith('.test.ts')) continue;
      const src = readFileSync(`${dir}/${f}`, 'utf8').replace(/\/\/.*$/gm, '');
      expect(src, f).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|\/api\//);
    }
  });
});
