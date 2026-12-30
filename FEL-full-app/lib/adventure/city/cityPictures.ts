/**
 * lane/switch-on-world (2026-12-30): the city's phone row was full of pictures (88.07 of 88 MB). The palms by the Venice courts carry two bump
 * pictures for their trunks (512x1024 and 256x512, never compressed): 3.3 MB for a bark relief a phone cannot show. On a phone, in the city, they are
 * let go as they arrive, before the trunk is first drawn. The bark's colour stays. The dunk, the Venice hub's own page and computers keep them.
 */
import type { BaseTexture, Material, Scene } from '@babylonjs/core';

const TRUNK = /^palm_trunk/;
type Bumped = Material & { bumpTexture?: BaseTexture | null };

/** Takes the trunks' bump pictures out of this scene, now and as they come. `phone` false does nothing. */
export function leanPictures(scene: Scene, phone: boolean): { readonly freed: number; dispose(): void } {
  let freed = 0, count = -1, trunks: Bumped[] = [];
  const obs = !phone ? null : scene.onBeforeRenderObservable.add(() => {
    if (count !== scene.materials.length) { count = scene.materials.length; trunks = scene.materials.filter((m) => TRUNK.test(m.name)) as Bumped[]; }
    for (const m of trunks) { const t = m.bumpTexture; if (!t) continue; m.bumpTexture = null; t.dispose(); freed++; }
  });
  return { get freed() { return freed; }, dispose() { scene.onBeforeRenderObservable.remove(obs); } };
}
