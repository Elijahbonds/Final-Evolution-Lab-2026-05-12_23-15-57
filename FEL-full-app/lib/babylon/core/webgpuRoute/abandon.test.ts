// Throwing away a WebGPU engine that did not start (quality pass 27), against the REAL Babylon classes where that is possible
// without a GPU: a WebGPUEngine can be constructed in node (the constructor touches no GPU), which is exactly the half-built
// engine the route has to clean up.
import { describe, expect, it } from 'vitest';
import { EngineStore, WebGPUEngine } from '@babylonjs/core';
import { abandonWebGpuEngine } from './abandon';

function fakeCanvas() {
  const listeners = new Map<string, Set<unknown>>();
  return {
    listeners, width: 300, height: 150, clientWidth: 300, clientHeight: 150, style: {},
    addEventListener(t: string, f: unknown) { (listeners.get(t) ?? listeners.set(t, new Set()).get(t)!).add(f); },
    removeEventListener(t: string, f: unknown) { listeners.get(t)?.delete(f); },
    getContext() { throw new Error('the canvas must not be asked for a context'); },
    getBoundingClientRect: () => ({ width: 300, height: 150, left: 0, top: 0 }),
    setAttribute() {}, getAttribute: () => null, focus() {},
  };
}

describe('abandonWebGpuEngine', () => {
  it('a real, never-started WebGPUEngine: Babylon\'s own dispose would throw; abandon leaves it disposed, out of the engine store, off the canvas', () => {
    const canvas = fakeCanvas();
    const before = EngineStore.Instances.length;
    const engine = new WebGPUEngine(canvas as unknown as HTMLCanvasElement, { antialias: true });
    expect(EngineStore.Instances.length).toBe(before + 1);
    // the reason abandon exists (read from webgpuEngine.pure.js dispose(): `this._timestampQuery.dispose()` with no null check)
    const probe = new WebGPUEngine(fakeCanvas() as unknown as HTMLCanvasElement, { antialias: true });
    expect(() => probe.dispose()).toThrow();
    abandonWebGpuEngine(probe);   // and clean that one up too

    const r = abandonWebGpuEngine(engine);
    expect(r).toEqual({ canvasTaken: false });   // init never reached getContext("webgpu")
    expect(EngineStore.Instances.includes(engine as never)).toBe(false);
    expect(EngineStore.Instances.includes(probe as never)).toBe(false);
    expect(EngineStore.Instances.length).toBe(before);
    expect(engine.isDisposed).toBe(true);
    expect(engine.getRenderingCanvas()).toBeNull();
    for (const [type, set] of canvas.listeners) expect(set.size, `canvas listener "${type}" left behind`).toBe(0);
  });

  it('says when the canvas was already taken, destroys the device, and never throws', () => {
    let destroyed = 0;
    const e = { _context: {}, _device: { destroy() { destroyed++; } }, dispose() { throw new Error('half built'); } };
    expect(abandonWebGpuEngine(e)).toEqual({ canvasTaken: true });
    expect(destroyed).toBe(1);
    expect((e as unknown as { _renderingCanvas: unknown; _isDisposed: boolean })._renderingCanvas).toBeNull();
    expect((e as unknown as { _isDisposed: boolean })._isDisposed).toBe(true);
  });

  it('a start still running at the timeout: the canvas is cut off now, and a device that arrives later is destroyed', async () => {
    let lateDestroyed = 0;
    const e: { _device?: { destroy(): void }; _renderingCanvas?: unknown; dispose(): void } = { _renderingCanvas: {}, dispose() {} };
    let arrive!: () => void;
    const late = new Promise<void>((res) => { arrive = res; });
    abandonWebGpuEngine(e, late);
    expect(e._renderingCanvas).toBeNull();   // Babylon's _initializeContextAndSwapChain throws on a null canvas: it can never call getContext
    e._device = { destroy() { lateDestroyed++; } };   // the device request finally answers
    arrive();
    await late; await Promise.resolve();
    expect(lateDestroyed).toBe(1);
    // and a late REJECTION is handled too
    const e2 = { dispose() {} };
    const bad = Promise.reject(new Error('late failure'));
    abandonWebGpuEngine(e2, bad);
    await bad.catch(() => {});
  });
});
