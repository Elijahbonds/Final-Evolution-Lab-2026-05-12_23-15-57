// SHADER WARM (lane/cam-impact, owner card 2026-12-03: "the 9 shader compiles during play — pre-warm them at load so the first
// appearance doesn't hitch, if it can be done safely").
//
// docs/CONSOLE-1V1-AUDIT.md §3.5: on the phone profile, 1v1 linked 9 shader programs AFTER play began (the worst 216 ms on SwiftShader) —
// PBR variants (clear-coat, sheen, subsurface: the bodies, their kit, the props) and one standard material. Babylon compiles a mesh's
// shader the first time it is DRAWN, and the intro's crane and the first possession bring into view meshes the load never drew. The fix
// is the repo's own tool (core/hitchProbe prewarmMeshes, already used by Court Carnival and the Coast zone): before the load ends, ask
// every mesh that will draw for its shader with `isReady(true)`, which starts each compile now, all in parallel, and wait (capped) until
// they are ready. A shader still not ready at the cap compiles on first sight, exactly as before — so it can only move work earlier.
//
// What it asks: every enabled, visible mesh with geometry (a hidden one may never draw; compiling it would only lengthen the load).

import type { Scene } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';
import { prewarmMeshes } from '../core/hitchProbe';

/** `perf.hoopsShaderWarm`: 1 = the 1v1 load compiles the court's shaders before play (they compiled on first sight, mid-play); 0 = as before. */
export const HOOPS_SHADER_WARM = 1;
/** The most the load waits for the compiles (ms); anything slower compiles on first sight, as before. Not a knob. */
export const HOOPS_SHADER_WARM_CAP_MS = 2500;

/** A mesh the warm asks: enabled, visible, with something to draw (pure, for the test). */
export function warmable(m: { isEnabled(): boolean; isVisible: boolean; getTotalVertices(): number; isDisposed(): boolean }): boolean {
  try { return !m.isDisposed() && m.isEnabled() && m.isVisible && m.getTotalVertices() > 0; } catch { return false; }
}

/** Compile what the court will draw, now. Resolves with how many meshes were asked and whether all were ready inside the cap (null: off). */
export async function warmCourtShaders(scene: Scene): Promise<{ meshes: number; ready: boolean } | null> {
  if (!(feel('perf.hoopsShaderWarm', HOOPS_SHADER_WARM) >= 0.5)) return null;
  const meshes = scene.meshes.filter((m) => warmable(m));
  const ready = await prewarmMeshes(scene, meshes, [], HOOPS_SHADER_WARM_CAP_MS);
  return { meshes: meshes.length, ready };
}
