// Which engine is live: the scene field, the corner label and the proof recorder (quality pass 27). A NullEngine and a
// stand-in document: this proves when each appears and that each goes away, never how the label looks.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ knobs: {} as Record<string, number>, dev: false }));
vi.mock('@/lib/feel-panel/feel', () => ({ feel: (id: string, def: number) => (id in h.knobs ? h.knobs[id] : def), getFeelState: () => ({ userAllowed: false }) }));
vi.mock('@/lib/agentRunHooks', () => ({ devOrAgentHooks: () => h.dev }));

import { NullEngine, Scene } from '@babylonjs/core';
import { badgeText, noteEngineOnScene } from './engineNote';
import { noteRouteFallbackEngine, type RouteOutcome } from './engineRoute';
import { PROOF_MAX_FRAMES, makeProofHook, proofAskFrom } from './proofHook';
import { isProofRecord } from '@/lib/qa/webgpuProof';

interface El { id: string; textContent: string; title: string; style: { cssText: string }; attrs: Record<string, string>; setAttribute(k: string, v: string): void; remove(): void }
let body: El[] = [];
function page(search: string) {
  body = [];
  const doc = {
    getElementById: (id: string) => body.find((e) => e.id === id) ?? null,
    createElement: (): El => { const el: El = { id: '', textContent: '', title: '', style: { cssText: '' }, attrs: {}, setAttribute(k, v) { el.attrs[k] = v; }, remove() { body = body.filter((e) => e !== el); } }; return el; },
    body: { appendChild: (el: El) => { body.push(el); } },
    addEventListener() {}, removeEventListener() {},
  };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', { location: { search }, devicePixelRatio: 2, addEventListener() {}, removeEventListener() {} });
}
const outcome = (o: Partial<RouteOutcome>): RouteOutcome => ({ backend: 'webgl', reason: 'probe', detail: 'this device gave no WebGPU adapter', modeId: 'threepoint', explicit: false, probe: null, abandoned: false, canvasTaken: false, ms: 1, ...o });

let open: Array<{ engine: NullEngine; scene: Scene }> = [];
const stage = () => { const engine = new NullEngine(); const scene = new Scene(engine); open.push({ engine, scene }); return { engine, scene }; };

beforeEach(() => { h.knobs = {}; h.dev = false; });
afterEach(() => { for (const x of open) { x.scene.dispose(); x.engine.dispose(); } open = []; vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('noteEngineOnScene', () => {
  it('a normal page (no route, no badge knob, no proof ask): null, nothing written, nothing mounted', () => {
    page('?playtest=1');
    const { scene, engine } = stage();
    const before = JSON.stringify(scene.metadata ?? null);
    expect(noteEngineOnScene(scene, engine, 'threepoint', 'desktop')).toBeNull();
    expect(JSON.stringify(scene.metadata ?? null)).toBe(before);
    expect(body).toEqual([]);
    expect((window as unknown as { __FEL_GPU_PROOF__?: unknown }).__FEL_GPU_PROOF__).toBeUndefined();
  });

  it('the route decided this engine: the scene says so (and why WebGL, when it stepped aside); no label unless asked', () => {
    page('');
    const { scene, engine } = stage();
    noteRouteFallbackEngine(engine, outcome({}));
    const n = noteEngineOnScene(scene, engine, 'threepoint', 'desktop')!;
    expect(scene.metadata.felEngine).toEqual({ backend: 'webgl', reason: 'probe', detail: 'this device gave no WebGPU adapter' });
    expect(n.badge).toBe(false);
    expect(body).toEqual([]);
  });

  it('the badge knob: one small label that a screen reader skips and a tap passes through; it leaves with the scene', () => {
    h.knobs['gpu.webgpuBadge'] = 1;
    page('');
    const { scene, engine } = stage();
    const n = noteEngineOnScene(scene, engine, 'onevone', 'desktop')!;
    expect(n.badge).toBe(true);
    expect(body.length).toBe(1);
    expect(body[0].textContent).toBe('WebGL2');
    expect(body[0].attrs['aria-hidden']).toBe('true');
    expect(body[0].style.cssText).toMatch(/pointer-events:none/);
    const second = stage();
    noteEngineOnScene(second.scene, second.engine, 'onevone', 'desktop');
    expect(body.length).toBe(1);   // one label a page
    second.scene.dispose();
    expect(body).toEqual([]);
  });

  it('an explicit ?engine=route shows the label without the knob, with the reason the route stepped aside', () => {
    page('?engine=route');
    const { scene, engine } = stage();
    noteRouteFallbackEngine(engine, outcome({ explicit: true, probe: { ok: false, reason: 'denied-adapter', detail: 'd', adapter: null, features: [], ms: 0 } }));
    noteEngineOnScene(scene, engine, 'threepoint', 'desktop');
    expect(body[0].textContent).toBe('WebGL2 · route off: denied-adapter');
  });

  it('the proof recorder is published only for ?gpuproof=1 on a dev or agent run, and is taken down with the scene', () => {
    const w = () => (window as unknown as { __FEL_GPU_PROOF__?: unknown }).__FEL_GPU_PROOF__;
    page('?gpuproof=1');
    let x = stage();
    expect(noteEngineOnScene(x.scene, x.engine, 'threepoint', 'desktop')).toBeNull();   // not a dev run: nothing
    expect(w()).toBeUndefined();
    h.dev = true;
    page('?agent=1');
    x = stage();
    expect(noteEngineOnScene(x.scene, x.engine, 'threepoint', 'desktop')).toBeNull();   // dev, but not asked: nothing
    page('?agent=1&gpuproof=1');
    x = stage();
    const n = noteEngineOnScene(x.scene, x.engine, 'threepoint', 'desktop')!;
    expect(w()).toBe(n.proof);
    x.scene.dispose();
    expect(w()).toBeUndefined();
  });
});

describe('the words', () => {
  it('badgeText is an engine name and, for the route, what it did', () => {
    expect(badgeText('webgl2', null)).toBe('WebGL2');
    expect(badgeText('webgpu', null)).toBe('WebGPU');
    expect(badgeText('webgpu', outcome({ backend: 'webgpu', reason: 'webgpu' }))).toBe('WebGPU · route');
    expect(badgeText('webgl2', outcome({ reason: 'session-latch' }))).toBe('WebGL2 · route off: session-latch');
    expect(proofAskFrom('?gpuproof=1')).toBe(true);
    expect(proofAskFrom('?gpuproof=0')).toBe(false);
  });
});

describe('the proof recorder', () => {
  it('records frame intervals between start and stop, drops a hidden-tab gap, and hands back a ProofRecord', () => {
    page('?gpuproof=1');
    const { scene, engine } = stage();
    let t = 0;
    const hook = makeProofHook({ engine, scene, modeId: 'threepoint', tier: 'desktop', now: () => t });
    const frame = (dt: number) => { t += dt; engine.onBeginFrameObservable.notifyObservers(engine); engine.onEndFrameObservable.notifyObservers(engine); };
    frame(16);   // before start: not recorded
    expect(hook.recording()).toBe(false);
    hook.start();
    expect(hook.recording()).toBe(true);
    frame(16);   // the first frame after start has no frame before it
    for (const dt of [16, 17, 60, 5000, 16]) frame(dt);
    const r = hook.stop();
    expect(isProofRecord(r)).toBe(true);
    expect(r.intervalsMs).toEqual([16, 17, 60, 16]);   // 5000 ms was the tab hidden, not a frame
    expect(r).toMatchObject({ mode: 'threepoint', tier: 'desktop', dpr: 2, engine: null, route: null, deviceLost: 0, glslBlocked: {} });
    expect(r.seconds).toBeCloseTo(5.125, 3);
    expect(hook.recording()).toBe(false);
    const n = r.intervalsMs.length;
    frame(16);   // after stop: the observers are gone
    expect(hook.peek().intervalsMs.length).toBe(n);
    expect(PROOF_MAX_FRAMES).toBe(36000);
  });
  it('the record names the engine and the route\'s answer when the route decided the engine', () => {
    page('');
    const { scene, engine } = stage();
    noteRouteFallbackEngine(engine, outcome({ probe: { ok: false, reason: 'no-adapter', detail: 'x', adapter: null, features: [], ms: 3 } }));
    const r = makeProofHook({ engine, scene, modeId: 'threepoint', tier: 'desktop', now: () => 0 }).peek();
    expect(r.route).toEqual({ backend: 'webgl', reason: 'probe', detail: 'this device gave no WebGPU adapter', probe: 'no-adapter', adapter: '' });
  });
});

describe('what a proof record says was kept off', () => {
  it('names left on the scene by a file that may not import the guard (the heat haze) are in the record', () => {
    page('');
    const { scene, engine } = stage();
    scene.metadata = { felGlslOff: ['the heat haze over fire and lava'] };
    const r = makeProofHook({ engine, scene, modeId: 'threepoint', tier: 'desktop', now: () => 0 }).peek();
    expect(r.glslBlocked['the heat haze over fire and lava']).toBe(1);
  });
});
