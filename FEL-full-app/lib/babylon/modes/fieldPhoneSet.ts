// fieldPhoneSet — the field and court modes' still sets on a phone, drawn by a few meshes (lane/field-perf, 2026-12-23).
//
// football-perf's two tools (footballPhoneSet.ts) for the other field modes, one table and one knob, mounted once by the harness after
// load(). Nothing here is a feel number and nothing leaves the picture (docs/FEEL-PANEL.md, "field-perf"):
//   * THE MARKS AND BALLS ARE SHADOW MOVERS from the start. Counted as scenery, the first showing or move of a landing ring, a pitch or a
//     plane re-drew every still caster into the phone's shadow map in one frame (30 extra draws in tennis, 80 in baseball).
//   * THE STILL SET IS MERGED by material (scene/staticSetMerge: the same pixels, or the pieces draw themselves).
//   * THE SKY BEHIND THE SKY is not drawn: the harness's backdrop dome is mounted before the venue builds its own, smaller and opaque one
//     round it (basketball's perf.coveredSkyOff, found by hoops-p08; here it is hidden, not freed, so a moment with no venue sky has it).
import { TimingTools } from '@babylonjs/core/Misc/timingTools';
import type { AbstractMesh, Mesh, Scene, TransformNode } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { mountStaticSet, type StaticSetHandle } from '../scene/staticSetMerge';
import { GLOW_MATERIAL, GLOW_MESH } from '../scene/EmissiveGlow';
import { markShadowMover } from '../scene/ShadowCache';
import { FIELD_PHONE_CEILING, fieldPhoneFxOn, muteSteadyStreams } from './fieldPhoneFx';

/** perf.fieldPhoneSet: 1 = on the PHONE tier the modes of FIELD_SETS merge their still set and count their marks and balls as shadow movers; 0 = as before. */
export const FIELD_PHONE_SET = 1;
export const fieldPhoneSetOn = (scene: Scene): boolean =>
  (scene.metadata as { felTier?: string } | null)?.felTier === 'mobile' && feel('perf.fieldPhoneSet', FIELD_PHONE_SET) >= 0.5;

/** perf.dunkPhoneSet (lane/scenery-seat, 2026-12-24): 1 = the same for the Dunk on a phone: its still set merged once its dressing is in, its
 *  take-off mark a shadow mover (taken for scenery, its first showings re-drew every still caster, 31 extra draws a frame); 0 = as before. */
export const DUNK_PHONE_SET = 1;
/** The Dunk's corner props (the bus, the tent) land after the shadow bake and joined it once they had stood still: 32 extra draws in a frame,
 *  twice. On a phone, with the set on, they are shadow movers: the same map, drawn with the moving casters. */
export function markDunkCornerProp(scene: Scene, root: TransformNode): void {
  if (fieldPhoneSetOn(scene) && feel('perf.dunkPhoneSet', DUNK_PHONE_SET) >= 0.5) for (const m of root.getChildMeshes(false)) markShadowMover(m);
}

export interface FieldSet {
  /** Its own knob, beside perf.fieldPhoneSet. */
  on?: () => boolean;
  /** Its venue is dressed behind the READY card (deferDressing): merge once, when that is in. */
  late?: boolean;
  /** Which mode this is, and the venue it stands in (two modes report `soccer`; only the penalty stands in `penalty`). */
  venue?: string;
  /** Merge the still set (else only the movers: the mode is inside its row and a merge would buy nothing). */
  merge: boolean;
  /** It keeps several venues and shows one: each venue merges by itself, ahead of its first showing. */
  zones?: boolean;
  /** The mode's own still pieces that hang from no venue root. */
  own?: RegExp;
  /** The mode's own standing order: names never merged here. */
  never?: RegExp;
  /** Pieces shown, hidden or moved in play, beside MARKS. */
  movers?: RegExp;
}
/** By ModeDefinition.modeId. */
export const FIELD_SETS: Readonly<Record<string, FieldSet>> = {
  soccer: { venue: 'penalty', merge: true, own: /^penalty_spot$/ },
  tennis: { merge: true, own: /^(court_|cage_)/ },
  tiebreak: { merge: true, own: /^(court_|cage_)/ },
  baseball: { merge: true, own: /^(plate|mound|ofwall|foulpole|stand_)/ },
  aeroaces: { merge: true, movers: /^(instance of )?(toy_|balloon_|(__)?banana|missile_|mine_|shield_)/ },
  who_scene_it: { merge: true, zones: true, own: /^wsi_podium_base/ },
  golf: { merge: false, movers: /^(pinFlag|gp_fan_blades)$/ },
  derby: { merge: true, own: /^(plate|mound|stand_)/, movers: /^derby_cue$/ },   // inside its row by 5 meshes, and one batter whose body lands unmerged is 8
  volleyball: { merge: false },
  dunk: { on: () => feel('perf.dunkPhoneSet', DUNK_PHONE_SET) >= 0.5, late: true, merge: true, own: /^jt_(top|front|steel)$/, never: /palm/, movers: /^dunk_takeoff_mark$/ },
};
/** Every field mode's marks and balls: the aim and landing marks, and whatever the ball is called. */
const MARKS = /^(aim_|ring_|recover_mark$|[a-z]*_?ball$|meshy_ball)/;
/** Never merged: decals, the marks, what the glow and FixtureLights find by name (one mesh a lamp), the scanned shells (`Mesh_0`: their
 *  overlapping triangles round differently once baked, a few hundred specks), and the pieces across the racing line, which fade as the camera
 *  goes through them (one fading piece stands its whole group down). */
const LEFT_ALONE = /^(fel_decal|fel_discs|player_|acc_|lhead|flood_|aero_(check|start|arch))|(^|_)Mesh_\d+$/;

/** A venue a mode has mounted (NexusVenue.mountVenue, racing/aeroWorlds): its root and when its late dressing is in. */
interface FieldVenue { id: string; root: TransformNode; dressing: () => Promise<unknown> | null; late?: Promise<unknown> }
const venues = new WeakMap<Scene, FieldVenue[]>();
const heard = new WeakMap<Scene, (v: FieldVenue) => void>();
/** Note a venue as it is mounted. Holds nothing past the scene; a disposed venue drops out on the next read. */
export function noteFieldVenue(scene: Scene, id: string, root: TransformNode, dressing: () => Promise<unknown> | null, late?: Promise<unknown>): void {
  const v = { id, root, dressing, late };
  venues.set(scene, [...venuesOf(scene), v]);
  heard.get(scene)?.(v);
}
const venuesOf = (scene: Scene): FieldVenue[] => (venues.get(scene) ?? []).filter((v) => !v.root.isDisposed());

/** What this mode's table says, or null (another mode, or its namesake in another venue). */
export function fieldSetFor(scene: Scene, modeId: string): FieldSet | null {
  const f = FIELD_SETS[modeId];
  return f && (!f.on || f.on()) && (!f.venue || venuesOf(scene).some((v) => v.id === f.venue)) ? f : null;
}
const isMover = (name: string, f: FieldSet): boolean => MARKS.test(name) || !!f.movers?.test(name);
const isFixture = (m: AbstractMesh): boolean => GLOW_MESH.test(m.name) || (!!m.material && GLOW_MATERIAL.test(m.material.name));

/** The candidates: everything under a venue's root, the kit models' thin-instanced masters (VenueProps parks them under no parent) and the
 *  mode's own pieces by name. staticSetMerge judges each: only what is solid, still and plain is taken. */
export function fieldSetPieces(scene: Scene, f: FieldSet): AbstractMesh[] {
  const roots = venuesOf(scene).map((v) => v.root);
  return scene.meshes.filter((m) => !LEFT_ALONE.test(m.name) && !f.never?.test(m.name) && !isMover(m.name, f) && !isFixture(m)
    && (!!f.own?.test(m.name) || (!m.parent && (m as Mesh).hasThinInstances) || roots.some((r) => m.isDescendantOf(r))));
}

/** perf.golfPhoneFx and perf.fieldPhoneFx (both 0): in a mode whose phone row holds no particle at all, the steady streams give way too. Null otherwise. */
export function mountFieldPhoneFx(scene: Scene, modeId: string): { dispose(): void } | null {
  const phone = (scene.metadata as { felTier?: string } | null)?.felTier === 'mobile';
  return phone && FIELD_PHONE_CEILING[modeId] === 0 && fieldPhoneFxOn(modeId) ? muteSteadyStreams(scene) : null;
}

/** Hides the backdrop dome and ring while the camera stands inside a shown, opaque venue sky. `hold(true)` shows them again (the picture check). */
export function mountCoveredSky(scene: Scene): { hold(off: boolean): void; dispose(): void } {
  const named = (re: RegExp): AbstractMesh[] => scene.meshes.filter((m) => re.test(m.name));
  let skies = named(/^nexus_sky$/), behind = named(/^bk_(dome|ring)$/), held = false;
  const hidden = new Set<AbstractMesh>();
  const born = scene.onNewMeshAddedObservable.add(() => { skies = []; });   // read again next frame: a mesh is added before it is named
  const covers = (m: AbstractMesh): boolean => {
    if (m.isDisposed() || !m.isEnabled() || !m.isVisible || m.visibility !== 1 || !m.material || m.material.needAlphaBlendingForMesh(m) || !m.isReady(true)) return false;
    const b = m.getBoundingInfo().boundingSphere, c = scene.activeCamera;
    return !!c && c.globalPosition.subtract(b.centerWorld).length() < m.getBoundingInfo().boundingBox.extendSizeWorld.x * 0.9;
  };
  const show = (): void => { for (const m of hidden) if (!m.isDisposed()) m.isVisible = true; hidden.clear(); };
  const tick = scene.onBeforeActiveMeshesEvaluationObservable.add(() => {
    if (!skies.length) { skies = named(/^nexus_sky$/); behind = named(/^bk_(dome|ring)$/); }
    if (held || !skies.some(covers)) { show(); return; }
    for (const m of behind) if (m.isVisible && !m.isDisposed()) { m.isVisible = false; hidden.add(m); }
  });
  return {
    hold(off) { held = off; },
    dispose() { scene.onNewMeshAddedObservable.remove(born); scene.onBeforeActiveMeshesEvaluationObservable.remove(tick); show(); },
  };
}

/** Mount both for a mode of the table, after its load(). Null off the phone, with the knob at 0, or for any other mode. */
export function mountFieldPhoneSet(scene: Scene, modeId: string): StaticSetHandle | null {
  if (!fieldPhoneSetOn(scene)) return null;
  const f = fieldSetFor(scene, modeId);
  if (!f) return null;
  for (const m of scene.meshes) if (isMover(m.name, f)) markShadowMover(m);
  const born = scene.onNewMeshAddedObservable.add((m) => { if (isMover(m.name, f)) markShadowMover(m); });   // a pickup or a trail built in play
  const set = f.merge ? mountStaticSet(scene, modeId, () => fieldSetPieces(scene, f), {
    painterOrder: true, ...(f.zones ? { zone: (m: AbstractMesh) => String(venuesOf(scene).find((v) => m.isDescendantOf(v.root))?.root.uniqueId ?? '') } : {}) }) : null;
  const sky = mountCoveredSky(scene);
  let gone = false;
  const go = (): void => { if (!gone && !scene.isDisposed) set?.add(); };
  // a task later, as football's: LightRig gives the last-built pieces their shadow receiving in a task of its own
  const later = (): void => TimingTools.SetImmediate(go);
  const landed = (v: FieldVenue): void => { void ((f.late ? v.late : null) ?? v.dressing() ?? Promise.resolve()).then(later, later); };
  if (set) { venuesOf(scene).forEach(landed); heard.set(scene, landed); }
  return {
    add: () => set?.add() ?? 0,
    hold(off) { set?.hold(off); sky.hold(off); },
    stats: () => set?.stats() ?? { batches: 0, on: 0, pieces: 0, looks: 0, why: [], left: [] },
    dispose() {
      gone = true; heard.delete(scene);
      scene.onNewMeshAddedObservable.remove(born);
      set?.dispose(); sky.dispose();
    },
  };
}
