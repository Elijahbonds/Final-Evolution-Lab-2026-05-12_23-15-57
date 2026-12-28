import { faceMorphsOn } from '@/lib/babylon/core/faceMorphSwitch';
import { isKitCoachHairBody } from '@/lib/babylon/core/hairStyles';
// CODE-BUILT HAIR ON A BODY (2026-10-07, the hair expansion). The Babylon half of build.ts. Called by playerIdentity.
// applyIdentity on every apply (after the face morphs, so the head it measures is the face the player made), so the hair
// shows in every mode that spawns the player, in the Studio and in photo mode.
//
// AT MOST TWO DRAWS AND ONE MATERIAL PER CHARACTER.
//   static  ONE mesh for the style, the beard and the accessories: skinned to the BODY'S OWN skeleton (Head, Neck, Spine2
//           by height — build.bindAt) in the body's own vertex space, like the code-built clothes (clothes/renderClothes),
//           so it moves with the body in every animation for nothing per frame; the 4b shape morph shapes it (creatorLook
//           hands it to syncShape with the cloth mesh).
//   sway    ONE mesh for everything that hangs (locs, braids, tails, puffs, a durag's tail, long hair's lower panels): the
//           creator's own swing rig (parts/swing.ts — a fixed-step spring per chain, at most six chains, no per-frame
//           allocation, a phone's 30 Hz single step), riding the Head or the Neck. Absent on a style with nothing hanging.
//   One PBR material per SCENE, shared by every body: every colour is a vertex colour (the hair, the second colour, the
//   beard, the accessories, a covering's fabric and trim, the skin of a shaved side), so a colour pick rewrites one buffer
//   and never rebuilds.
//
// WHAT IT REPLACES. The kit's baked Hair_* nodes (forge.mts: six of them) are hidden whenever this module has a head to fit:
// every catalog style is built here. A body it cannot fit (the owner's scan, a roster GLB, the procedural fallback) is left
// exactly as before — applyHairStyle's node — so nothing goes bald for lack of a head field.
//
// CACHED BY INPUTS. The geometry is keyed by the head (its field's key: the kit and the face morphs), the tier and the hair's
// shape inputs (build.hairGeometryKey — never the colours), in a small LRU shared by every body.
//
// Cosmetic only: never pickable, never a collider, nothing it does moves a bone.

import { BoundingInfo, Color3, Engine, Matrix, Mesh, PBRMaterial, RawTexture, Texture, Vector3, VertexBuffer, VertexData } from '@babylonjs/core';
import type { AbstractMesh, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import type { CreatorPart } from '../../../creator/look/doc';
import { highlightAmount } from '../../../ui/closetBuilderTabs';
import type { ResolvedHair } from '../../../creator/look/hair';
import { isCovering } from '../../../creator/look/hair';
import { boneNode, findBone } from '../../anim/boneLookup';
import { feel } from '@/lib/feel-panel/feel';
import { absRest, isPaintBody } from '../paint/surfaceMap';
import { bodyMeshOf } from '../shape/renderShape';
import { clothFieldOf } from '../clothes/bodyField';
import { rigFrames } from '../parts/rigFrames';
import { buildSwingRig, disposeSwingRig, type SwingRig } from '../parts/swing';
import { headFieldOf, withPlainOf, type HeadField } from './headField';
import { buildHair, hairGeometryKey, type HairGeo } from './build';
import { K, TEX_MARGIN, smooth } from './geo';
import { HAIR_FOLLOW } from './headSkin';
import { FB, FINE_BANDS, FINE_FILES } from './fine';
import { FineHairPlugin } from './fineShade';
import { HELD_BACK } from './fineStyles';
import type { HairTier } from './headKit';

/** Built geometries kept (each ~0.1–1 MB). */
export const HAIR_CACHE_MAX = 8;
const cache = new Map<string, HairGeo>();

/** The per-character budget (renderHair.test pins every style to it). TUNED (2026-10-07): a phone 3–4 years old draws two
 *  characters' hair in a mode; the desktop tier roughly twice the detail. */
export const HAIR_BUDGET = {
  desktop: { tris: 24_000, draws: 2, materials: 1 },
  mobile: { tris: 12_000, draws: 2, materials: 1 },
  crowd: { tris: 5_000, draws: 2, materials: 1 },
} as const;

interface HairState {
  mesh: Mesh | null;
  sway: { rig: SwingRig; mesh: Mesh; order: Int32Array } | null;
  geoKey: string;
  colourKey: string;
  geo: HairGeo | null;
  hooked: boolean;
}
const states = new WeakMap<TransformNode, HairState>();
const materials = new WeakMap<Scene, PBRMaterial>(), materialsFine = new WeakMap<Scene, PBRMaterial>();

/** Knob `art.hairFollow`: 1 = the hair is bound like the skin under it (headSkin.ts); 0 = by height alone, as before. */
export const readHairFollow = (): boolean => feel('art.hairFollow', HAIR_FOLLOW) >= 0.5;

export const isHairMesh = (m: { metadata?: unknown } | null | undefined): boolean => !!(m?.metadata as { felHair?: boolean } | null | undefined)?.felHair;

/** The static hair mesh on a body (null when it wears none), for the shape morph and probes. */
export function hairMeshOf(root: TransformNode): Mesh | null {
  const m = states.get(root)?.mesh ?? null;
  return m && !m.isDisposed() ? m : null;
}
/** Both hair meshes (static, sway) on a body. */
export function hairMeshesOf(root: TransformNode): Mesh[] {
  const st = states.get(root);
  return [st?.mesh, st?.sway?.mesh].filter((m): m is Mesh => !!m && !m.isDisposed());
}
/** The swing rig the hair hangs on (probes and tests). */
export const hairSwingRigOf = (root: TransformNode): SwingRig | null => states.get(root)?.sway?.rig ?? null;

export function hairTierOf(root: TransformNode): HairTier {
  const own = (root.metadata as { felHairTier?: string } | null | undefined)?.felHairTier;
  if (own === 'crowd' || own === 'mobile' || own === 'desktop') return own;
  return (root.getScene()?.metadata as { felTier?: string } | undefined)?.felTier === 'mobile' ? 'mobile' : 'desktop';
}

export function hairGeometry(H: HeadField, hair: ResolvedHair, o: { tier: HairTier; cover: 'none' | 'compress'; sway: boolean; winding: 1 | -1; follow?: boolean; fine?: boolean }): { key: string; geo: HairGeo } {
  const key = `${H.key}|${hairGeometryKey(hair, o)}|${o.winding}`;
  let geo = cache.get(key);
  if (geo) { cache.delete(key); cache.set(key, geo); return { key, geo }; }
  geo = buildHair(H, hair, { tier: o.tier, cover: o.cover, sway: o.sway, winding: o.winding, follow: o.follow, fine: o.fine });
  cache.set(key, geo);
  while (cache.size > HAIR_CACHE_MAX) cache.delete(cache.keys().next().value as string);
  return { key, geo };
}
export const hairCacheStats = (): { entries: number } => ({ entries: cache.size });
export function resetHairCaches(): void { cache.clear(); }

// ── colour ───────────────────────────────────────────────────────────────────────────────────────────────────────────

type RGB = [number, number, number];
const rgb = (hex: string): RGB => { const c = Color3.FromHexString(/^#[0-9A-F]{6}$/i.test(hex) ? hex : '#FFFFFF'); return [c.r, c.g, c.b]; };
const mixRGB = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** How dark a strand's root is against its length (TUNED 2026-10-07, polish pass). */
export const ROOT_SHADE = 0.72;
/** How much darker than the flat skin swatch the lit, textured skin reads (TUNED 2026-10-07, by eye in the harness). */
export const SKIN_SHADE = 0.42;
const sm = (e0: number, e1: number, x: number) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

/** The colour inputs, as a key (a change here rewrites the colour buffers only). */
export const hairColourKey = (h: ResolvedHair): string => JSON.stringify(h.highlightPct === undefined ? [h.colour, h.colour2, h.tone, h.accColour, h.beardColour, h.skin, h.style] : [h.colour, h.colour2, h.tone, h.accColour, h.beardColour, h.skin, h.style, h.highlightPct]);

/** The library's Streaks: light bands down the lengths, dark at the roots. By where the hair hangs, not strand by strand: where strands cross, one dark and one light, it came out in patches. */
const streakAt = (x: number, y: number, z: number, top: number, ear: number): number => { const a = Math.atan2(x, z); return sm(-0.45, 0.85, Math.sin(a * 6 + 0.9 * Math.sin(a * 3 + 1))) * (1 - sm(ear - 0.06, top - 0.04, y)); };
/** How much lighter a bright colour's coils are drawn. */
export const COIL_LIGHT = 0.35;
/**
 * Every vertex's colour (RGBA, 0..1): its kind's colour — the hair (with the second colour where the tone puts it), the
 * beard, the accessories, a covering's fabric and trim, the skin — blended to the skin by its density (a fade's shaved
 * sides, stubble) and darkened by its shade (an under-layer, a coil's depth). Pure.
 */
export function hairColours(geo: HairGeo, H: HeadField, h: ResolvedHair, linear = false): Float32Array {
  const n = geo.verts, out = new Float32Array(n * 4);
  // the skin a shaved side or stubble lets through: the skin tone as the lit, textured skin reads, which is well under the
  // flat swatch (seen 2026-10-07: the swatch itself made every fade and beard edge a pale outline)
  const skin = mixRGB(rgb(h.skin), [0, 0, 0], linear ? 0.35 : SKIN_SHADE);
  const hair = rgb(h.colour), beard = rgb(h.beardColour), acc = rgb(h.accColour);
  // 'tips' on a style with strands is their ends; on a short cut (no strands) it is a frosted top
  let strands = false;
  for (let v = 0; v < n && !strands; v++) if (geo.kind[v] === K.hair && geo.along[v] > 0.5) strands = true;
  // 'Streaks' always shows its streaks: a lighter hair colour when the player has not picked a second one
  const second: RGB | null = h.colour2 ? rgb(h.colour2) : h.style === 'Streaks' ? mixRGB(hair, [1, 1, 1], 0.5) : null;
  const tone = h.colour2 ? h.tone : 'streaks';
  const fabric = hair, trim: RGB = h.colour2 ? rgb(h.colour2) : mixRGB(hair, [0, 0, 0], 0.35);
  const L = H.L;
  for (let v = 0; v < n; v++) {
    const k = geo.kind[v];
    let c: RGB;
    if (k === K.hair) {
      c = hair;
      if (second) {
        const y = geo.hf[v * 3 + 1];
        let t = 0;
        if (tone === 'tips') t = strands ? sm(0.55, 0.78, geo.along[v]) : sm(L.top - 0.05, L.top - 0.015, y) * 0.9;
        else if (tone === 'streaks') t = linear && h.style === 'Streaks' ? streakAt(geo.hf[v * 3], y, geo.hf[v * 3 + 2], L.top, L.ear.top) : geo.streak[v] ? geo.streak[v] : Math.sin(Math.atan2(geo.hf[v * 3], geo.hf[v * 3 + 2]) * 9) > 0.72 ? 0.9 : 0;
        else if (tone === 'top') t = sm(L.ear.top + 0.03, L.ear.top + 0.05, y);
        else t = 1 - sm(L.ear.top - 0.012, L.ear.top + 0.01, y);
        if (h.highlightPct !== undefined) t = highlightAmount(t, h.highlightPct);
        c = mixRGB(hair, second, t);
      }
      c = mixRGB(skin, c, geo.dens[v]);
    } else if (k === K.beard) c = mixRGB(skin, beard, geo.dens[v]);
    else if (k === K.acc) c = acc;
    else if (k === K.fabric) c = fabric;
    else if (k === K.trim) c = h.highlightPct === undefined ? trim : mixRGB(fabric, trim, highlightAmount(1, h.highlightPct));
    else c = mixRGB(skin, hair, geo.dens[v] * 0.25);
    // a strand's root reads darker than its length (and the light catches the length): ROOT_SHADE at the root
    let s = geo.shade[v] * (k === K.hair || k === K.beard ? 1 - (1 - ROOT_SHADE) * geo.root[v] : 1);
    // fair and bright hair passes light on from strand to strand: its depths are never far from its top. Shaded as black hair is, every lock's root drew a dark scale on it
    if (linear && (k === K.hair || k === K.beard) && s > 0) s = Math.pow(s, 1 - (k === K.beard ? 0.35 : h.style === 'Streaks' ? 0.88 : 0.6) * sm(0.06, 0.45, Math.pow(Math.max(...c), 2.2)));
    // (coils hold their light as well: beside combed hair of the same red or blond they drew a darker rim and a darker puff. Seen in the 1v1, 2026-12-26; assumption: a third, by eye)
    if (linear && k === K.hair && geo.UV[v * 2] * FINE_BANDS < FB.cuts) s *= 1 + COIL_LIGHT * sm(0.1, 0.45, Math.pow(Math.max(...c), 2.2));
    // the shader reads a vertex colour as light, not as a swatch: taken as it is, black hair drew mid grey (seen 2026-12-25). The finished bodies get it right;
    // today's body keeps the look it was tuned to
    if (linear) {
      // (the library's sheet is about two thirds light: made up for here; and no hair is blacker than the finished man's)
      const own = k === K.hair || k === K.beard, up = own ? 1.5 - 0.4 * sm(0.03, 0.25, Math.pow(Math.max(...c), 2.2)) : 1, lo = own ? [0.021, 0.0165, 0.014] : [0, 0, 0];
      c = [0, 1, 2].map((j) => Math.max(lo[j], Math.pow(c[j], 2.2)) * up) as RGB;
    }
    out[v * 4] = c[0] * s; out[v * 4 + 1] = c[1] * s; out[v * 4 + 2] = c[2] * s; out[v * 4 + 3] = geo.alpha[v];
  }
  return out;
}

// ── the meshes ───────────────────────────────────────────────────────────────────────────────────────────────────────

const textures = new WeakMap<Scene, { albedo: RawTexture; normal: RawTexture }>();
/** An 8×8 ordered (Bayer) dither, 0..1: spreads a partial coverage evenly instead of in blotches. */
const DITHER = (() => {
  const b = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
    3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
  return b.map((v) => (v + 0.5) / 64);
})();
/** The alpha test's cut: coverage × dither under this is not drawn. */
export const HAIR_ALPHA_CUT = 0.4;
/** The detail texture's size: four bands side by side (geo.TEX: streaks, a plait's crossings, coils, plain), each DETAIL_H tall. */
export const DETAIL_W = 256, DETAIL_H = 128;

/**
 * The detail pattern (pure; 0..1 height per texel): the streak band is fine strands running along v (u across them); the
 * plait band is a three-strand plait's crossings, a chevron per half-period with a groove between; the coil band is round
 * coily clumps. The albedo is 0.72–1 of it (the vertex colour carries the hue), the normal map its slope.
 */
export function hairDetailHeight(): Float32Array {
  const out = new Float32Array(DETAIL_W * DETAIL_H);
  const bw = DETAIL_W / 4;
  const h1 = (x: number) => { const s = Math.sin(x * 127.1) * 43758.5453; return s - Math.floor(s); };
  const n1 = (x: number) => { const i = Math.floor(x), f = x - i, t = f * f * (3 - 2 * f); return h1(i) * (1 - t) + h1(i + 1) * t; };
  for (let y = 0; y < DETAIL_H; y++) for (let x = 0; x < DETAIL_W; x++) {
    const band = Math.min(3, Math.floor(x / bw)), u = (x - band * bw) / bw, v = y / DETAIL_H;
    if (band === 3) { out[y * DETAIL_W + x] = 1; continue; }
    let h: number;
    if (band === 0) {
      // strands: columns of different brightness, each wandering a little along its length (wraps in v)
      const k = u * 26 + 0.6 * Math.sin(v * Math.PI * 2 + u * 9);
      h = 0.55 * n1(k) + 0.3 * n1(k * 3.1 + 7) + 0.15 * n1(u * 90);
    } else if (band === 1) {
      // a plait: across the strand (u round the tube, 0.5 its front) chevrons, two crossings per tile in v
      const c = (v * 2 + Math.abs(u - 0.5) * 1.6) % 1;
      h = 0.25 + 0.75 * Math.pow(Math.sin(c * Math.PI), 0.6) * (0.85 + 0.15 * n1(u * 40));
    } else {
      // coils: overlapping round clumps (tiles in v)
      // many small soft clumps, summed (not the max of hard domes, which read as scales)
      let m = 0;
      for (let i = 0; i < 44; i++) {
        const cx = h1(i * 3.7 + 1), cy = h1(i * 5.3 + 2), r = 0.07 + 0.07 * h1(i * 7.1);
        for (const oy of [-1, 0, 1]) { const dx = u - cx, dy = v - cy - oy; const d2 = (dx * dx + dy * dy) / (r * r); if (d2 < 1) m += Math.pow(1 - d2, 2) * 0.6; }
      }
      h = 0.35 + 0.65 * Math.min(1, m);
    }
    out[y * DETAIL_W + x] = Math.min(1, Math.max(0, h));
  }
  return out;
}

function detailTextures(scene: Scene): { albedo: RawTexture; normal: RawTexture } {
  const have = textures.get(scene);
  if (have) return have;
  const H = hairDetailHeight();
  const alb = new Uint8Array(DETAIL_W * DETAIL_H * 4), nrm = new Uint8Array(DETAIL_W * DETAIL_H * 4);
  const at = (x: number, y: number) => H[((y + DETAIL_H) % DETAIL_H) * DETAIL_W + Math.min(DETAIL_W - 1, Math.max(0, x))];
  for (let y = 0; y < DETAIL_H; y++) for (let x = 0; x < DETAIL_W; x++) {
    const i = (y * DETAIL_W + x) * 4, h = at(x, y);
    const g = Math.round((0.72 + 0.28 * h) * 255);
    // alpha: the DITHER the alpha test cuts against (×vertex coverage): fine strand-sized noise in [0.4, 1] — where the
    // coverage is 1 every texel survives the 0.4 cut, where it falls the thinnest strands go first
    const dz = x >= (DETAIL_W * 3) / 4 ? 1 : 0.4 + 0.6 * DITHER[(y % 8) * 8 + (x % 8)] * 0.6 + 0.6 * 0.4 * h;
    alb[i] = g; alb[i + 1] = g; alb[i + 2] = g; alb[i + 3] = Math.round(Math.min(1, dz) * 255);
    // slope → a tangent-space normal (strength 2.2)
    // slope strength per band: strands and plaits crisp, coils soft
    const k = x < DETAIL_W / 2 ? 2.2 : x < (DETAIL_W * 3) / 4 ? 1.1 : 0;
    const dx = (at(x + 1, y) - at(x - 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k;
    const l = Math.hypot(dx, dy, 1);
    nrm[i] = Math.round((-dx / l * 0.5 + 0.5) * 255); nrm[i + 1] = Math.round((-dy / l * 0.5 + 0.5) * 255); nrm[i + 2] = Math.round((1 / l * 0.5 + 0.5) * 255); nrm[i + 3] = 255;
  }
  const mk = (data: Uint8Array, name: string) => {
    const t = new RawTexture(data, DETAIL_W, DETAIL_H, Engine.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
    t.name = name;
    t.wrapU = Texture.CLAMP_ADDRESSMODE; t.wrapV = Texture.WRAP_ADDRESSMODE;
    return t;
  };
  const out = { albedo: mk(alb, 'felHairDetail'), normal: mk(nrm, 'felHairDetailN') };
  textures.set(scene, out);
  scene.onDisposeObservable.addOnce(() => textures.delete(scene));
  return out;
}

/** The finished bodies' hair picture (fine.ts): colour with coverage, and on a computer its relief. */
function libraryTextures(scene: Scene, phone: boolean): { albedo: Texture; normal: Texture | null } {
  const mk = (url: string): Texture => { const t = new Texture(url, scene, false, false, Texture.TRILINEAR_SAMPLINGMODE); t.wrapU = Texture.CLAMP_ADDRESSMODE; t.wrapV = Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = phone ? 2 : 8; return t; };
  return { albedo: mk(phone ? FINE_FILES.phone : FINE_FILES.albedo), normal: phone ? null : mk(FINE_FILES.normal) };
}

/** Hair in ropes shows the scalp between them, and what is painted there lies in their shade: at the ropes' own bright colour it was a flat patch between red locs or blue braids.
 *  assumption: the share, by eye. Black hair's is that dark already. */
const BETWEEN: ReadonlySet<string> = new Set(['Locs', 'Box Braids', 'Twists']), BETWEEN_SHADE = 0.35;
/** The colour (linear) of hair painted on a finished body's scalp: as deep as the cards over it draw. */
export function scalpInk(h: ResolvedHair): RGB {
  const c = rgb(h.colour), hi = Math.pow(Math.max(...c), 2.2), up = 1.5 - 0.4 * sm(0.03, 0.25, hi), lo = [0.021, 0.0165, 0.014], pale = sm(0.12, 0.4, 0.2126 * c[0] ** 2.2 + 0.7152 * c[1] ** 2.2 + 0.0722 * c[2] ** 2.2), skin = rgb(h.skin), vivid = 1 - Math.min(...c) / Math.max(...c, 1e-3);   // (a red or a pink one stood darker than the hair it runs into; a fair one shows scalp)
  // (between pale hairs the scalp shows in their shade too. All scalp and no hair, a pale or a red hairline was a card's torn edge on bare skin: seen in the 1v1, 2026-12-26)
  return [0, 1, 2].map((j) => { const own = Math.max(lo[j], Math.pow(c[j], 2.2)) * up * (0.3 + 0.2 * sm(0.03, 0.25, hi) + 0.25 * vivid * sm(0.2, 0.5, hi)); return (own * (1 - 0.25 * pale) + 0.25 * pale * 0.68 * Math.pow(skin[j], 2.2)) * (BETWEEN.has(h.style) ? 1 - (1 - BETWEEN_SHADE) * sm(0.03, 0.2, hi) : 1); }) as RGB;
}
/** How much the painted hairline breaks up hair by hair (0..1): dark hair's is a shadow and reads as one, a fair or a red one's was a smear. */
export function scalpGrain(h: ResolvedHair): number { return sm(0.05, 0.3, Math.pow(Math.max(...rgb(h.colour)), 2.2)); }

/** The colour (linear) of a beard painted on the face: a scalp under pale hair shows its skin, a beard its hairs. */
export function beardInk(h: ResolvedHair): RGB { const c = rgb(h.beardColour), lo = [0.021, 0.0165, 0.014], hi = Math.pow(Math.max(...c), 2.2); return [0, 1, 2].map((j) => Math.max(lo[j], Math.pow(c[j], 2.2)) * (0.48 + 0.2 * sm(0.03, 0.4, hi))) as RGB; }

/**
 * The scene's one hair material: white albedo × the detail texture × vertex colour; two-sided, like the cloth (a curtain's
 * inside is hair). Desktop adds the detail as a normal map and a soft sheen, so the strands catch the light along their
 * length instead of reading as plastic; a phone keeps the albedo detail only (one texture fetch).
 */
export function hairMaterial(scene: Scene, fine = false): PBRMaterial {
  const kept = fine ? materialsFine : materials;
  let m = kept.get(scene);
  if (m && m.getScene() === scene && scene.materials.includes(m)) return m;
  const phone = (scene.metadata as { felTier?: string } | undefined)?.felTier === 'mobile';
  const tex: { albedo: Texture; normal: Texture | null } = fine ? libraryTextures(scene, phone) : detailTextures(scene);
  m = new PBRMaterial(fine ? 'felHairFine' : 'felHair', scene);
  m.albedoColor = Color3.White();
  m.albedoTexture = tex.albedo;
  m.metallic = 0; m.roughness = fine ? 0.82 : 0.62;
  // LightRig.liftBlackMaterials gives a material that glows with nothing 6 % of its flat colour, and this one's is white (the hair's own is in its vertices): black hair on a body
  // that loaded before the lift drew grey (seen 2026-12-25). A trace of its own glow says it is not a black one to lift
  // (and hair this fine has no bright point of its own: with a plain surface's, single hairs in the relief caught the low sun as orange sparks)
  if (fine) { m.emissiveColor = new Color3(0.0004, 0.0003, 0.0003); m.metallicF0Factor = 0.45; new FineHairPlugin(m); }
  // POLISH (2026-10-07): ALPHA TEST, not blending (no sorting, one pass): a vertex's coverage × the texture's dither under
  // the cut is not drawn — feathered beard edges, stubble as fine hairs, ragged hair tips — all in the same one material
  tex.albedo.hasAlpha = true;
  m.useAlphaFromAlbedoTexture = true;
  m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
  m.alphaCutOff = HAIR_ALPHA_CUT;
  // (the library's cards carry the normal of the hair they stand in: turned over for the half seen from behind, a tuft on the dark side was lit by the low sun, as a white flake)
  m.backFaceCulling = false; m.twoSidedLighting = !fine;
  if (!phone) {
    m.bumpTexture = tex.normal;
    if (m.bumpTexture) m.bumpTexture.level = fine ? 0.8 : 0.7;
    m.sheen.isEnabled = !fine; m.sheen.intensity = 0.14; m.sheen.color = new Color3(1, 0.96, 0.9); m.sheen.roughness = 0.5;
  }
  // (art.hairFlow's map is drawn on the old kit's four bands: over this sheet's sixteen it pointed every which way, at a wet 0.46 roughness)
  m.metadata = { felHair: true, tier: phone ? 'mobile' : 'desktop', ...(fine ? { felHairFlow: true } : {}) };
  kept.set(scene, m);
  scene.onDisposeObservable.addOnce(() => kept.delete(scene));
  return m;
}

export interface HairSummary {
  style: string;
  beard: string | null;
  /** the static mesh and the sway mesh (null when the style has none) */
  mesh: Mesh | null;
  sway: Mesh | null;
  verts: number; tris: number; chains: number;
  draws: number;
  rebuilt: boolean;
  /** the hair painted on the scalp under it, and what it was built for */
  skin: HairGeo['skin']; beardSkin: HairGeo['beard']; key: string;
}

function release(st: HairState): void {
  try { st.mesh?.dispose(false, false); } catch { /* gone with the scene */ }
  if (st.sway) { disposeSwingRig(st.sway.rig); try { st.sway.mesh.dispose(false, false); } catch { /* gone */ } }
  st.mesh = null; st.sway = null; st.geo = null; st.geoKey = ''; st.colourKey = '';
}

/** Forget the hair on a body (its meshes go; the baked Hair_* nodes are left as they are). */
export function clearHair(root: TransformNode): void {
  const st = states.get(root);
  if (st) release(st);
}

/** Can this body wear code-built hair? A kit body (the paint body's name) that carries the forge's Hair_* nodes. */
export function canWearBuiltHair(meshes: readonly AbstractMesh[]): boolean {
  const body = bodyMeshOf(meshes);
  return !!body && isPaintBody(body.name) && meshes.some((m) => /^Hair_/.test(m.name));
}

const chainPart = (swing: number, sy: number, bone: 'Head' | 'Neck'): CreatorPart => ({
  id: 'hair', shape: 'strand', bone, pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, sy, 1], colour: '#FFFFFF', finish: 'matte', mirror: false, swing,
});

/** How far down a hanging lock stays with the head (metres), and over how much more the swing comes in. */
const PIN_HOLD = 0.014, PIN_EASE = 0.055;

/** For each vertex of a chain, how high its own lock begins (head frame): one rooted low at the nape starts lower than its neighbours. */
function topsOf(geo: HairGeo, ci: number): Map<number, number> {
  const up = new Map<number, number>(), find = (v: number): number => { let r = v; while (up.get(r) !== r) r = up.get(r)!; while (up.get(v) !== r) { const n = up.get(v)!; up.set(v, r); v = n; } return r; };
  for (let v = 0; v < geo.verts; v++) if (geo.chain[v] === ci) up.set(v, v);
  for (let t = 0; t + 2 < geo.ind.length; t += 3) if (up.has(geo.ind[t])) for (const k of [1, 2]) if (up.has(geo.ind[t + k])) up.set(find(geo.ind[t]), find(geo.ind[t + k]));
  const hi = new Map<number, number>(); for (const v of up.keys()) { const r = find(v); hi.set(r, Math.max(hi.get(r) ?? -9, geo.hf[v * 3 + 1])); }
  return new Map([...up.keys()].map((v) => [v, hi.get(find(v))!]));
}

/** Build the sway mesh: every chain's vertices in its own shape space (y down the chain), on the creator's swing rig. */
function buildSway(root: TransformNode, skeleton: Skeleton, geo: HairGeo, colours: Float32Array, mat: PBRMaterial, name: string, sideOrientation: number, H: HeadField | null = null): HairState['sway'] {
  if (!geo.chains.length) return null;
  const frames = rigFrames(skeleton, root), joints = H?.joints ?? null;
  if (!frames) return null;
  const items: Parameters<typeof buildSwingRig>[1] = [];
  const order: number[] = [];
  // the finished bodies' hair (lane/builder-bar): the top of what hangs stays on the bones the hair over it is on and the swing comes in below, so a turn of the head never shears it
  const pinOn = joints ? ([['Head', joints.head], ['Neck', joints.neck], ['Spine2', joints.spine2]] as const).flatMap(([b, j]) => { const node = j == null ? null : boneNode(skeleton, b), inv = frames.restInv.get(b); return node && inv ? [{ j: j!, node, restNode: inv.clone().invert() }] : []; }) : [];
  geo.chains.forEach((ch, ci) => {
    const node = boneNode(skeleton, ch.attach), bone = findBone(skeleton, ch.attach);
    const restInv = frames.restInv.get(ch.attach);
    if (!node || !bone || !restInv) return;
    const restNode = restInv.clone().invert();
    const toRoot = absRest(bone).clone().invert().multiply(restNode);
    // the chain's frame (skeleton space): +y up the chain (the strand shape hangs along −y), origin at its root
    const d = new Vector3(ch.dir[0], ch.dir[1], ch.dir[2]).normalize();
    const yAx = d.scale(-1);
    let xAx = Vector3.Cross(yAx, Math.abs(yAx.y) < 0.9 ? Vector3.Up() : Vector3.Right()).normalize();
    const zAx = Vector3.Cross(xAx, yAx).normalize();
    xAx = Vector3.Cross(yAx, zAx).normalize();
    const F = Matrix.FromValues(xAx.x, xAx.y, xAx.z, 0, yAx.x, yAx.y, yAx.z, 0, zAx.x, zAx.y, zAx.z, 0, ch.root[0], ch.root[1], ch.root[2], 1);
    const m = F.multiply(toRoot).multiply(restInv);
    const sy = Math.max(0.05, ch.length / 0.1);
    // this chain's vertices and triangles
    const map = new Map<number, number>();
    const positions: number[] = [], normals: number[] = [], indices: number[] = [], cols: number[] = [], own: number[] = [], pin: number[] = [];
    const top = pinOn.length && ch.from == null ? topsOf(geo, ci) : null;
    const ease = ch.from == null ? Math.min(PIN_EASE, 0.8 * ch.length) : PIN_EASE + 0.012;   // (a whole strand that ends sooner only takes part of the swing)
    for (let v = 0; v < geo.verts; v++) {
      if (geo.chain[v] !== ci) continue;
      map.set(v, positions.length / 3);
      own.push(v);
      const px = geo.P[v * 3] - ch.root[0], py = geo.P[v * 3 + 1] - ch.root[1], pz = geo.P[v * 3 + 2] - ch.root[2];
      positions.push(px * xAx.x + py * xAx.y + pz * xAx.z, (px * yAx.x + py * yAx.y + pz * yAx.z) / sy, px * zAx.x + py * zAx.y + pz * zAx.z);
      const nx = geo.N[v * 3], ny = geo.N[v * 3 + 1], nz = geo.N[v * 3 + 2];
      // the rig divides a normal by the part's scale: hand it the scaled-space normal so it comes out right
      normals.push(nx * xAx.x + ny * xAx.y + nz * xAx.z, (nx * yAx.x + ny * yAx.y + nz * yAx.z) * sy, nx * zAx.x + ny * zAx.y + nz * zAx.z);
      if (pinOn.length) {
        const t = Math.max(0, Math.min(1, ((top ? top.get(v)! - PIN_HOLD : ch.from!) - geo.hf[v * 3 + 1]) / ease)), on = 1 - t * t * (3 - 2 * t); const own = top ? 0 : Math.min(1, t * 5);   // (under the jaw a whole strand is the head's alone until the swing has it: the skin there goes over to the neck within 2 cm, and tore it)
        for (const q of pinOn) { let x = 0; for (let k = 0; k < 4; k++) if (geo.W[v * 4 + k] > 0 && geo.J[v * 4 + k] === q.j) x += geo.W[v * 4 + k]; pin.push((x + ((q.j === joints!.head ? 1 : 0) - x) * own) * on); } }
      cols.push(colours[v * 4], colours[v * 4 + 1], colours[v * 4 + 2], colours[v * 4 + 3]);
    }
    for (let t = 0; t + 2 < geo.ind.length; t += 3) {
      const a = map.get(geo.ind[t]), b = map.get(geo.ind[t + 1]), c = map.get(geo.ind[t + 2]);
      if (a != null && b != null && c != null) indices.push(a, b, c);
    }
    if (!indices.length) return;
    // whole strands lie on the back (or the chest): with the head up and the body bent forward they went into it, and the skin over the collar showed in notches between them
    // (straight out from the neck, and the less the further to the side: there it lies over the shoulder, which falls away under it)
    const back = H && ch.from != null ? pinOn.find((q) => q.j === joints!.spine2) : null, by = (A: readonly number[], less: number): number => [0, 1, 2].reduce((q, j) => q + (ch.root[j] - H!.c[j]) * A[j], -less);
    const x = back ? by(H!.X, 0) : 0, z = back ? by(H!.Z, H!.L.neckZ) : 0, r = Math.hypot(x, z) || 1, hold = smooth(0.2, 0.6, Math.abs(z) / r), sx = x * (1 - 0.6 * hold), sr = Math.hypot(sx, z) || 1;
    const off = back ? Vector3.TransformNormal(new Vector3(...([0, 1, 2].map((j) => (H!.X[j] * sx + H!.Z[j] * z) / sr) as [number, number, number])), toRoot) : null, on = off ? { node: back!.node, restNode: back!.restNode, out: [off.x, off.y, off.z] as const, hold } : undefined;
    order.push(...own);
    items.push({ part: chainPart(ch.swing, sy, ch.attach), mirrored: false, m, node, restNode, geo: { positions, normals, indices }, colours: cols, pin: pinOn.length ? pin : undefined, on });
  });
  if (!items.length) return null;
  const { rig, meshes } = buildSwingRig(root, items, () => mat, name, pinOn);
  const mesh = meshes.get('matte') ?? [...meshes.values()][0];
  if (!mesh) { disposeSwingRig(rig); return null; }
  mesh.metadata = { ...(mesh.metadata ?? {}), felHair: true, felHairSway: true, felCreatorPart: false };
  // POLISH (2026-10-07): the swing rig builds positions, normals and colours only — the detail texture needs the UVs (the
  // hanging hair read as flat, untextured planks without them), in the same vertex order
  const uv = new Float32Array(order.length * 2);
  order.forEach((v, i) => { uv[i * 2] = geo.UV[v * 2]; uv[i * 2 + 1] = geo.UV[v * 2 + 1]; });
  mesh.setVerticesData(VertexBuffer.UVKind, uv, false, 2);
  // (its colours may be written again: the swing rig's own buffer takes no second writing, so with only the colour changed the hanging hair kept the old one. Every body, no knob: a repair)
  const own = mesh.getVerticesData(VertexBuffer.ColorKind); if (own) mesh.setVerticesData(VertexBuffer.ColorKind, own, true, 4);
  mesh.hasVertexAlpha = true;
  mesh.sideOrientation = sideOrientation;
  return { rig, mesh, order: Int32Array.from(order) };
}

/**
 * Make the body wear this hair (or none, with null). Idempotent: the same hair changes nothing; a colour change rewrites the
 * colour buffers; any other change swaps the meshes (from the cache when this hair was built before). Returns null for a
 * body it cannot fit (left as it was).
 */
export function syncHair(
  spawn: { root: TransformNode; skeleton?: Skeleton | null; meshes?: readonly AbstractMesh[] },
  hair: ResolvedHair | null,
  /** `fit` (lane/hero-closet): a finished body in parts hands over one rest mesh of itself to be fitted to (finishedRef.shapedRef) */
  opts: { cover?: 'none' | 'compress' | 'hide'; fit?: Mesh; /** the same body before its face was changed */ from?: Mesh } = {},
): HairSummary | null {
  const { root } = spawn;
  if (root.isDisposed()) return null;
  const meshes = (spawn.meshes ?? root.getChildMeshes()).filter((m) => !m.isDisposed());
  let st = states.get(root);
  if (!hair || !(opts.fit || canWearBuiltHair(meshes))) { if (st) release(st); return null; }
  const body = opts.fit ?? bodyMeshOf(meshes)!;
  const F = clothFieldOf(body);
  const H0 = F && body.skeleton ? headFieldOf(body) : null, H = H0 && opts.from ? withPlainOf(H0, body, headFieldOf(opts.from), opts.from) : H0;
  if (!F || !H || !body.skeleton) { if (st) release(st); return null; }
  if (!st) { st = { mesh: null, sway: null, geoKey: '', colourKey: '', geo: null, hooked: false }; states.set(root, st); }
  if (!st.hooked) { st.hooked = true; const s = st; root.onDisposeObservable.addOnce(() => { release(s); states.delete(root); }); }
  // the baked nodes go: every style is built here
  for (const m of meshes) if (/^Hair_/.test(m.name)) m.isVisible = false;
  // under a raised hood or a helmet the hair is off (a covering too); the beard stays
  const cover = opts.cover ?? 'none';
  const coach = faceMorphsOn() && hair.coachCoily === true && isKitCoachHairBody(meshes);
  const eff: ResolvedHair = cover === 'hide' ? { ...hair, style: 'Bald', acc: [] } : coach ? { ...hair, style: 'Bald' } : hair;
  const summary = (rebuilt: boolean): HairSummary => {
    const s = st!;
    root.metadata = { ...(root.metadata ?? {}), felHair: { style: eff.style, beard: eff.beard, verts: s.geo?.verts ?? 0, tris: s.geo?.tris ?? 0, chains: s.geo?.chains.length ?? 0 } };
    return {
      style: eff.style, beard: eff.beard, mesh: s.mesh, sway: s.sway?.mesh ?? null, verts: s.geo?.verts ?? 0, tris: s.geo?.tris ?? 0,
      chains: s.geo?.chains.length ?? 0, draws: (s.mesh ? 1 : 0) + (s.sway ? 1 : 0), rebuilt, skin: s.geo?.skin ?? null, beardSkin: s.geo?.beard ?? null, key: s.geoKey,
    };
  };
  if (eff.style === 'Bald' && !eff.beard) { release(st); return summary(false); }
  const tier = hairTierOf(root), fine = !!opts.fit && !HELD_BACK.has(eff.style);
  const { key, geo } = hairGeometry(H, eff, { tier, cover: cover === 'compress' ? 'compress' : 'none', sway: true, winding: F.winding, follow: readHairFollow(), fine });
  const colourKey = hairColourKey(eff);
  const scene = root.getScene();
  const mat = hairMaterial(scene, fine);
  let rebuilt = false;
  if (st.geoKey !== key || !st.mesh || st.mesh.isDisposed()) {
    release(st);
    const colours = hairColours(geo, H, eff, fine);
    // the static mesh: every vertex not on a chain
    const map = new Int32Array(geo.verts).fill(-1);
    let nv = 0;
    for (let v = 0; v < geo.verts; v++) if (geo.chain[v] < 0) map[v] = nv++;
    const s = H.local.scale, o = H.local.offset;
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), J = new Float32Array(nv * 4), W = new Float32Array(nv * 4), col = new Float32Array(nv * 4);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let v = 0; v < geo.verts; v++) {
      const i = map[v]; if (i < 0) continue;
      for (let k = 0; k < 3; k++) {
        const p = (geo.P[v * 3 + k] - o[k]) / s;
        pos[i * 3 + k] = p; nrm[i * 3 + k] = geo.N[v * 3 + k];
        if (p < lo[k]) lo[k] = p; if (p > hi[k]) hi[k] = p;
      }
      uv[i * 2] = geo.UV[v * 2]; uv[i * 2 + 1] = geo.UV[v * 2 + 1];
      for (let k = 0; k < 4; k++) { J[i * 4 + k] = geo.J[v * 4 + k]; W[i * 4 + k] = geo.W[v * 4 + k]; col[i * 4 + k] = colours[v * 4 + k]; }
    }
    const ind: number[] = [];
    for (let t = 0; t + 2 < geo.ind.length; t += 3) {
      const a = map[geo.ind[t]], b = map[geo.ind[t + 1]], c = map[geo.ind[t + 2]];
      if (a >= 0 && b >= 0 && c >= 0) ind.push(a, b, c);
    }
    if (nv && ind.length) {
      const mesh = new Mesh(`HairBuilt_${root.name}`, scene);
      const vd = new VertexData();
      vd.positions = pos; vd.normals = nrm; vd.uvs = uv; vd.indices = ind; vd.matricesIndices = J; vd.matricesWeights = W;
      vd.applyToMesh(mesh, false);
      mesh.setVerticesData(VertexBuffer.ColorKind, col, true, 4);
      mesh.useVertexColors = true; mesh.hasVertexAlpha = true;   // the coverage the alpha test dithers (hairMaterial)
      mesh.skeleton = body.skeleton; mesh.numBoneInfluencers = 3;
      mesh.sideOrientation = body.sideOrientation;
      mesh.parent = body.parent;
      mesh.position.copyFrom(body.position);
      mesh.rotationQuaternion = body.rotationQuaternion?.clone() ?? null;
      mesh.rotation.copyFrom(body.rotation);
      mesh.scaling.copyFrom(body.scaling);
      mesh.isPickable = false; mesh.checkCollisions = false; mesh.doNotSerialize = true;
      mesh.receiveShadows = body.receiveShadows;
      mesh.material = mat;
      mesh.metadata = { felHair: true, felNoShapeCache: true };
      // culled on its bind box: the body's, grown to the hair (an afro stands above the head)
      const bi = body.getBoundingInfo();
      const mn = Vector3.Minimize(bi.minimum, new Vector3(lo[0], lo[1], lo[2])), mx = Vector3.Maximize(bi.maximum, new Vector3(hi[0], hi[1], hi[2]));
      mesh.setBoundingInfo(new BoundingInfo(mn, mx, mesh.computeWorldMatrix(true)));
      st.mesh = mesh;
    }
    st.sway = buildSway(root, body.skeleton, geo, colours, mat, `HairSway_${root.uniqueId}`, body.sideOrientation, opts.fit ? H : null);
    st.geo = geo; st.geoKey = key; st.colourKey = colourKey;
    rebuilt = true;
  } else if (st.colourKey !== colourKey) {
    const colours = hairColours(geo, H, eff, fine);
    if (st.mesh) {
      const out = new Float32Array(st.mesh.getTotalVertices() * 4);
      let i = 0;
      for (let v = 0; v < geo.verts; v++) if (geo.chain[v] < 0) { out.set(colours.subarray(v * 4, v * 4 + 4), i * 4); i++; }
      st.mesh.updateVerticesData(VertexBuffer.ColorKind, out);
    }
    if (st.sway) {
      const out = new Float32Array(st.sway.order.length * 4);
      st.sway.order.forEach((v, i) => out.set(colours.subarray(v * 4, v * 4 + 4), i * 4));
      st.sway.mesh.updateVerticesData(VertexBuffer.ColorKind, out);
    }
    st.colourKey = colourKey;
  }
  void isCovering;
  return summary(rebuilt);
}
