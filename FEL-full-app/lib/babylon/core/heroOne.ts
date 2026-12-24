// HERO-ONE (lane/hero-one, 2026-12-24; owner: "Yes" to building ONE player to a new standard, judged in 1v1 beside today's, with
// nothing in the live game changing until he approves it). One finished character in one file (public/models/players/hero-one/, built by
// scripts/avatar/hero-one/build.py): body, face, eyes, hair, jersey, shorts, socks and shoes made as one person, on the kit's 22 joints.
//
// `art.heroOne` (0): 1 puts that body on the PLAYER in 1v1 and nothing else. At 0 nothing here runs past the knob's read: no file is
// fetched, no material touched. The body arrives finished, so the parts of a spawn that dress a body (skin and fabric shading, the kit's
// garments, the hair styles, accessories, the Closet's identity) are skipped for it: they would paint over its own maps. Its skeleton,
// clips, foot planting, grounding, eyes and face life are the same code every body uses. If the file will not load, today's body does.

import { BoundingInfo, Color3, PBRMaterial, Texture, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, Scene, TransformNode } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';
import { urlLook } from '../scene/QualityTier';

/** art.heroOne: 1 = the player in 1v1 is the finished character; 0 = today's player. Waits for the owner's look. */
export const HERO_ONE = 0;
export const HERO_ONE_URL = '/models/players/hero-one/hero-one.glb';
export const HERO_ONE_MOBILE_URL = '/models/players/hero-one/hero-one.mobile.glb';
/** The modes the knob reaches. */
export const HERO_ONE_MODES: readonly string[] = ['onevone'];

export function readHeroOne(): number { const u = urlLook('art.heroOne'); return u !== null && Number.isFinite(u) ? u : feel('art.heroOne', HERO_ONE); }
/** Pure: the file the player wears instead of today's, or null (knob off, another mode, not the player). */
export function heroOneUrl(mode: string | null | undefined, tier: string | null | undefined, on: number): string | null {
  if (!(on >= 0.5) || !mode || !HERO_ONE_MODES.includes(mode)) return null;
  return tier === 'mobile' ? HERO_ONE_MOBILE_URL : HERO_ONE_URL;
}
export function isHeroOneUrl(url: string | null | undefined): boolean { return url === HERO_ONE_URL || url === HERO_ONE_MOBILE_URL; }

/** Mark a body as finished: applyIdentity and everything else that dresses a body leaves it alone. */
export function markFinished(root: TransformNode): void { (root.metadata ??= {}).felFinishedBody = true; }
export function isFinishedBody(root: { metadata?: unknown } | null | undefined): boolean {
  return (root?.metadata as { felFinishedBody?: boolean } | null | undefined)?.felFinishedBody === true;
}

/** Pure: what a skin roughness meant for a flat material becomes on one whose roughness is a map (the map holds the dry value). */
export function roughOver(mat: { metadata?: unknown }, rough: number, dry: number): number {
  return (mat.metadata as { felFinished?: boolean } | null | undefined)?.felFinished ? rough / dry : rough;
}

/** The light rig gives every material without a glow a flat 6 % of WHITE (LightRig.liftBlackMaterials), which greyed true skin and black
 *  lettering. This body carries the same floor in its own colours, off its own maps. That is all it does about the venue's light: bodies
 *  in 1v1 are lit from behind with 30 % of the sky's light, and the same maps are clean under a plain white light (measured in the running
 *  game, 2026-12-24), so the dark face and grey kit are the venue's to fix, not this material's (coordinator, 2026-12-24). */
export const HERO_ONE_OWN = 0.06;
/** Light through the skin. 0.4 let the sun behind him out at the front and flattened the whole face: a trace is kept, for the ears.
 *  `assumption:` the amount, by eye. */
export const HERO_ONE_THROUGH = 0.12;
/** A skinned part is culled by its REST box, which does not follow the bones: leaning into the defence stance he stood lower than his head's
 *  rest boxes, and face, eyes, lashes, mouth and hair all left the picture. Every part gets the whole body's box (bodyMask.shareBodyBounds'
 *  cure for garments). Proven in the running 1v1, 2026-12-24: one box brought the head back, undoing it lost the head again. */
function oneBox(meshes: readonly AbstractMesh[]): void {
  const parts = meshes.filter((m) => m.skeleton && m.getTotalVertices() > 0); if (parts.length < 2) return;
  const lo = new Vector3(Infinity, Infinity, Infinity), hi = lo.scale(-1);
  for (const m of parts) { const b = m.getBoundingInfo().boundingBox; lo.minimizeInPlace(b.minimum); hi.maximizeInPlace(b.maximum); }
  for (const m of parts) m.setBoundingInfo(new BoundingInfo(lo.clone(), hi.clone(), m.getWorldMatrix()));
}
/** The few material settings a glTF file cannot carry. The maps stay the file's own. */
export function finishHeroOne(meshes: readonly AbstractMesh[], scene: Scene, tier: string): number {
  oneBox(meshes);
  const seen = new Set<PBRMaterial>();
  const aniso = tier === 'mobile' ? 4 : 8;
  for (const m of meshes) {
    m.metadata = { ...(m.metadata ?? {}), felNoInk: true }; m.renderOutline = false;   // the sports' purple line does not suit this body (coordinator, 2026-12-24)
    const mat = m.material;
    if (!(mat instanceof PBRMaterial) || seen.has(mat)) continue;
    seen.add(mat);
    (mat.metadata ??= {}).felShaded = true;    // the ink pass leaves a tuned material alone (AnimeInk)
    mat.metadata.felFinished = true;           // its roughness is a map: the sweat scales it instead of writing a flat value (roughOver)
    for (const t of [mat.albedoTexture, mat.bumpTexture, mat.metallicTexture]) if (t instanceof Texture) t.anisotropicFilteringLevel = aniso;
    const name = mat.name.toLowerCase();
    if (mat.albedoTexture) { mat.emissiveTexture = mat.albedoTexture; mat.emissiveColor = new Color3(HERO_ONE_OWN, HERO_ONE_OWN, HERO_ONE_OWN); }
    if (name.startsWith('skin')) {
      const ss = mat.subSurface;               // light through ears and fingers, as every other body has it
      ss.isTranslucencyEnabled = true; ss.translucencyIntensity = HERO_ONE_THROUGH;
      ss.tintColor = new Color3(0.82, 0.36, 0.28); ss.minimumThickness = 0.4; ss.maximumThickness = 2.0;
    } else if (name.startsWith('jersey') || name.startsWith('shorts')) {
      if (tier !== 'mobile') { mat.sheen.isEnabled = true; mat.sheen.intensity = 0.12; mat.sheen.color = new Color3(1, 1, 1); }
    } else if (name === 'hair.brows') { mat.zOffset = -2; mat.twoSidedLighting = true; }
    if (name.startsWith('hair')) mat.metadata.felHairFlow = true;   // the flowing highlight sets one flat 0.42 roughness, which made matte twists look wet: his maps stay
  }
  return seen.size;
}
