// createEngine with the WebGPU route wired in (quality pass 27). Babylon is faked the way createEngine.test.ts fakes it, plus
// a count of every engine built and still alive. Two things are held here:
//   SWITCH-OFF IDENTITY: with gpu.webgpuRoute 0 and no ?engine=route, createEngine does exactly what it did before the route
//     existed: the same WebGL engine with the same options, no adapter request, no owner check, no latch, nothing counted.
//   ONE ENGINE: whatever WebGPU does (works, fails, hangs), exactly one engine is alive on the canvas afterwards.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  knobs: {} as Record<string, number>,
  dev: false,
  owner: false,
  ownerAsked: 0,
  initThrows: false,
  initHangs: false,
  live: new Set<object>(),
  built: [] as Array<{ kind: string; opts: Record<string, unknown> }>,
}));

vi.mock('@/lib/feel-panel/feel', () => ({ feel: (id: string, def: number) => (id in h.knobs ? h.knobs[id] : def), getFeelState: () => ({ userAllowed: false }) }));
vi.mock('@/lib/agentRunHooks', () => ({ devOrAgentHooks: () => h.dev }));
vi.mock('../ownerTools', () => ({ ownerToolsAllowed: async () => { h.ownerAsked++; return h.owner; } }));
vi.mock('../canvasA11y', () => ({ quietCanvas: () => {} }));
vi.mock('@babylonjs/core', () => {
  const Instances: object[] = [];
  class Engine {
    webGLVersion = 2;
    constructor(public canvas: unknown, public aa: boolean, public opts: Record<string, unknown>) { h.live.add(this); h.built.push({ kind: 'webgl', opts }); }
  }
  class WebGPUEngine {
    static get IsSupportedAsync() { return Promise.resolve(true); }
    isWebGPU = true;
    _context: unknown = null;
    onContextLostObservable = { add() {} };
    onEndFrameObservable = { add() {}, remove() {} };
    constructor(public canvas: unknown, public opts: Record<string, unknown>) { h.live.add(this); Instances.push(this); h.built.push({ kind: 'webgpu', opts }); }
    async initAsync() {
      if (h.initHangs) return new Promise(() => {});
      if (h.initThrows) throw new Error('no device');
    }
    dispose() { h.live.delete(this); const i = Instances.indexOf(this); if (i >= 0) Instances.splice(i, 1); }
  }
  return { Engine, WebGPUEngine, EngineStore: { Instances } };
});

import { createEngine, engineChoice } from '../createEngine';
import { LATCH_KEY, _resetRouteCounters, routeCounters } from './counters';
import { _resetRoute, lastRouteOutcome, routeOutcomeOf } from './engineRoute';

const canvas = {} as HTMLCanvasElement;
const WEBGL_OPTS = { adaptToDeviceRatio: true, antialias: true, loseContextOnDispose: true };
let adapterAsks = 0;
let session: Map<string, string>;

function page(search: string, o: { gpu?: boolean; ua?: string; touch?: number } = {}) {
  vi.stubGlobal('window', { location: { search } });
  const gpu = o.gpu === false ? undefined : {
    requestAdapter: async () => {
      adapterAsks++;
      return { features: new Set(['texture-compression-bc']), limits: { maxTextureDimension2D: 8192, maxSampledTexturesPerShaderStage: 16, maxBindGroups: 4 }, info: { vendor: 'apple', architecture: 'metal-3', description: 'Apple M2' } };
    },
  };
  vi.stubGlobal('navigator', { gpu, userAgent: o.ua ?? 'Mozilla/5.0 (Macintosh) Chrome/131.0', maxTouchPoints: o.touch ?? 0 });
}

beforeEach(() => {
  Object.assign(h, { knobs: {}, dev: false, owner: false, ownerAsked: 0, initThrows: false, initHangs: false, built: [] });
  h.live.clear();
  adapterAsks = 0;
  session = new Map();
  vi.stubGlobal('sessionStorage', { getItem: (x: string) => session.get(x) ?? null, setItem: (x: string, v: string) => { session.set(x, v); }, removeItem: (x: string) => { session.delete(x); } });
  _resetRouteCounters(); _resetRoute();
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('switch-off identity (gpu.webgpuRoute 0, no ?engine=route)', () => {
  it('an allowed mode on a WebGPU-capable desktop gets the WebGL engine exactly as before, and the route never ran', async () => {
    page('?playtest=1');
    const e = await createEngine(canvas, { modeId: 'threepoint' });
    expect(h.built).toEqual([{ kind: 'webgl', opts: WEBGL_OPTS }]);
    expect(engineChoice(e)).toEqual({ backend: 'webgl2', asked: null, note: 'default' });   // the very record createEngine.test.ts pins
    expect(adapterAsks).toBe(0);
    expect(h.ownerAsked).toBe(0);
    expect(session.size).toBe(0);
    expect(routeCounters()).toEqual({ asked: 0, webgpu: 0, fallbacks: {}, abandoned: 0, deviceLost: 0, glslBlocked: {} });
    expect(lastRouteOutcome()).toBeNull();
    expect(routeOutcomeOf(e)).toBeNull();
  });
  it('with or without the mode hint the result is the same (the old one-argument call still works)', async () => {
    page('');
    const a = await createEngine(canvas);
    const b = await createEngine(canvas, { modeId: 'threepoint' });
    expect(engineChoice(a)).toEqual(engineChoice(b));
    expect(h.built.map((x) => x.kind)).toEqual(['webgl', 'webgl']);
  });
  it('the phone, badge and timeout knobs alone do nothing', async () => {
    Object.assign(h.knobs, { 'gpu.webgpuPhones': 1, 'gpu.webgpuBadge': 1, 'gpu.probeTimeoutMs': 250, 'gpu.initTimeoutMs': 1000 });
    page('');
    const e = await createEngine(canvas, { modeId: 'threepoint' });
    expect(engineChoice(e)).toEqual({ backend: 'webgl2', asked: null, note: 'default' });
    expect(adapterAsks).toBe(0);
  });
});

describe('the route on (gpu.webgpuRoute 1)', () => {
  beforeEach(() => { h.knobs['gpu.webgpuRoute'] = 1; });

  it('an allowed mode on an accepted adapter gets ONE WebGPU engine: no translator fetch, the adapter\'s optional features asked for', async () => {
    page('');
    const e = await createEngine(canvas, { modeId: 'threepoint' });
    expect(h.built.map((x) => x.kind)).toEqual(['webgpu']);
    expect(h.live.size).toBe(1);
    expect(engineChoice(e)).toMatchObject({ backend: 'webgpu', asked: 'route' });
    expect(engineChoice(e)?.note).toMatch(/WebGPU route on Apple M2/);
    const opts = h.built[0].opts as { glslangOptions: { glslang: { then: unknown } }; deviceDescriptor: { requiredFeatures: string[] } };
    expect(typeof opts.glslangOptions.glslang.then).toBe('function');
    expect(opts.deviceDescriptor.requiredFeatures).toEqual(['texture-compression-bc']);
    expect(opts).toMatchObject({ adaptToDeviceRatio: true, antialias: true });
    expect(routeOutcomeOf(e)?.backend).toBe('webgpu');
  });

  it('the allow list is honoured: another mode, or no mode, is plain WebGL with the same options and no adapter request', async () => {
    page('');
    for (const hint of [{ modeId: 'onevone' }, { modeId: 'city' }, undefined]) {
      const e = await createEngine(canvas, hint);
      expect(engineChoice(e)).toMatchObject({ backend: 'webgl2', asked: 'route' });
      expect(engineChoice(e)?.note).toMatch(/not on the WebGPU allow list/);
      expect(routeOutcomeOf(e)?.reason).toBe('mode-not-allowed');
    }
    expect(h.built).toEqual([{ kind: 'webgl', opts: WEBGL_OPTS }, { kind: 'webgl', opts: WEBGL_OPTS }, { kind: 'webgl', opts: WEBGL_OPTS }]);
    expect(adapterAsks).toBe(0);
  });

  it('no WebGPU in the browser, or a phone: WebGL with the same options; no WebGPU engine was ever built', async () => {
    page('', { gpu: false });
    expect(engineChoice(await createEngine(canvas, { modeId: 'threepoint' }))?.note).toMatch(/no WebGPU/);
    page('', { ua: 'Mozilla/5.0 (Linux; Android 14) Mobile', touch: 5 });
    expect(engineChoice(await createEngine(canvas, { modeId: 'threepoint' }))?.note).toMatch(/phones and tablets stay on WebGL/);
    expect(h.built).toEqual([{ kind: 'webgl', opts: WEBGL_OPTS }, { kind: 'webgl', opts: WEBGL_OPTS }]);
    expect(h.live.size).toBe(2);   // one per createEngine call
  });

  it('FALLBACK LEAVES EXACTLY ONE ENGINE: a WebGPU engine that fails to start is disposed, then one WebGL engine is made', async () => {
    h.initThrows = true;
    page('');
    const e = await createEngine(canvas, { modeId: 'threepoint' });
    expect(h.built.map((x) => x.kind)).toEqual(['webgpu', 'webgl']);
    expect(h.built[1].opts).toEqual(WEBGL_OPTS);
    expect([...h.live]).toEqual([e]);
    expect(engineChoice(e)).toMatchObject({ backend: 'webgl2', asked: 'route' });
    expect(engineChoice(e)?.note).toMatch(/WebGPU route off: the WebGPU engine failed to start \(no device\)/);
    expect(routeOutcomeOf(e)).toMatchObject({ reason: 'init-threw', abandoned: true, canvasTaken: false });
    expect(session.get(LATCH_KEY)).toBe('bad:init-threw');
  });

  it('FALLBACK LEAVES EXACTLY ONE ENGINE: a WebGPU engine that hangs is disposed at the timeout, then one WebGL engine is made', async () => {
    vi.useFakeTimers();
    h.initHangs = true;
    h.knobs['gpu.initTimeoutMs'] = 1000;
    page('');
    const p = createEngine(canvas, { modeId: 'threepoint' });
    await vi.advanceTimersByTimeAsync(1000);
    const e = await p;
    expect(h.built.map((x) => x.kind)).toEqual(['webgpu', 'webgl']);
    expect([...h.live]).toEqual([e]);
    expect(routeOutcomeOf(e)?.reason).toBe('init-timeout');
  });

  it('after a bad start the next load in this tab is WebGL without touching the GPU', async () => {
    h.initThrows = true;
    page('');
    await createEngine(canvas, { modeId: 'threepoint' });
    h.initThrows = false; h.built.length = 0; adapterAsks = 0;
    const e = await createEngine(canvas, { modeId: 'threepoint' });
    expect(h.built.map((x) => x.kind)).toEqual(['webgl']);
    expect(adapterAsks).toBe(0);
    expect(routeOutcomeOf(e)?.reason).toBe('session-latch');
  });
});

describe('the older ways in still win, untouched', () => {
  beforeEach(() => { h.knobs['gpu.webgpuRoute'] = 1; });

  it('?engine=webgl forces WebGL even with the route on: the route is not asked', async () => {
    page('?engine=webgl');
    const e = await createEngine(canvas, { modeId: 'threepoint' });
    expect(engineChoice(e)).toEqual({ backend: 'webgl2', asked: 'webgl', note: 'default' });
    expect(adapterAsks).toBe(0);
    expect(routeCounters().asked).toBe(0);
  });
  it('the owner\'s ?engine=webgpu trial runs as it did (not through the route)', async () => {
    h.owner = true;
    page('?engine=webgpu');
    const e = await createEngine(canvas, { modeId: 'onevone' });
    expect(engineChoice(e)).toEqual({ backend: 'webgpu', asked: 'webgpu', note: 'WebGPU running (trial)' });
    expect(routeCounters().asked).toBe(0);
  });
  it('the build switch runs as it did (not through the route)', async () => {
    vi.stubEnv('NEXT_PUBLIC_WEBGPU', 'true');
    page('');
    const e = await createEngine(canvas, { modeId: 'threepoint' });
    expect(engineChoice(e)).toEqual({ backend: 'webgpu', asked: 'build', note: 'WebGPU running (trial)' });
    expect(routeCounters().asked).toBe(0);
  });
});

describe('?engine=route with the knob 0', () => {
  it('a visitor who types it gets WebGL: one owner check, no adapter request', async () => {
    page('?engine=route');
    const e = await createEngine(canvas, { modeId: 'threepoint' });
    expect(h.built).toEqual([{ kind: 'webgl', opts: WEBGL_OPTS }]);
    expect(h.ownerAsked).toBe(1);
    expect(adapterAsks).toBe(0);
    expect(engineChoice(e)?.note).toMatch(/owner tools are closed/);
  });
  it('a dev build, or the owner, gets the route', async () => {
    h.dev = true;
    page('?engine=route');
    expect(engineChoice(await createEngine(canvas, { modeId: 'threepoint' }))?.backend).toBe('webgpu');
    expect(h.ownerAsked).toBe(0);
    h.dev = false; h.owner = true;
    expect(engineChoice(await createEngine(canvas, { modeId: 'threepoint' }))?.backend).toBe('webgpu');
  });
});

describe('the mode reaches createEngine from the look stack by a hint (the pinned one-argument call is kept)', () => {
  it('the hint is taken once: the engine made next has no mode', async () => {
    const { hintRouteMode, takeRouteModeHint } = await import('./modeAllow');
    h.knobs['gpu.webgpuRoute'] = 1;
    page('');
    hintRouteMode('threepoint');
    expect(engineChoice(await createEngine(canvas))?.backend).toBe('webgpu');
    expect(takeRouteModeHint()).toBeNull();
    const next = await createEngine(canvas);   // a dev page, no hint
    expect(routeOutcomeOf(next)?.reason).toBe('mode-not-allowed');
  });
  it('with the route off the hint is still cleared, and changes nothing', async () => {
    const { hintRouteMode, takeRouteModeHint } = await import('./modeAllow');
    page('');
    hintRouteMode('threepoint');
    expect(engineChoice(await createEngine(canvas))).toEqual({ backend: 'webgl2', asked: null, note: 'default' });
    expect(takeRouteModeHint()).toBeNull();
  });
  it('lookStack leaves the hint on the line before the pinned call', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('lib/babylon/core/lookStack.ts', 'utf8');
    const i = src.indexOf('hintRouteMode(o.modeId);'), j = src.indexOf('await createEngine(o.canvas!)');
    expect(i).toBeGreaterThan(0);
    expect(j).toBeGreaterThan(i);
    expect(src.slice(i, j).split('\n').length).toBe(2);
  });
});
