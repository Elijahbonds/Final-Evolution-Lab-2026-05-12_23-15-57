/**
 * THE STORM DOES NOT BLACK OUT THE ISLAND (lane/ch2-light; the Chapter 2 repair for its twin, knob story.brStormClear). On a computer the corner-darkening pass
 * (scene/QualityTier.ts mountSsao) read the storm's see-through wall and lid as solid, and painted what lay behind them black. What is see-through now stays
 * out of the depth that pass reads (the switch SnowboardSlalomMode.ts and world/ch2/fightLight.ts use). The wall is still drawn on both sides: here it
 * tells you where safe ground ends. A phone has no such pass: nothing changes there.
 */
import type { Scene } from '@babylonjs/core';

/** story.brStormClear: 1 = see-through things are left out of the corner-darkening; 0 = as before. */
export const BR_STORM_CLEAR = 1;
interface Depth { renderTransparentMeshes: boolean }
/** Once a frame: the pass may be made, or made again, after the match is. Returns true when it changed something. */
export function stormClear(scene: Scene, on: boolean): boolean {
  const g = (scene as unknown as { geometryBufferRenderer?: Depth | null }).geometryBufferRenderer;
  if (!g || g.renderTransparentMeshes === !on) return false;
  g.renderTransparentMeshes = !on; return true;
}
