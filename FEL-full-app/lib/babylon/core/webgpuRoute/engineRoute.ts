// webgpuRoute/engineRoute — THE WEBGPU ROUTE: try WebGPU for an allowed mode on an allowed device, or step aside cleanly.
// (quality pass 27, audit Phase 16: "a proven WebGPU route". Built, NOT proven: no GPU in the session that wrote it.)
//
// createEngine calls this only when the route is wanted (routeWanted(): the owner's knob `gpu.webgpuRoute`, or `?engine=route`
// typed on a dev build or by the owner). It answers with a started WebGPU engine, or with NO engine and the reason: then
// createEngine makes its WebGL engine with the very lines it has always used. So:
//   - one engine at most leaves here, and a WebGPU engine that failed or was too slow is disposed before the answer;
//   - no second canvas is ever made; the game's canvas is untouched unless WebGPU actually started (webgpuRoute/abandon.ts);
//   - the harness gets the same thing it always got from createEngine: one engine on the canvas it passed in.
//
// The order of the checks is cheapest first, and nothing touches the GPU until every free check has passed:
//   the ask is allowed → the mode is on the allow list → the session latch is clear → the probe (gpuProbe.ts) → the engine.
import { devOrAgentHooks } from '@/lib/agentRunHooks';
import { ownerToolsAllowed } from '../ownerTools';
import { probeWebGpu, type GpuLike, type ProbeResult } from './gpuProbe';
import { routeAllowsMode } from './modeAllow';
import {
  countAbandoned, countAsked, countDeviceLost, countFallback, countWebGpu, latchBad, latchClear, latchState, latchTrying, type StorageLike,
} from './counters';
import { WEBGPU_CONFIRM_FRAMES, webgpuInitTimeoutMs, webgpuPhonesOn, webgpuProbeTimeoutMs, webgpuRouteOn } from './switches';

export type RouteReason =
  | 'webgpu'
  /** `?engine=route` from someone who is neither on a dev build nor the owner. */
  | 'ask-not-allowed'
  | 'mode-not-allowed'
  /** An earlier WebGPU start in this tab never confirmed, or went wrong (counters.ts). */
  | 'session-latch'
  /** The probe said no: `probe.reason` says which no. */
  | 'probe'
  | 'construct-threw'
  | 'init-threw'
  | 'init-timeout';

export interface RouteOutcome {
  backend: 'webgpu' | 'webgl';
  reason: RouteReason;
  /** One plain line (the engine note, the badge, the proof record). */
  detail: string;
  modeId: string | null;
  /** The route was asked for by `?engine=route`, not by the knob. */
  explicit: boolean;
  probe: ProbeResult | null;
  /** A WebGPU engine was built and thrown away on the way to this answer. */
  abandoned: boolean;
  /** That engine had already taken the canvas: WebGL cannot use it, and the page needs a reload (it will be WebGL: the latch). */
  canvasTaken: boolean;
  /** ms from the ask to the answer. */
  ms: number;
}

/** Pure: did the page ask for the route? `?engine=route` only (createEngine's own `?engine=webgpu|webgl` is not this). */
export function routeAskFrom(search: string): boolean {
  try { return (new URLSearchParams(search).get('engine') ?? '').trim().toLowerCase() === 'route'; } catch { return false; }
}

function pageSearch(): string {
  try { return typeof window === 'undefined' ? '' : window.location.search; } catch { return ''; }
}

/** Sync and cheap: is the route wanted on this page at all? With the knob 0 and no `?engine=route` this is false and createEngine goes on as before. */
export function routeWanted(search: string = pageSearch()): boolean {
  return webgpuRouteOn() || routeAskFrom(search);
}

interface ObservableLike { add(fn: () => void): unknown; remove?(o: unknown): unknown }
interface WatchedEngine { onContextLostObservable?: ObservableLike; onEndFrameObservable?: ObservableLike }

export interface RouteDeps<E> {
  modeId: string | null;
  /** Build (do not start) a WebGPU engine on the game's canvas, asking the device for these optional features. */
  makeWebGpu(features: readonly string[]): { engine: E; init(): Promise<unknown> };
  /** Dispose an engine that did not start; says whether it had taken the canvas (abandon.ts). */
  abandon(engine: E, late: Promise<unknown> | null): { canvasTaken: boolean };
  // ── everything below has a browser default; tests pass fakes ──
  search?: string;
  gpu?: GpuLike | null;
  userAgent?: string;
  maxTouchPoints?: number;
  devHooks?: () => boolean;
  ownerAllowed?: () => Promise<boolean>;
  storage?: StorageLike | null;
  now?: () => number;
  probeTimeoutMs?: number;
  initTimeoutMs?: number;
  confirmFrames?: number;
  log?: (line: string) => void;
}

const outcomes = new WeakMap<object, RouteOutcome>();
let lastOutcome: RouteOutcome | null = null;
/** What the route decided for this engine (null: the route did not make it, or was never asked). */
export function routeOutcomeOf(engine: unknown): RouteOutcome | null {
  return engine && typeof engine === 'object' ? outcomes.get(engine) ?? null : null;
}
/** The route's last answer on this page, WebGPU or not (the badge and the proof hook read it). */
export function lastRouteOutcome(): RouteOutcome | null { return lastOutcome; }
/** createEngine: this WebGL engine is the one the route stepped aside for. */
export function noteRouteFallbackEngine(engine: unknown, outcome: RouteOutcome): void {
  if (engine && typeof engine === 'object') outcomes.set(engine, outcome);
}
/** Tests only. */
export function _resetRoute(): void { lastOutcome = null; }

/**
 * Decide and, if every check passes, start WebGPU. Never throws.
 * `engine` is the started WebGPU engine, or null: the caller then makes its WebGL engine as it always has.
 */
export async function runWebGpuRoute<E extends object>(d: RouteDeps<E>): Promise<{ engine: E | null; outcome: RouteOutcome }> {
  const now = d.now ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
  const log = d.log ?? ((line: string) => console.info(line));
  const t0 = now();
  const search = d.search ?? pageSearch();
  const explicit = routeAskFrom(search);
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  let probe: ProbeResult | null = null;
  let abandoned = false, canvasTaken = false;
  countAsked();

  const answer = (engine: E | null, reason: RouteReason, detail: string): { engine: E | null; outcome: RouteOutcome } => {
    const outcome: RouteOutcome = { backend: engine ? 'webgpu' : 'webgl', reason, detail, modeId: d.modeId, explicit, probe, abandoned, canvasTaken, ms: now() - t0 };
    lastOutcome = outcome;
    if (engine) { outcomes.set(engine, outcome); countWebGpu(); }
    else countFallback(reason === 'probe' && probe ? probe.reason : reason);
    log(`[FEL-WEBGPU-ROUTE] ${engine ? 'WebGPU' : 'WebGL'} for ${d.modeId ?? 'a stage'}: ${detail}`);
    return { engine, outcome };
  };

  try {
    // 1. the ask. The knob is the owner's by construction (feel() answers the constant for anyone else). A typed
    //    `?engine=route` is honoured on a dev build or agent run, or for the owner; otherwise it is as if nothing was typed.
    const knob = webgpuRouteOn();
    if (!knob) {
      const dev = (d.devHooks ?? devOrAgentHooks)();
      if (!explicit || !(dev || await (d.ownerAllowed ?? ownerToolsAllowed)())) return answer(null, 'ask-not-allowed', 'the route was asked for, but owner tools are closed for this user');
    }
    // 2. the allow list (data: modeAllow.ts)
    if (!routeAllowsMode(d.modeId)) return answer(null, 'mode-not-allowed', 'this mode is not on the WebGPU allow list');
    // 3. the session latch. An explicit ask is a person saying "try again on this device": it clears the latch.
    if (explicit) latchClear(d.storage);
    const latch = latchState(d.storage);
    if (latch) return answer(null, 'session-latch', `an earlier WebGPU start in this tab did not hold (${latch}); WebGL until the tab is closed`);
    // 4. the probe: no engine exists yet and the canvas has not been touched
    probe = await probeWebGpu(
      { gpu: d.gpu !== undefined ? d.gpu : (nav as unknown as { gpu?: GpuLike } | null)?.gpu, userAgent: d.userAgent ?? nav?.userAgent ?? '', maxTouchPoints: d.maxTouchPoints ?? nav?.maxTouchPoints ?? 0 },
      { timeoutMs: d.probeTimeoutMs ?? webgpuProbeTimeoutMs(), phonesAllowed: explicit || webgpuPhonesOn(), now },
    );
    if (!probe.ok) return answer(null, 'probe', probe.detail);

    // 5. the engine. From here a crash or a hang must not repeat on reload: the latch says "trying" until frames confirm it.
    latchTrying(d.storage);
    let made: { engine: E; init(): Promise<unknown> };
    try { made = d.makeWebGpu(probe.features); }
    catch (e) {
      latchBad('construct-threw', d.storage);
      return answer(null, 'construct-threw', `the WebGPU engine could not be built (${String((e as Error)?.message ?? e).slice(0, 80)})`);
    }
    const limit = Math.max(0, d.initTimeoutMs ?? webgpuInitTimeoutMs());
    const TIMED_OUT = Symbol('timeout');
    let timer: ReturnType<typeof setTimeout> | null = null;
    let init: Promise<unknown>;
    try { init = Promise.resolve(made.init()); } catch (e) { init = Promise.reject(e); }
    let failed: string | null = null, timedOut = false;
    try {
      const got = await Promise.race([init, new Promise<typeof TIMED_OUT>((res) => { timer = setTimeout(() => res(TIMED_OUT), limit); })]);
      timedOut = got === TIMED_OUT;
    } catch (e) {
      failed = String((e as Error)?.message ?? e).slice(0, 80);
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
    if (timedOut || failed !== null) {
      // one engine at most leaves here: the half-built one is disposed before the answer
      abandoned = true;
      countAbandoned();
      try { canvasTaken = d.abandon(made.engine, timedOut ? init : null).canvasTaken; } catch { /* abandon never throws; belt and braces */ }
      const reason: RouteReason = timedOut ? 'init-timeout' : 'init-threw';
      latchBad(reason, d.storage);
      const tail = canvasTaken ? ' The canvas was already taken by WebGPU: reload the page (it will use WebGL).' : '';
      return answer(null, reason, (timedOut ? `the WebGPU engine took longer than ${Math.round(limit)} ms to start` : `the WebGPU engine failed to start (${failed})`) + tail);
    }

    // started. Confirm it with real frames, and remember a lost device.
    const eng = made.engine as E & WatchedEngine;
    const need = Math.max(1, d.confirmFrames ?? WEBGPU_CONFIRM_FRAMES);
    let frames = 0, lost = false;
    try {
      eng.onContextLostObservable?.add(() => { lost = true; countDeviceLost(); latchBad('device-lost', d.storage); });
      const obs = eng.onEndFrameObservable?.add(() => {
        if (++frames < need) return;
        if (!lost) latchClear(d.storage);
        try { eng.onEndFrameObservable?.remove?.(obs); } catch { /* disposed */ }
      });
    } catch { /* an engine without observables (a fake): the latch stays "trying" */ }
    return answer(made.engine, 'webgpu', `WebGPU route${probe.adapter?.description ? ` on ${probe.adapter.description.slice(0, 60)}` : ''}`);
  } catch (e) {
    // nothing above should throw; if it does, the page still gets its WebGL engine
    return answer(null, 'construct-threw', `the route failed (${String((e as Error)?.message ?? e).slice(0, 80)})`);
  }
}
