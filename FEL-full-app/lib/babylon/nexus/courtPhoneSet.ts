// courtPhoneSet — a picked court's trees, lights and skyline on a phone, drawn by a few meshes (lane/phone-cloth, 2026-12-28).
//
// WHY. The hoops phone rows (config/mobileBudget.json) were only ever measured on Venice. Counted in 1v1 on the phone tier, sideways, the
// worst frame of 3 s of play: Venice 99 draws, Blossom Park 179, Canopy Court 182, Night Rooftop 134, against a row of 126. Every ball of
// blossom or leaves was a draw (82 of Blossom's 178), and every bulb and tower of the rooftop. It had been so since the courts were built.
//
// WHAT. scene/staticSetMerge, the tool football, skate and the karts use: the decor courtLocations builds is baked into a few meshes, one
// draw a look (a blossom pink, the bark, the bulbs). The pieces are not changed: they keep their shadows and their fade, and any change
// puts them back that frame. What the camera can fade (a tree near it: core/OccluderFade, 3-Point's own leaf fade) is merged a quarter of
// the ground at a time, so one faded ball puts back its own quarter only (playPhoneSet's rule).
import { TimingTools } from '@babylonjs/core/Misc/timingTools';
import type { AbstractMesh, Scene, TransformNode } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { mountStaticSet, type StaticSetHandle } from '../scene/staticSetMerge';
import { playSetCell } from '../modes/playPhoneSet';

/** perf.courtPhoneSet: 1 = on the PHONE tier a picked court's trees, bulbs, wires, posts and towers are drawn merged; 0 = one by one, as before. */
export const COURT_PHONE_SET = 1;
export const courtPhoneSetOn = (scene: Scene): boolean =>
  (scene.metadata as { felTier?: string } | null)?.felTier === 'mobile' && feel('perf.courtPhoneSet', COURT_PHONE_SET) >= 0.5;

/** The decor courtLocations builds a mesh a piece. The ground, the kerb, the lamps and the kit are a draw a look already. */
export const COURT_SET = /^loc_(blossom|canopy)_(trunk|head)_|^loc_rooftop_(postmesh|bulb|wire|tower)_/;
export const courtSetPieces = (root: TransformNode): AbstractMesh[] => root.getChildMeshes(false).filter((m) => COURT_SET.test(m.name));

export interface CourtPhoneSetHandle { hold(off: boolean): void; stats(): ReturnType<StaticSetHandle['stats']>; dispose(): void }

/** Merge a picked court's decor once it stands (a task later, as footballPhoneSet: LightRig gives the last-built pieces their shadow receiving in
 *  a task of its own). Null off the phone, at 0, or on a place with none of it (Venice, Orbit). */
export function mountCourtPhoneSet(scene: Scene, root: TransformNode): CourtPhoneSetHandle | null {
  if (!courtPhoneSetOn(scene) || !courtSetPieces(root).length) return null;
  const sets = [0, 1, 2, 3, 4].map((c) => mountStaticSet(scene, `court${c}`, () => courtSetPieces(root).filter((m) => { m.computeWorldMatrix(true); return playSetCell(m) === c; }), { flat: true }));   // (placed, but maybe not drawn yet: a stale sphere is at the origin)
  let gone = false;
  TimingTools.SetImmediate(() => { if (!gone && !scene.isDisposed && !root.isDisposed()) for (const s of sets) s.add(); });
  const handle: CourtPhoneSetHandle = {
    hold: (off) => { for (const s of sets) s.hold(off); },
    stats: () => sets.map((s) => s.stats()).reduce((a, b) => ({ batches: a.batches + b.batches, on: a.on + b.on, pieces: a.pieces + b.pieces, looks: a.looks + b.looks, why: [...a.why, ...b.why], left: [...a.left, ...b.left] })),
    dispose() { gone = true; for (const s of sets) s.dispose(); },
  };
  (scene as unknown as { __felCourtSet?: CourtPhoneSetHandle }).__felCourtSet = handle;   // the probes' same-frame A/B
  return handle;
}
