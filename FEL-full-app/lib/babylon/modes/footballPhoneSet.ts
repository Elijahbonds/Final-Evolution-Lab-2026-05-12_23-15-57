// footballPhoneSet — football's still set on a phone, drawn by a few meshes (lane/football-perf, 2026-12-23).
//
// The phone row is 221 draws and 62 active meshes; the mode had grown over it upright and sideways (docs/FEEL-PANEL.md, "football-perf").
// Nothing here is a feel number and nothing is left out of the picture: the same pieces, the same shadows, the same pixels
// (scene/staticSetMerge says how that is held), and the read marks drawn into the phone's shadow map as movers so none re-bakes the stadium.
import { TimingTools } from '@babylonjs/core/Misc/timingTools';
import type { AbstractMesh, Mesh, Scene, TransformNode } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { mountStaticSet, type StaticSetHandle } from '../scene/staticSetMerge';
import { markShadowMover } from '../scene/ShadowCache';

/** perf.footballPhoneSet: 1 = on the PHONE tier football's still set is merged and its marks are shadow movers; 0 = as before. */
export const FOOTBALL_PHONE_SET = 1;
export const footballPhoneSetOn = (scene: Scene): boolean =>
  (scene.metadata as { felTier?: string } | null)?.felTier === 'mobile' && feel('perf.footballPhoneSet', FOOTBALL_PHONE_SET) >= 0.5;

/** The kit gridiron's and the broadcast dressing's own pieces, which hang from no venue root. */
const OWN_PIECES = /^(wall_(north|south|east|west)|venue_(ground|apron)|court_(tower_(mast|frame)|pylon)_\d+)$/;
/** Never merged: the floodlights (FixtureLights and the glow find them by name, one mesh each) and the marks that move. */
const LEFT_ALONE = /^(flood_|fel_decal|aim_|ring_|coin$)/;

/** The candidates: everything under the venue's root, the kit models' thin-instanced masters (VenueProps parks them under no parent),
 *  the gridiron's own pieces and the mode's walls, ramps and benches. staticSetMerge judges each. */
export function footballSetPieces(scene: Scene, venueRoot: TransformNode | null, lanes: readonly Mesh[]): AbstractMesh[] {
  const own = new Set<AbstractMesh>(lanes);
  return scene.meshes.filter((m) => !LEFT_ALONE.test(m.name) && (own.has(m) || OWN_PIECES.test(m.name)
    || (!m.parent && (m as Mesh).hasThinInstances) || (!!venueRoot && m.isDescendantOf(venueRoot))));
}

/** The marks and balls football shows, hides and moves in play. As baked scenery each one's showing or move re-baked every still caster
 *  in one frame; as movers they are drawn into the map when shown, which is where the first move put them anyway: the same map. */
const MARKS = /^(aim_|ring_|coin$|kick_ball$|fumble_ball$)/;
/** play-fixes: and what turns to face the camera (the floodlights' lamp faces): baked, the first camera move after START re-drew every still
 *  caster in one frame (286 draws sideways against a row of 221). Movers after that move anyway, so the map is the same. */
const isMover = (m: AbstractMesh): boolean => MARKS.test(m.name) || m.billboardMode !== 0;
export function markFootballMovers(scene: Scene): number {
  let n = 0;
  for (const m of scene.meshes) if (isMover(m)) { markShadowMover(m); n++; }
  return n;
}

/** Mount both at the end of load(), merging again once the venue's dressing has landed. Null off the phone or with the knob at 0. */
export function mountFootballPhoneSet(scene: Scene, venueRoot: TransformNode | null, lanes: () => readonly Mesh[], dressing: Promise<void> | null): StaticSetHandle | null {
  if (!footballPhoneSetOn(scene)) return null;
  const set = mountStaticSet(scene, 'football', () => footballSetPieces(scene, venueRoot, lanes()));
  markFootballMovers(scene);
  const obs = scene.onNewMeshAddedObservable.add((m) => { if (isMover(m)) markShadowMover(m); });   // the loose ball is built at the first strip
  let gone = false;
  const go = (): void => { if (!gone && !scene.isDisposed) set.add(); };
  // a task later: Babylon tells its observers of a new mesh in a task of its own, and LightRig gives the last-built pieces (the pylons) their
  // shadow receiving there. Grouped before it they matched the walls and then did not, and the whole group stood down (measured)
  const later = (): void => TimingTools.SetImmediate(go);
  void (dressing ?? Promise.resolve()).then(later, later);
  return { ...set, dispose() { gone = true; scene.onNewMeshAddedObservable.remove(obs); set.dispose(); } };
}
