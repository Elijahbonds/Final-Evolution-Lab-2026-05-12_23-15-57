// webgpuRoute/proofHook — the page's own recorder for a WebGPU proof run (quality pass 27, audit Phase 16).
//
// Published as window.__FEL_GPU_PROOF__ ONLY when the page was opened with `?gpuproof=1` AND dev / agent hooks are open
// (lib/agentRunHooks.ts: `next dev`, or a server-marked agent run on a loopback host; never on the deployed site).
// scripts/qa/webgpu-proof.mts drives it: start(), play for a while, stop() → a ProofRecord (lib/qa/webgpuProof.ts).
//
// It reads; it changes nothing about the game. It sends nothing anywhere: the record is returned to the caller in the page.
// While recording it holds two engine observers and a SceneInstrumentation (which is what makes the draw counter reset
// each frame); stop() removes all three.
import { SceneInstrumentation } from '@babylonjs/core';
import type { AbstractEngine, Scene } from '@babylonjs/core';
import type { ProofRecord } from '@/lib/qa/webgpuProof';
import { engineChoice } from '../createEngine';
import { pct, textureBytes, type TexLike } from '../perfReadout';
import { routeCounters } from './counters';
import { lastRouteOutcome, routeOutcomeOf } from './engineRoute';

/** assumption: the longest recording kept (10 minutes at 60 fps). Past it the oldest frames are not dropped: recording stops growing. */
export const PROOF_MAX_FRAMES = 36000;
/** A gap this long is the tab being hidden, not a frame (perfReadout's own line). */
const NOT_A_FRAME_MS = 1000;

export interface ProofHook {
  /** Is a recording running? */
  recording(): boolean;
  start(): void;
  stop(): ProofRecord;
  /** The record so far, without stopping. */
  peek(): ProofRecord;
}

/** Pure: did the page ask for the recorder? */
export function proofAskFrom(search: string): boolean {
  try { return new URLSearchParams(search).get('gpuproof') === '1'; } catch { return false; }
}

const effectCount = (engine: AbstractEngine): number => {
  try { return Object.keys((engine as unknown as { _compiledEffects?: Record<string, unknown> })._compiledEffects ?? {}).length; } catch { return 0; }
};

/** Effects kept off under WebGPU: the route's counter, plus the names a file that may not import the guard left on the scene
 *  (scene.metadata.felGlslOff: scene/HeatHaze.ts, whose import list is pinned by its own test). */
function glslOff(scene: Scene, counted: Record<string, number>): Record<string, number> {
  const out = { ...counted };
  const listed = (scene.metadata as { felGlslOff?: unknown } | null | undefined)?.felGlslOff;
  if (Array.isArray(listed)) for (const name of listed) if (typeof name === 'string') out[name] = (out[name] ?? 0) + 1;
  return out;
}

export function makeProofHook(o: { engine: AbstractEngine; scene: Scene; modeId: string; tier: string; now?: () => number }): ProofHook {
  const { engine, scene } = o;
  const now = o.now ?? (() => performance.now());
  let intervals: number[] = [], draws: number[] = [];
  let tStart = 0, tStop = 0, last = NaN, on = false, effects0 = 0, lost0 = 0;
  let si: SceneInstrumentation | null = null;
  let beginObs: unknown = null, endObs: unknown = null;

  const record = (): ProofRecord => {
    const choice = engineChoice(engine);
    const route = routeOutcomeOf(engine) ?? lastRouteOutcome();
    const sortedDraws = [...draws].sort((a, b) => a - b);
    let texs: ReadonlyArray<TexLike> = [];
    try { texs = engine.getLoadedTexturesCache() as unknown as TexLike[]; } catch { /* lost */ }
    let active = 0;
    try { active = scene.getActiveMeshes().length; } catch { /* disposed */ }
    const mem = (performance as unknown as { memory?: { usedJSHeapSize?: number } }).memory;
    const counters = routeCounters();
    const hitch = (() => { try { return (window as unknown as { __FEL_HITCH__?: { report?(): unknown } }).__FEL_HITCH__?.report?.() ?? null; } catch { return null; } })();
    return {
      version: 1,
      mode: o.modeId,
      engine: choice ? { backend: choice.backend, asked: choice.asked, note: choice.note } : null,
      route: route ? {
        backend: route.backend, reason: route.reason, detail: route.detail, probe: route.probe?.reason ?? null,
        adapter: route.probe?.adapter ? [route.probe.adapter.vendor, route.probe.adapter.architecture, route.probe.adapter.device, route.probe.adapter.description].filter(Boolean).join(' ') : '',
      } : null,
      tier: o.tier,
      backing: `${engine.getRenderWidth()}x${engine.getRenderHeight()}`,
      dpr: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
      seconds: Math.max(0, ((on ? now() : tStop) - tStart) / 1000),
      intervalsMs: intervals.slice(),
      drawsP50: pct(sortedDraws, 0.5),
      drawsMax: sortedDraws.length ? sortedDraws[sortedDraws.length - 1] : 0,
      activeMeshes: active,
      textures: texs.length,
      textureMb: textureBytes(texs) / (1024 * 1024),
      heapMb: typeof mem?.usedJSHeapSize === 'number' ? mem.usedJSHeapSize / (1024 * 1024) : null,
      effectsBefore: effects0,
      effectsAfter: effectCount(engine),
      deviceLost: Math.max(0, counters.deviceLost - lost0),
      glslBlocked: glslOff(scene, counters.glslBlocked),
      hitch,
    };
  };

  const detach = () => {
    if (beginObs) engine.onBeginFrameObservable.remove(beginObs as never);
    if (endObs) engine.onEndFrameObservable.remove(endObs as never);
    beginObs = endObs = null;
    try { si?.dispose(); } catch { /* the scene went first */ }
    si = null;
  };

  return {
    recording: () => on,
    start() {
      if (on) return;
      intervals = []; draws = []; last = NaN;
      effects0 = effectCount(engine); lost0 = routeCounters().deviceLost;
      try { si = new SceneInstrumentation(scene); } catch { si = null; }
      let tBegin = 0;
      beginObs = engine.onBeginFrameObservable.add(() => { tBegin = now(); });
      endObs = engine.onEndFrameObservable.add(() => {
        const iv = tBegin - last;
        last = tBegin;
        if (!(iv > 0) || iv > NOT_A_FRAME_MS || intervals.length >= PROOF_MAX_FRAMES) return;
        intervals.push(iv);
        draws.push((engine as unknown as { _drawCalls?: { current: number } })._drawCalls?.current ?? 0);
      });
      tStart = now(); on = true;
    },
    stop() {
      if (on) { tStop = now(); on = false; detach(); }
      return record();
    },
    peek: record,
  };
}
