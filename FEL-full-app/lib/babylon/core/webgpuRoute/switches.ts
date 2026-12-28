// webgpuRoute/switches — the WebGPU route's switches and numbers (quality pass 27, audit Phase 16: "a proven WebGPU route").
//
// NOTHING HERE IS PROVEN. The session that wrote this had no browser and no GPU. It built the route and the tools that can
// prove it on a real machine (docs/QA-GATE-RUNBOOK.md, "WebGPU proof"). Every switch ships 0, and with them 0 createEngine
// makes its engine exactly as before (lib/babylon/core/webgpuRoute/createEngine.route.test.ts holds that).
//
// A knob is the owner's: feel() returns the constant for everyone else (lib/feel-panel/feel.ts).
import { feel } from '@/lib/feel-panel/feel';

/** `gpu.webgpuRoute`: 1 = an allowed mode on an allowed device tries WebGPU and falls back to WebGL; 0 = WebGL exactly as before. */
export const WEBGPU_ROUTE = 0;
/** `gpu.webgpuPhones`: 1 = the route may run on a phone or tablet; 0 = desktop only. assumption: phones stay out until one is measured. */
export const WEBGPU_ROUTE_PHONES = 0;
/** `gpu.webgpuBadge`: 1 = a small corner label says which engine is live (the owner's device only); 0 = no label. */
export const WEBGPU_ROUTE_BADGE = 0;
/** `gpu.probeTimeoutMs`. assumption: how long the adapter request may take before the page gives up and uses WebGL. */
export const WEBGPU_PROBE_TIMEOUT_MS = 1500;
/** `gpu.initTimeoutMs`. assumption: how long the WebGPU engine may take to start before the page gives up and uses WebGL. */
export const WEBGPU_INIT_TIMEOUT_MS = 6000;
/** assumption (not a knob): rendered frames before a WebGPU start counts as good and the session latch is cleared (2 s at 60). */
export const WEBGPU_CONFIRM_FRAMES = 120;

export const webgpuRouteOn = (): boolean => feel('gpu.webgpuRoute', WEBGPU_ROUTE) >= 0.5;
export const webgpuPhonesOn = (): boolean => feel('gpu.webgpuPhones', WEBGPU_ROUTE_PHONES) >= 0.5;
export const webgpuBadgeOn = (): boolean => feel('gpu.webgpuBadge', WEBGPU_ROUTE_BADGE) >= 0.5;
export const webgpuProbeTimeoutMs = (): number => feel('gpu.probeTimeoutMs', WEBGPU_PROBE_TIMEOUT_MS);
export const webgpuInitTimeoutMs = (): number => feel('gpu.initTimeoutMs', WEBGPU_INIT_TIMEOUT_MS);
