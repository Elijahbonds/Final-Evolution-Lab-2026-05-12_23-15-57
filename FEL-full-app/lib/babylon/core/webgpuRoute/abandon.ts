// webgpuRoute/abandon — throw away a WebGPU engine that did not start, and leave nothing behind (quality pass 27).
//
// Read from the installed Babylon 9.23 source (node_modules/@babylonjs/core/Engines/webgpuEngine.pure.js), not from memory:
//   - initAsync asks for the adapter, then the device, builds its managers, and only at the very end calls
//     `_initializeContextAndSwapChain`, which is the first and only `canvas.getContext("webgpu")`. So a start that fails or
//     times out BEFORE that line has not touched the canvas, and WebGL can still take it. `_context` is set on that line:
//     it is how we know whether the canvas was taken.
//   - `_initializeContextAndSwapChain` throws when `_renderingCanvas` is null. dispose() nulls it. So an init that is still
//     running when we give up (a slow device request) can never take the canvas later, out from under the WebGL engine.
//   - WebGPUEngine.dispose() calls `this._timestampQuery.dispose()`, `_textureHelper`, `_bufferManager` and `_device` with
//     no null check. On an engine whose init never got that far each is undefined and dispose throws on its first line,
//     before the base class takes the engine out of EngineStore.Instances and unhooks the window and canvas listeners.
//     So the missing pieces get do-nothing stand-ins first, and dispose runs to its end.
import { EngineStore } from '@babylonjs/core';

interface HalfBuilt {
  _context?: unknown;
  _device?: { destroy?(): void } | null;
  _timestampQuery?: { dispose(): void } | null;
  _textureHelper?: { destroyDeferredTextures(): void } | null;
  _bufferManager?: { destroyDeferredBuffers(): void } | null;
  _renderingCanvas?: unknown;
  _isDisposed?: boolean;
  dispose(): void;
}

export interface Abandoned {
  /** The canvas already holds a WebGPU context: it cannot give a WebGL one (a browser rule: one context type per canvas). */
  canvasTaken: boolean;
}

/**
 * Dispose a WebGPU engine that failed or was too slow to start. Never throws.
 * `late`: the init promise, when it is still running (a timeout). Its device, if one ever arrives, is destroyed.
 */
export function abandonWebGpuEngine(engine: unknown, late?: Promise<unknown> | null): Abandoned {
  const e = engine as HalfBuilt;
  const canvasTaken = !!e._context;
  const destroyDevice = () => { try { e._device?.destroy?.(); } catch { /* already gone */ } };
  try {
    e._timestampQuery ??= { dispose() {} };
    e._textureHelper ??= { destroyDeferredTextures() {} };
    e._bufferManager ??= { destroyDeferredBuffers() {} };
    e._device ??= { destroy() {} };
    e.dispose();
  } catch {
    // dispose did not finish: do by hand the three things that matter
    destroyDevice();
    try {
      const i = EngineStore.Instances.indexOf(engine as never);
      if (i >= 0) EngineStore.Instances.splice(i, 1);
    } catch { /* no store */ }
  }
  e._isDisposed = true;        // a device lost later is ignored (the engine's own handler returns early)
  e._renderingCanvas = null;   // a late init cannot take the canvas
  if (late) late.then(destroyDevice, destroyDevice);
  return { canvasTaken };
}
