// farBeachTrim — 3v3 from behind the play on a phone held sideways: the beach props far behind the baseline are not drawn
// (lane/switch-on-2, the coordinator 2026-12-30: "if the beach props behind the far sideline can go from that one view, do that").
//
// The new view looks straight past the rim, so it sees what the view from the side never did: the lifeguard flag at (21, -40) and the big
// prop at (30, -46), 40 m and more behind the baseline. On a phone that was 204 draws in the middle of a bout (187 before), 206-207 at
// most, and the row's limit is 208. They are hidden from the camera (THIN_HIDE_MASK, the layer no
// camera here draws; not 0, which core/bodyMerge.ts gives back; put back exactly) only while that view is up; the
// upright phone, a computer, the follow view and 1v1 draw them as before. The sand, the sea, the pier, the palms and the shops stay.
import type { AbstractMesh, Scene } from '@babylonjs/core';
import { THIN_HIDE_MASK } from '../scene/thinLodBatch';

/** Behind the baseline by more than this (m; the rim is at z -0.6, the shops end at -27.5). */
export const FAR_BEACH_Z = -36;
/** A prop: no side of its box longer than this (m). The sand, the sea and the pier are far bigger. */
export const FAR_BEACH_SIZE_M = 12;
const LOOK_EVERY = 30;

/** A far beach prop: a drawn body-less mesh whose whole box is behind the line and no bigger than a prop. */
export function isFarBeachProp(m: AbstractMesh): boolean {
  if (m.skeleton || m.getTotalVertices() === 0) return false;
  const b = m.getBoundingInfo().boundingBox, a = b.minimumWorld, c = b.maximumWorld;
  return c.z < FAR_BEACH_Z && c.x - a.x < FAR_BEACH_SIZE_M && c.y - a.y < FAR_BEACH_SIZE_M && c.z - a.z < FAR_BEACH_SIZE_M;
}

/** Mount once the court stands. `on` = the view that hides them is up. */
export function mountFarBeachTrim(scene: Scene, on: () => boolean): { readonly hidden: number; dispose(): void } {
  const was = new Map<AbstractMesh, number>(); let f = 0;
  const show = (): void => { for (const [m, k] of was) if (!m.isDisposed()) m.layerMask = k; was.clear(); };
  const obs = scene.onBeforeRenderObservable.add(() => {
    if (!on()) { if (was.size) show(); f = 0; return; }
    if (f++ % LOOK_EVERY) return;   // a prop that finishes loading later is found on the next look
    for (const m of scene.meshes) if (!was.has(m) && m.layerMask !== 0 && m.layerMask !== THIN_HIDE_MASK && isFarBeachProp(m)) { was.set(m, m.layerMask); m.layerMask = THIN_HIDE_MASK; }
  });
  return { get hidden() { return was.size; }, dispose() { scene.onBeforeRenderObservable.remove(obs); show(); } };
}
