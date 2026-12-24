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
/** perf.dunkCrowdInkM (lane/scenery-seat, 2026-12-24): the same line for the Dunk's onlookers ON A PHONE, in metres (14 = as everywhere; the way
 *  back in keeps the 11:14 gap). Sideways all five stand in the slam's close shot, each part of them drawn twice more for a line about one pixel
 *  of a phone's screen wide. */
export const DUNK_CROWD_INK_M = 6;
/** Pure: the two distances a crowd body's far state turns on, for this tier and mode. */
export function crowdFarLine(tier: string | undefined, modeId: string | undefined, inkM: number): [far: number, near: number] {
  return tier === 'mobile' && modeId === 'dunk' ? [inkM, inkM * CROWD_NEAR_M / CROWD_FAR_M] : [CROWD_FAR_M, CROWD_NEAR_M];
}
/** Frames between distance checks. */
export const CROWD_CHECK_EVERY = 6;

/** Pure: is this body in its far state, given where it is and where it was? */
export function crowdIsFar(distance: number, wasFar: boolean, farM = CROWD_FAR_M, nearM = CROWD_NEAR_M): boolean {
  if (!Number.isFinite(distance)) return wasFar;
  return wasFar ? distance > nearM : distance > farM;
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
    const [farM, nearM] = crowdFarLine(phone ? 'mobile' : undefined, (scene.metadata as { felModeId?: string } | null)?.felModeId, feel('perf.dunkCrowdInkM', DUNK_CROWD_INK_M));
    const gen = sunShadows(scene);
    const castNow = phone && crowdPhoneCastNow(scene);
    for (let i = lod.bodies.length - 1; i >= 0; i--) {
      const b = lod.bodies[i];
      if (b.root.isDisposed()) { lod.bodies.splice(i, 1); continue; }
      const p = b.root.getAbsolutePosition();
      const far = crowdIsFar(Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z), b.far ?? false, farM, nearM);
      // lane/models-p (perf.crowdPhoneCastNow): on the phone the rule holds at every check, for every skinned mesh the body has NOW,
      // whoever put it in the map (a garment re-fitted after the body landed, the light rig's late judgement, or the body merge's
      // merged mesh and its shadow stand-in when it merged the body while its parts were still in the map)
      if (phone && castNow && gen) keepOutOfMap(gen, b.root);
      if (far === b.far) continue;
      b.far = far;
      for (const m of b.meshes) {
        if (m.isDisposed()) continue;
        if (!b.ink.has(m)) b.ink.set(m, m.renderOutline);   // what the ink pass gave it, restored when it comes near
        m.renderOutline = far ? false : b.ink.get(m)!;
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
