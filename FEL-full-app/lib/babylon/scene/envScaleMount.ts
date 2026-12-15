/**
 * ENV · SCALE — the light rig's hook (lane/env-scale, 2026-12-15). Loads ./envScale.ts on demand, only in the three worlds (the Venice
 * hub, Stonerise in the story, the Sanctuary) and only when one of the Env · scale switches reaches this tier; with every switch at 0
 * nothing is loaded and nothing changes. The handle it resolves to is disposed with the rig (or at once, if the rig went first).
 */
import type { Scene } from '@babylonjs/core';
import { sceneModeId } from './lookPolicy';
import { envPartsWanted } from './envScaleKnobs';

export interface EnvScaleSlot { dispose(): void }

export function mountEnvScaleLazy(scene: Scene, tier: string): EnvScaleSlot | null {
  if (!envPartsWanted(sceneModeId(scene), tier).length) return null;
  let gone = false;
  let live: { dispose(): void } | null = null;
  void import('./envScale').then((m) => {
    if (gone || scene.isDisposed) return;
    live = m.mountEnvScale(scene, tier);
  }).catch((e) => console.warn(`[FEL-ENV-SCALE] not loaded: ${(e as Error).message}`));
  return { dispose() { gone = true; live?.dispose(); live = null; } };
}
