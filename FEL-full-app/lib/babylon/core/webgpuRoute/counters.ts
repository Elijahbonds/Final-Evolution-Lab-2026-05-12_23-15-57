// webgpuRoute/counters — what the WebGPU route did on THIS page, counted locally (quality pass 27, audit Phase 16).
//
// NO NETWORK. Nothing here is sent anywhere, by anything: it is a plain object in memory, read by the dev badge and by the
// proof hook (webgpuRoute/proofHook.ts). It is not analytics and must not become analytics.
//
// The one thing kept past a reload is the SESSION LATCH (this tab's sessionStorage, one short string): "a WebGPU start was
// tried and never confirmed" or "it went wrong". A page that finds the latch set uses WebGL. Why: the failure this guards
// is a tab that crashes or hangs under WebGPU (docs/PHONE-PERF-CHECK.md saw exactly that on a software adapter). A crashed
// tab runs no fallback code; the reload must not walk into the same crash.

export interface RouteCounters {
  /** Times the route was asked to decide. */
  asked: number;
  /** Times a WebGPU engine started. */
  webgpu: number;
  /** Times the page went to WebGL instead, by reason. */
  fallbacks: Record<string, number>;
  /** WebGPU engines built and then thrown away (a failed or slow start). */
  abandoned: number;
  /** Times a running WebGPU device was lost. */
  deviceLost: number;
  /** Effects kept off under WebGPU because they are written in GLSL only, by name. */
  glslBlocked: Record<string, number>;
}

const fresh = (): RouteCounters => ({ asked: 0, webgpu: 0, fallbacks: {}, abandoned: 0, deviceLost: 0, glslBlocked: {} });
let c = fresh();

/** A copy of the counters (safe to keep, print or put in a proof record). */
export function routeCounters(): RouteCounters {
  return { ...c, fallbacks: { ...c.fallbacks }, glslBlocked: { ...c.glslBlocked } };
}
export const countAsked = (): void => { c.asked++; };
export const countWebGpu = (): void => { c.webgpu++; };
export const countFallback = (reason: string): void => { c.fallbacks[reason] = (c.fallbacks[reason] ?? 0) + 1; };
export const countAbandoned = (): void => { c.abandoned++; };
export const countDeviceLost = (): void => { c.deviceLost++; };
/** Returns true the FIRST time this effect is counted (the caller logs once). */
export function countGlslBlocked(effect: string): boolean {
  const first = !(effect in c.glslBlocked);
  c.glslBlocked[effect] = (c.glslBlocked[effect] ?? 0) + 1;
  return first;
}
/** Tests only. */
export function _resetRouteCounters(): void { c = fresh(); }

// ── the session latch ───────────────────────────────────────────────────────────────────────────────────────────────────
export const LATCH_KEY = 'fel.webgpuRoute.latch';
export interface StorageLike { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

function store(given?: StorageLike | null): StorageLike | null {
  if (given !== undefined) return given;
  try { return typeof sessionStorage !== 'undefined' ? sessionStorage : null; } catch { return null; }
}

/** null = clear to try. Otherwise why this tab stays on WebGL: 'trying' (an earlier start never confirmed) or 'bad:<reason>'. */
export function latchState(s?: StorageLike | null): string | null {
  try { return store(s)?.getItem(LATCH_KEY) || null; } catch { return null; }
}
export function latchTrying(s?: StorageLike | null): void { try { store(s)?.setItem(LATCH_KEY, 'trying'); } catch { /* private mode: no latch */ } }
export function latchBad(reason: string, s?: StorageLike | null): void { try { store(s)?.setItem(LATCH_KEY, `bad:${reason}`); } catch { /* private mode */ } }
export function latchClear(s?: StorageLike | null): void { try { store(s)?.removeItem(LATCH_KEY); } catch { /* private mode */ } }
