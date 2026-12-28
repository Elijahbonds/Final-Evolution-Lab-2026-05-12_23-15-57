// webgpuRoute/glslGuard — keep a GLSL-only effect off under WebGPU, and say so once (quality pass 27, audit Phase 16).
//
// WHY. Under WebGPU this app never loads Babylon's GLSL→WGSL translator (it would be a third-party script from Babylon's
// CDN: createEngine.ts NO_GLSL_TRANSLATOR). So an effect written only in GLSL never compiles there. What that does depends
// on the effect, and none of it is good:
//   - a custom PostProcess whose shader never becomes ready draws nothing into the next stage of the chain
//     (node_modules/@babylonjs/core/PostProcesses/postProcessManager.js `_finalizeFrame`: `pp.apply()` answers null and the
//     draw is skipped), so the picture behind it is stale or black;
//   - a material plugin that says it is compatible and then hands GLSL to a WGSL shader breaks that material's compile;
//   - a plugin that says it is NOT compatible makes Babylon THROW when it is attached
//     (Materials/materialPluginManager.pure.js `_addPlugin`).
// The guard is one question, asked where the effect is mounted: under WebGL it reads one boolean and answers false, so
// WebGL builds exactly what it always built.
import { countGlslBlocked } from './counters';

interface EngineLike { isWebGPU?: boolean }
interface SceneLike { getEngine(): unknown }

/**
 * True when this engine is WebGPU: the caller then skips its GLSL-only effect. Logs the reason the first time each effect
 * is skipped and counts it (webgpuRoute/counters.ts; local, never sent).
 */
export function glslOnlyBlocked(sceneOrEngine: unknown, effect: string): boolean {
  let engine: EngineLike | null = null;
  try {
    const s = sceneOrEngine as Partial<SceneLike> | null;
    engine = (typeof s?.getEngine === 'function' ? s.getEngine() : sceneOrEngine) as EngineLike | null;
  } catch { engine = null; }
  if (!engine?.isWebGPU) return false;
  if (countGlslBlocked(effect)) console.info(`[FEL-WEBGPU-ROUTE] ${effect}: off under WebGPU (written in GLSL only; WebGL is unchanged)`);
  return true;
}
