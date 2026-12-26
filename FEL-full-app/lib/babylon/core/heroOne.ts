// HERO-ONE (lane/hero-one, 2026-12-24; owner: "Yes" to building ONE player to a new standard, judged in 1v1 beside today's, with
// nothing in the live game changing until he approves it). One finished character in one file (public/models/players/hero-one/, built by
// scripts/avatar/hero-one/build.py): body, face, eyes, hair, jersey, shorts, socks and shoes made as one person, on the kit's 22 joints.
//
// `art.heroOne` (0): 1 puts that body on the PLAYER in 1v1 and nothing else; 2 and 3: playerBody.ts. At 0 nothing here runs past the knob's read: no file is
// fetched, no material touched. The body arrives finished, so the parts of a spawn that dress a body (skin and fabric shading, the kit's
// garments, the hair styles, accessories, the Closet's identity) are skipped for it: they would paint over its own maps. Its skeleton,
// clips, foot planting, grounding, eyes and face life are the same code every body uses. If the file will not load, today's body does.

import { Color3, Mesh, PBRMaterial, Texture, VertexBuffer } from '@babylonjs/core';
import type { AbstractMesh, Scene, TransformNode } from '@babylonjs/core';
import { lightThroughSkin } from './skinThrough';

// The switch, the files and who gets them: playerBody.ts (the one answer every door asks). Kept exported from here too.
export { HERO_ONE, HERO_ONE_MOBILE_URL, HERO_ONE_MODES, HERO_ONE_URL, heroOneUrl, isHeroOneUrl, readHeroOne } from './playerBody';

/** Mark a body as finished: applyIdentity and everything else that dresses a body leaves it alone. */
export function markFinished(root: TransformNode): void { (root.metadata ??= {}).felFinishedBody = true; }
export function isFinishedBody(root: { metadata?: unknown } | null | undefined): boolean {
  return (root?.metadata as { felFinishedBody?: boolean } | null | undefined)?.felFinishedBody === true;
}

/**
 * lane/swap-in: one shader for a face whatever it is doing. The engine builds a mesh's shader for the number of shapes moving at that moment, so the first
 * blink, the first shout and the frame after each built new ones in the middle of play (two at a time, the colour and the shadow; measured in 3v3, frames 175
 * and 188, both among the run's slowest). With the most it can ever need said up front there is one, and it still only adds up the shapes that move.
 */
export function steadyShapes(meshes: readonly AbstractMesh[]): number {
  let n = 0; for (const m of meshes) { const M = m.morphTargetManager; if (M && M.numTargets && !M.numMaxInfluencers) { M.numMaxInfluencers = M.numTargets; n++; } } return n;
}

/** Pure: what a skin roughness meant for a flat material becomes on one whose roughness is a map (the map holds the dry value). */
export function roughOver(mat: { metadata?: unknown }, rough: number, dry: number): number {
  return (mat.metadata as { felFinished?: boolean } | null | undefined)?.felFinished ? rough / dry : rough;
}

/** The light rig gives every material without a glow a flat 6 % of WHITE (LightRig.liftBlackMaterials), which greyed the black lettering:
 *  his clothes carry the same floor in their own colours. His skin keeps the rig's, as every body's does: in his own
 *  colour the sunset made him orange, and with the red held back his palms and forearms went chalk white (both tried in the game). That is all he
 *  does about the venue's light: bodies in 1v1 are lit from behind with 30 % of the sky's light, and the same maps are clean under a plain white light (measured in the running game, 2026-12-24), so that is the venue's to fix (coordinator, same day). */
export const HERO_ONE_OWN = 0.06;
/** Light through the skin. 0.4 let the sun behind him out at the front and flattened the whole face: a trace is kept, for the ears. That light had no skin colour in it, which was the film (skinThrough.ts);
 *  at 0.35 in his own colour the ears glowed no more than here and the face lost some light, so 0.12 stays (both tried in the game, 2026-12-25).
 *  `assumption:` the amount, by eye. */
export const HERO_ONE_THROUGH = 0.12;
/** The few material settings a glTF file cannot carry. The maps stay the file's own. */
/**
 * lane/builder-bar: his files carry normal maps and no tangents. The shader then works the map's directions out per triangle, and where the sculpt is strong (the
 * neck's two cords, the collar bones) every triangle shows as a flat patch in close light. One smooth tangent a corner, the way the file format defines them
 * (the map's green runs up the picture). Computers only: a phone keeps its memory. Shared by every body made from the same file, so it is worked out once.
 */
export function smoothTangents(m: AbstractMesh): boolean {
  const mat = m.material as PBRMaterial | null;
  if (!(m instanceof Mesh) || !m.geometry || !mat?.bumpTexture || m.isVerticesDataPresent(VertexBuffer.TangentKind)) return false;
  const P = m.getVerticesData(VertexBuffer.PositionKind), N = m.getVerticesData(VertexBuffer.NormalKind), U = m.getVerticesData(VertexBuffer.UVKind), I = m.getIndices();
  if (!P || !N || !U || !I) return false;
  const n = P.length / 3, S = new Float32Array(n * 3), T = new Float32Array(n * 3), out = new Float32Array(n * 4);
  for (let t = 0; t + 2 < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2], u1 = U[b * 2] - U[a * 2], v1 = U[b * 2 + 1] - U[a * 2 + 1], u2 = U[c * 2] - U[a * 2], v2 = U[c * 2 + 1] - U[a * 2 + 1], d = u1 * v2 - u2 * v1;
    if (Math.abs(d) < 1e-14) continue;
    for (let k = 0; k < 3; k++) {
      const e1 = P[b * 3 + k] - P[a * 3 + k], e2 = P[c * 3 + k] - P[a * 3 + k], s = (e1 * v2 - e2 * v1) * Math.sign(d), w = (e2 * u1 - e1 * u2) * Math.sign(d);
      for (const i of [a, b, c]) { S[i * 3 + k] += s; T[i * 3 + k] += w; }
    }
  }
  for (let i = 0; i < n; i++) {
    const x = N[i * 3], y = N[i * 3 + 1], z = N[i * 3 + 2]; let sx = S[i * 3], sy = S[i * 3 + 1], sz = S[i * 3 + 2];
    const q = sx * x + sy * y + sz * z; sx -= x * q; sy -= y * q; sz -= z * q;
    let l = Math.hypot(sx, sy, sz);
    if (l < 1e-12) { if (Math.abs(x) < 0.9) { sx = 0; sy = z; sz = -y; } else { sx = -z; sy = 0; sz = x; } l = Math.hypot(sx, sy, sz) || 1; }
    sx /= l; sy /= l; sz /= l; out[i * 4] = sx; out[i * 4 + 1] = sy; out[i * 4 + 2] = sz;
    out[i * 4 + 3] = (y * sz - z * sy) * T[i * 3] + (z * sx - x * sz) * T[i * 3 + 1] + (x * sy - y * sx) * T[i * 3 + 2] > 0 ? -1 : 1;
  }
  m.setVerticesData(VertexBuffer.TangentKind, out, false, 4);
  return true;
}

/**
 * A part whose triangles are listed the wrong way round against their own surface directions. Drawn from both sides, the shader takes the front of such a
 * triangle for its back and turns its direction inward: the light goes, and the two rims (felCharRamp, felCyanRim), which count how far a surface turns away
 * from the camera, give their full amount everywhere. Her black braids were a flat slate grey for it, and stayed so with the sky, the shine or the back
 * light put out. On one frozen Dunk frame (2026-12-26) they went from (101, 111, 102) to (32, 22, 16) by this alone. In her files 97 % of their triangles are
 * listed so, 100 % in the phone's, against 20 % at most in any other part. The directions are right, so the order is
 * turned. Nothing to do once the file lists them right; shared by every body made from the same file, so it is turned once.
 */
export function faceOutward(m: AbstractMesh): boolean {
  if (!(m instanceof Mesh) || !m.geometry || m.material?.backFaceCulling !== false) return false;
  const P = m.getVerticesData(VertexBuffer.PositionKind), N = m.getVerticesData(VertexBuffer.NormalKind), I = m.getIndices();
  if (!P || !N || !I || I.length < 3) return false;
  let against = 0;
  for (let t = 0; t + 2 < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    if ((uy * vz - uz * vy) * (N[a] + N[b] + N[c]) + (uz * vx - ux * vz) * (N[a + 1] + N[b + 1] + N[c + 1]) + (ux * vy - uy * vx) * (N[a + 2] + N[b + 2] + N[c + 2]) < 0) against++;
  }
  if (against * 6 <= I.length) return false;   // half of them or fewer: as it should be
  const out = I.slice() as typeof I; for (let t = 0; t + 2 < out.length; t += 3) { const k = out[t + 1]; out[t + 1] = out[t + 2]; out[t + 2] = k; }
  m.setIndices(out, null, false, true);
  return true;
}

export function finishHeroOne(meshes: readonly AbstractMesh[], scene: Scene, tier: string): number {
  const seen = new Set<PBRMaterial>();
  const aniso = tier === 'mobile' ? 4 : 8;
  for (const m of meshes) {
    faceOutward(m);
    if (tier !== 'mobile') smoothTangents(m);
    // A skinned part is culled by a box that does not follow the bones: leaning into the defence stance, his face, eyes, lashes, mouth and hair
    // all left the picture (desktop, 2026-12-24). One box for the whole body cured it live but not as built: groundSnap measures every part's
    // own box again after this. So his parts are never culled; the cost is their draws while he is off the screen.
    m.alwaysSelectAsActiveMesh = true;
    m.metadata = { ...(m.metadata ?? {}), felNoInk: true }; m.renderOutline = false;   // the sports' purple line does not suit this body (coordinator, 2026-12-24)
    const mat = m.material;
    if (!(mat instanceof PBRMaterial) || seen.has(mat)) continue;
    seen.add(mat);
    (mat.metadata ??= {}).felShaded = true;    // the ink pass leaves a tuned material alone (AnimeInk)
    mat.metadata.felFinished = true;           // its roughness is a map: the sweat scales it instead of writing a flat value (roughOver)
    for (const t of [mat.albedoTexture, mat.bumpTexture, mat.metallicTexture]) if (t instanceof Texture) t.anisotropicFilteringLevel = aniso;
    const name = mat.name.toLowerCase();
    if (mat.albedoTexture && /^(jersey|shorts|shoes)/.test(name)) { mat.emissiveTexture = mat.albedoTexture; mat.emissiveColor = new Color3(HERO_ONE_OWN, HERO_ONE_OWN, HERO_ONE_OWN); }
    if (name.startsWith('skin')) {
      const ss = mat.subSurface;               // light through ears and fingers, as every other body has it
      ss.isTranslucencyEnabled = true; ss.translucencyIntensity = HERO_ONE_THROUGH;
      ss.tintColor = new Color3(0.82, 0.36, 0.28); ss.minimumThickness = 0.4; ss.maximumThickness = 2.0;
      lightThroughSkin(mat);                   // in the skin's own colour, or a sun behind him washes out beard, brows and lips (skinThrough.ts)
    } else if (name.startsWith('jersey') || name.startsWith('shorts')) {
      if (tier !== 'mobile') { mat.sheen.isEnabled = true; mat.sheen.intensity = 0.12; mat.sheen.color = new Color3(1, 1, 1); }
    } else if (name === 'hair.brows') { mat.zOffset = -2; mat.twoSidedLighting = true; }
    if (name.startsWith('hair')) mat.metadata.felHairFlow = true;   // the flowing highlight sets one flat 0.42 roughness, which made matte twists look wet: his maps stay
  }
  return seen.size;
}
