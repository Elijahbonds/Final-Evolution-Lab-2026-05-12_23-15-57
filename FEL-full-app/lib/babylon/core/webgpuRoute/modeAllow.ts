// webgpuRoute/modeAllow — WHICH MODES MAY TAKE THE WEBGPU ROUTE (quality pass 27, audit Phase 16). Data, not code.
//
// A mode not listed here is WebGL whatever the switch says. A mode earns its line by passing the WebGPU proof on a real
// machine (docs/QA-GATE-RUNBOOK.md, "WebGPU proof"), not by an agent reading its imports.
//
// The first line is a PROPOSAL, unproven: nothing was run on a GPU in the session that wrote it.

export interface RouteMode {
  /** The registry key (lib/babylon/modes/registry.ts). */
  mode: string;
  why: string;
  /** Who proved it and when, or 'unproven'. */
  proof: string;
}

export const WEBGPU_ROUTE_MODES: readonly RouteMode[] = [
  {
    mode: 'threepoint',
    why: 'one body on one fixed court; the hoops family is the one docs/PHONE-PERF-CHECK.md already read for WebGPU, and its one custom shader (the 3D shot meter) has a WGSL twin with a plain fallback',
    proof: 'unproven',
  },
];

const ALLOWED = new Set(WEBGPU_ROUTE_MODES.map((m) => m.mode));

// ── the mode of the engine about to be made ─────────────────────────────────────────────────────────────────────────────
// createEngine(canvas) is called with the canvas alone (lib/nexus-studio/stage.order.test.ts pins that call's text), so the
// look stack leaves the mode here on the line before, and createEngine takes it in its first synchronous step. Taking it
// clears it: a later caller with no mode (a dev page) never inherits one.
let hinted: string | null = null;
export function hintRouteMode(modeId: string | null | undefined): void { hinted = typeof modeId === 'string' ? modeId : null; }
export function takeRouteModeHint(): string | null { const m = hinted; hinted = null; return m; }

/** Pure: may this mode take the route? No mode id (a stage that is not a game mode) is a no. */
export function routeAllowsMode(modeId: string | null | undefined): boolean {
  return typeof modeId === 'string' && ALLOWED.has(modeId);
}
