// CrowdLod — a crowd body far from the camera costs what it shows (visual-foundation A9.9, 2026-10-06).
//
// WHY. Onlookers are full roster bodies (8 per bank, ~6–10 skinned meshes each), and every one of those meshes is drawn
// three times a frame: the body, its ink hull (the outline renderer's inverted hull — a second draw), and its depth into
// the shadow map (skinned, so it can never be in the cached static shadows — ShadowCache.ts measured the dunk's onlookers
// as most of what is still drawn into the map per frame). At the back of a boardwalk rail a body is a few dozen pixels
// tall: its contour line is under a pixel and its shadow is a smudge the contact disc under its feet already paints.
//
// WHAT. Past CROWD_FAR_M from the active camera a crowd body drops its ink hull and stops casting into the shadow map;
// inside CROWD_NEAR_M it gets both back (the gap is hysteresis, so a body on the line does not flicker). The contact
// disc under the feet stays — that is the shadow that reads at that size. On the phone tier the crowd never casts into
// the map at all: there every skinned caster is a per-frame shadow draw on the GPU that can least afford it.
// Checked every few frames, not every frame: a crowd stands still, the camera moves smoothly.
//
// Toggling renderOutline and shadow-caster membership compiles nothing (the outline pass and the shadow depth shader are
// already built for these meshes), so the switch is free at the frame it happens.

import type { AbstractMesh, Scene, TransformNode } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';

/** Past this a crowd body drops its ink and its cast shadow… */
export const CROWD_FAR_M = 14;
/** …and inside this it gets them back. */
export const CROWD_NEAR_M = 11;
/** perf.crowdInkHold (lane/scenery-seat, 2026-12-24): 1 = on a phone, in the modes below, the rule holds the line OFF a far body at every check;
 *  0 = only at the check that finds it far, as before. The ink pass (AnimeInk) inks a mesh a frame after it is added, so a body whose far check
 *  ran first got its line back and kept it: measured on the Dunk sideways, one or two of the five onlookers in every run stood 16-30 m away with
 *  all 5-6 parts inked, 10-22 draws in the slam's frame. Which body it is changes from run to run. */
export const CROWD_INK_HOLD = 2;
/** ^ 2 (lane/dunk-row, 2026-12-24) = no line on an onlooker at any distance. With 1 the nearest of the five, 13.3 m off in the slam's close shot, kept
 *  its line (the camera had passed inside 11 m on the way in): 10 draws of the phone's worst frame, 161-165 against 155. */
/** Measured in the Dunk only. */
export const CROWD_INK_HOLD_ROWS: readonly string[] = ['dunk'];
/** Frames between distance checks. */
export const CROWD_CHECK_EVERY = 6;

/** Pure: is this body in its far state, given where it is and where it was? */
export function crowdIsFar(distance: number, wasFar: boolean): boolean {
  if (!Number.isFinite(distance)) return wasFar;
  return wasFar ? distance > CROWD_NEAR_M : distance > CROWD_FAR_M;
}

interface ShadowGen { addShadowCaster(m: AbstractMesh, includeDescendants?: boolean): unknown; removeShadowCaster(m: AbstractMesh, includeDescendants?: boolean): unknown;
  getShadowMap?(): { renderList: AbstractMesh[] | null } | null }

/** lane/models-p: take every skinned mesh under this body that is in the map out of it (the phone crowd never casts). */
function keepOutOfMap(gen: ShadowGen, root: TransformNode): void {
  const list = gen.getShadowMap?.()?.renderList;
  if (!list || !list.length) return;
  for (const m of root.getChildMeshes(false)) if (m.skeleton && !m.isDisposed() && list.indexOf(m) >= 0) gen.removeShadowCaster(m, false);
}
interface Body { root: TransformNode; meshes: AbstractMesh[]; far: boolean | null; ink: Map<AbstractMesh, boolean> }
interface Lod { bodies: Body[]; obs: unknown; frame: number }

function sunShadows(scene: Scene): ShadowGen | null {
  const sun = scene.getLightByName('fel_sun') as unknown as { getShadowGenerator?(): ShadowGen | null } | null;
  return sun?.getShadowGenerator?.() ?? null;
}

const lodOf = (scene: Scene): Lod => {
  const md = (scene.metadata ??= {}) as { felCrowdLod?: Lod };
  if (md.felCrowdLod) return md.felCrowdLod;
  const lod: Lod = { bodies: [], obs: null, frame: 0 };
  md.felCrowdLod = lod;
  lod.obs = scene.onBeforeRenderObservable.add(() => {
    if (++lod.frame % CROWD_CHECK_EVERY !== 0 || !lod.bodies.length) return;
    const cam = scene.activeCamera;
    if (!cam) return;
    const eye = cam.globalPosition;
    const phone = (scene.metadata as { felTier?: string } | null)?.felTier === 'mobile';
    const holdInk = phone && CROWD_INK_HOLD_ROWS.includes((scene.metadata as { felModeId?: string } | null)?.felModeId ?? '') && feel('perf.crowdInkHold', CROWD_INK_HOLD) >= 0.5, noInk = holdInk && feel('perf.crowdInkHold', CROWD_INK_HOLD) >= 1.5;
    const gen = sunShadows(scene);
    const castNow = phone && crowdPhoneCastNow(scene);
    for (let i = lod.bodies.length - 1; i >= 0; i--) {
      const b = lod.bodies[i];
      if (b.root.isDisposed()) { lod.bodies.splice(i, 1); continue; }
      const p = b.root.getAbsolutePosition();
      const far = crowdIsFar(Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z), b.far ?? false);
      // lane/models-p (perf.crowdPhoneCastNow): on the phone the rule holds at every check, for every skinned mesh the body has NOW,
      // whoever put it in the map (a garment re-fitted after the body landed, the light rig's late judgement, or the body merge's
      // merged mesh and its shadow stand-in when it merged the body while its parts were still in the map)
      if (phone && castNow && gen) keepOutOfMap(gen, b.root);
      if (noInk || (holdInk && far && b.far)) for (const m of b.meshes) if (m.renderOutline && !m.isDisposed()) { b.ink.set(m, true); m.renderOutline = false; }   // inked after the check that found it far
      if (far === b.far) continue;
      b.far = far;
      for (const m of b.meshes) {
        if (m.isDisposed()) continue;
        if (!b.ink.has(m)) b.ink.set(m, m.renderOutline);   // what the ink pass gave it, restored when it comes near
        m.renderOutline = far || noInk ? false : b.ink.get(m)!;
        if (!gen || !m.skeleton) continue;
        if (far || phone) gen.removeShadowCaster(m, false);
        else gen.addShadowCaster(m, false);
      }
    }
  });
  scene.onDisposeObservable.addOnce(() => { scene.onBeforeRenderObservable.remove(lod.obs as never); lod.bodies = []; delete md.felCrowdLod; });
  return lod;
};

/** A crowd body (Onlookers) joins the distance rule. Its skinned meshes are read now: call once it has spawned. */
export function registerCrowdBody(scene: Scene, root: TransformNode): void {
  const meshes = root.getChildMeshes(false);
  lodOf(scene).bodies.push({ root, meshes, far: null, ink: new Map() });
  // lane/models-p (perf.crowdPhoneCastNow): on the phone the crowd never casts (above), but that was applied at the first distance
  // check, up to CROWD_CHECK_EVERY frames after the body lands. The body merge (core/bodyMerge.ts) takes a part's shadow lists from
  // the moment it merges the body, so a body merged before that check kept casting for good (measured on the Dunk's phone row: an
  // onlooker's merged body drawing 2 shadow draws a frame, depending on which of the two ran first). 1 = out of the map now, and
  // again on each of the next two frames: the light rig judges a mesh that arrives after the venue on the frame after it is added
  // (LightRig's classify) and would put it back in between. After that, every distance check holds it (above).
  if (crowdPhoneCastNow(scene) && (scene.metadata as { felTier?: string } | null)?.felTier === 'mobile') {
    const out = (): void => { const gen = sunShadows(scene); if (gen) keepOutOfMap(gen, root); };
    out();
    scene.onBeforeRenderObservable.addOnce(() => { out(); scene.onBeforeRenderObservable.addOnce(out); });
  }
}

/** lane/models-p: take a phone crowd body out of the shadow map the moment it lands (1), or at the first distance check (0, as before).
 *  Ships 1 (lane/models-q, from 0): in the modes below no phone row moved up on shadow draws, upright or sideways (docs/FEEL-PANEL.md "models-q"). */
export const CROWD_PHONE_CAST_NOW = 1;
/** The modes (scene.metadata.felModeId) whose phone rows were measured with it at 1, upright and sideways, and held. Measured, never
 *  guessed, as core/autoLod.ts's AUTO_LOD_ROWS. Not listed, so as before there: the fight modes (karate, karate_vs, mixedcombat:
 *  lane/fight-b was changing them) and the Coast's zone towns. */
export const CROWD_PHONE_CAST_ROWS: readonly string[] = ['skateboard', 'dance', 'snowboard' /* Snowboard Slalom's scene name */, 'bigair', 'surf', 'golf', 'derby', 'velocitykart',
  'brainbrawl', 'dunk', 'onevone', 'threevthree', 'dunkduel', 'threepoint',
  'karate', 'karate-vs' /* the duel's scene name */, 'mixedcombat', 'coast_zone' /* the Coast's harbour town */];
/** Pure: does the rule run in this mode? A scene that names no mode (a tool, a test) follows the knob. */
export function crowdPhoneCastFor(modeId: string | null | undefined, on: number, rows: readonly string[] = CROWD_PHONE_CAST_ROWS): boolean {
  return on >= 0.5 && (!modeId || rows.includes(modeId));
}
export function crowdPhoneCastNow(scene?: Scene): boolean {
  return crowdPhoneCastFor((scene?.metadata as { felModeId?: string } | null | undefined)?.felModeId, feel('perf.crowdPhoneCastNow', CROWD_PHONE_CAST_NOW));
}
