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
import { BODY_FORM_LIGHT, bodyFillShare } from '../scene/bodyFill';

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

/** How this body takes the venue's light, in its own material (the lights are never touched). Measured in the running 1v1, 2026-12-24:
 *  - bodies get `look.bodyFormLight`'s share (0.3, owner 2026-12-01) of the sky's light, so they have a light and a dark side. Today's maps
 *    are pale enough for it; true skin and white cloth went dark and grey. `sky` is what is LEFT after that share.
 *  - the light rig gives every material a flat 6 % of WHITE, which greyed the skin and the black lettering: `own` is a floor of the
 *    body's own colour in its place, off its own map.
 *  - light through the skin at 0.4 flattened the whole face (it lets the sun behind him out at the front): a trace is kept, for the ears.
 *  `assumption:` the amounts, picked by eye from side-by-side frames. */
interface Take { sky: number; sun: number; own: number }
const TAKE: [RegExp, Take][] = [[/^skin/, { sky: 0.75, sun: 1.25, own: 0.10 }], [/^(jersey|shorts|shoes)/, { sky: 0.75, sun: 1.25, own: 0.10 }], [/^eyes/, { sky: 0.75, sun: 1.25, own: 0.12 }], [/./, { sky: 0.5, sun: 1, own: 0.05 }]];
export const HERO_ONE_THROUGH = 0.12;
/** What the material must ask for so that `sky` is left once the body fill has taken its share (1 when the fill is off). */
export const skyAsk = (sky: number, fill: number): number => sky / (bodyFillShare(fill) ?? 1);
/** Gives every part the whole body's rest box. UNPROVEN as the cure for the head lost in the defence stance (2026-12-24): being measured. */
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
  const fill = urlLook('look.bodyFormLight') ?? feel('look.bodyFormLight', BODY_FORM_LIGHT);
  const aniso = tier === 'mobile' ? 4 : 8;
  for (const m of meshes) {
    m.metadata = { ...(m.metadata ?? {}), felNoInk: true }; m.renderOutline = false;   // the sports' purple line does not suit this body (coordinator, 2026-12-24)
    const mat = m.material;
    if (!(mat instanceof PBRMaterial) || seen.has(mat)) continue;
    seen.add(mat);
    (mat.metadata ??= {}).felShaded = true;    // the ink pass leaves a tuned material alone (AnimeInk)
    mat.metadata.felFinished = true;           // its roughness is a map: the sweat scales it instead of writing a flat value (roughOver)
    for (const t of [mat.albedoTexture, mat.bumpTexture, mat.metallicTexture]) if (t instanceof Texture) t.anisotropicFilteringLevel = aniso;
    const name = mat.name.toLowerCase(), take = TAKE.find(([re]) => re.test(name))![1];
    mat.environmentIntensity = skyAsk(take.sky, fill); mat.directIntensity = take.sun;
    if (mat.albedoTexture) { mat.emissiveTexture = mat.albedoTexture; mat.emissiveColor = new Color3(take.own, take.own, take.own); }
    if (name.startsWith('skin')) {
      const ss = mat.subSurface;               // light through ears and fingers, as every other body has it
      ss.isTranslucencyEnabled = true; ss.translucencyIntensity = HERO_ONE_THROUGH;
      ss.tintColor = new Color3(0.82, 0.36, 0.28); ss.minimumThickness = 0.4; ss.maximumThickness = 2.0;
    } else if (name.startsWith('jersey') || name.startsWith('shorts')) {
      if (tier !== 'mobile') { mat.sheen.isEnabled = true; mat.sheen.intensity = 0.12; mat.sheen.color = new Color3(1, 1, 1); }
    } else if (name === 'hair.brows') { mat.zOffset = -2; mat.twoSidedLighting = true; }
  }
  return seen.size;
}
