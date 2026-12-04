// HAIR FLOW (art phase 1, lane/art-p1, owner 2026-12-04; docs/PLAN-ART-10PHASE.md phase 1 "Hair: the flow highlight on desktop").
// Knob `art.hairFlow` (0 = as before). Desktop and TV only: a phone keeps today's hair exactly (no anisotropy, PLAN-ART's phone bar).
//
// Real hair does not shine like a plastic shell: each strand throws its highlight in a thin cone, so the head carries a BAND of light
// running ACROSS the strands, broken strand by strand. Babylon's PBR anisotropy stretches the specular along its direction, so the
// direction is ACROSS the strands, and a flow map (RG: the direction's turn, B: its strength) breaks the band along them.
//
//   code-built hair (renderHair: the Creator's styles, every guest's hero): the scene's one hair material had a sheen and NO
//     anisotropy. Its UVs run v along the strand, u across (renderHair.hairDetailHeight: four bands, streaks, a plait, coils, plain),
//     so the flow map is drawn on the same four bands: streaks — across, wandering with the strand, strength by strand; the plait —
//     across each crossing's diagonal; coils — weak (a coil has no long run to stretch along); plain — across.
//   card hair (the kit file's and the rivals' MakeHuman `hair.*` cards): anisotropy was on (skinShading, 0.6) with no direction map,
//     so the band was a smooth ring. A tiling strand map breaks it; the cards' strands run down v (MakeHuman's hair textures), so
//     across is the default direction (1, 0). The cards' roughness drops from 0.5 to HAIR_CARD_ROUGHNESS so the band reads.
//
// Both materials are set at spawn (inside the load): the anisotropy define and the texture are compiled then, never mid-play.

import { Engine, PBRMaterial, RawTexture, Texture } from '@babylonjs/core';
import type { AbstractMesh, Scene } from '@babylonjs/core';
import { DETAIL_W, DETAIL_H } from './renderHair';

/** The code-built hair's highlight: anisotropy strength (0..1) and the roughness the band is drawn at (was 0.62, no anisotropy). */
export const HAIR_ANISO = 0.75;
export const HAIR_ROUGHNESS = 0.46;
/** The cards' anisotropy and roughness (were 0.6 and 0.5). */
export const HAIR_CARD_ANISO = 0.8;
export const HAIR_CARD_ROUGHNESS = 0.42;
/** The tiling strand map for the cards: its size and how many times it repeats across a card's UV. */
export const CARD_FLOW_SIZE = 128;
export const CARD_FLOW_TILE = 6;

const h1 = (x: number): number => { const s = Math.sin(x * 127.1) * 43758.5453; return s - Math.floor(s); };
const n1 = (x: number): number => { const i = Math.floor(x), f = x - i, t = f * f * (3 - 2 * f); return h1(i) * (1 - t) + h1(i + 1) * t; };

/** One texel of a flow map: the direction's turn (an angle, radians, 0 = across the strands) and the strength 0..1. */
export interface FlowTexel { turn: number; strength: number }

/** Pure: the code-built hair's flow at (u, v) of its detail layout (u 0..1 over the four bands, v 0..1 along the strand). */
export function codeHairFlow(u: number, v: number): FlowTexel {
  const band = Math.min(3, Math.floor(u * 4)), bu = u * 4 - band;
  if (band === 0) {
    // streaks: the strand wanders a little along its length (renderHair's own wander), the band follows it; strength by strand
    const k = bu * 26 + 0.6 * Math.sin(v * Math.PI * 2 + bu * 9);
    const turn = 0.6 * Math.cos(v * Math.PI * 2 + bu * 9) * (Math.PI * 2 / 26) * 4;
    return { turn, strength: 0.55 + 0.45 * n1(k * 1.7 + 3) };
  }
  if (band === 1) {
    // a plait: each crossing's strands run on the chevron's diagonal; across it is ±60° from across the tube
    const side = bu < 0.5 ? 1 : -1;
    return { turn: side * 1.05, strength: 0.7 + 0.3 * n1(bu * 30 + v * 7) };
  }
  if (band === 2) return { turn: 0, strength: 0.25 };   // coils: no long run to stretch the light along
  return { turn: 0, strength: 0.6 };
}

/** Pure: the cards' tiling strand map at (u, v) in its tile: across, with a slight per-strand turn and strength. */
export function cardHairFlow(u: number, v: number): FlowTexel {
  const k = u * 40 + 0.5 * Math.sin(v * Math.PI * 2 + u * 13);
  return { turn: 0.18 * (n1(k * 0.7 + 11) - 0.5), strength: 0.45 + 0.55 * n1(k) };
}

/** Pure: a flow texel as the RGB bytes Babylon reads (RG = the direction × 0.5 + 0.5 in tangent space, B = strength). */
export function flowBytes(t: FlowTexel): [number, number, number] {
  const c = Math.cos(t.turn), s = Math.sin(t.turn);
  const b = (x: number) => Math.max(0, Math.min(255, Math.round((x * 0.5 + 0.5) * 255)));
  return [b(c), b(s), Math.max(0, Math.min(255, Math.round(t.strength * 255)))];
}

const maps = new WeakMap<Scene, { code: RawTexture; card: RawTexture }>();

function makeMap(scene: Scene, w: number, h: number, at: (u: number, v: number) => FlowTexel, name: string, wrapU: number): RawTexture {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, g, b] = flowBytes(at((x + 0.5) / w, (y + 0.5) / h));
    const i = (y * w + x) * 4; data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
  }
  const t = new RawTexture(data, w, h, Engine.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  t.name = name;
  t.wrapU = wrapU; t.wrapV = Texture.WRAP_ADDRESSMODE;
  return t;
}

/** The scene's two flow maps (made once per scene: 256×128 and 128×128 RGBA, ~0.2 MB together with mips). */
export function hairFlowMaps(scene: Scene): { code: RawTexture; card: RawTexture } {
  const have = maps.get(scene);
  if (have && have.code.getInternalTexture() && have.card.getInternalTexture()) return have;
  const out = {
    code: makeMap(scene, DETAIL_W, DETAIL_H, codeHairFlow, 'felHairFlow', Texture.CLAMP_ADDRESSMODE),
    card: makeMap(scene, CARD_FLOW_SIZE, CARD_FLOW_SIZE, cardHairFlow, 'felHairCardFlow', Texture.WRAP_ADDRESSMODE),
  };
  out.card.uScale = CARD_FLOW_TILE; out.card.vScale = CARD_FLOW_TILE;
  maps.set(scene, out);
  scene.onDisposeObservable.addOnce(() => maps.delete(scene));
  return out;
}

const isCodeHair = (m: PBRMaterial): boolean => !!(m.metadata as { felHair?: boolean } | null)?.felHair;
const isCardHair = (m: PBRMaterial): boolean => m.name.toLowerCase().startsWith('hair');

/**
 * Give a body's hair materials the flowing highlight (idempotent per material). `meshes` is everything the body wears (the code-built
 * hair's meshes included). Returns how many materials it set. Never on a phone: the caller passes the tier.
 */
export function applyHairFlow(meshes: readonly AbstractMesh[], scene: Scene, tier: string): number {
  if (tier === 'mobile') return 0;
  let n = 0;
  const seen = new Set<PBRMaterial>();
  for (const m of meshes) {
    const mat = m.material;
    if (!(mat instanceof PBRMaterial) || seen.has(mat)) continue;
    seen.add(mat);
    if ((mat.metadata as { felHairFlow?: boolean } | null)?.felHairFlow) { n++; continue; }
    const code = isCodeHair(mat);
    if (!code && !isCardHair(mat)) continue;
    let flow: RawTexture;
    try { flow = code ? hairFlowMaps(scene).code : hairFlowMaps(scene).card; } catch { continue; }   // a canvas-less runtime
    mat.anisotropy.isEnabled = true;
    mat.anisotropy.intensity = code ? HAIR_ANISO : HAIR_CARD_ANISO;
    mat.anisotropy.texture = flow;
    mat.roughness = code ? HAIR_ROUGHNESS : HAIR_CARD_ROUGHNESS;
    mat.metadata = { ...(mat.metadata ?? {}), felHairFlow: true };
    n++;
  }
  return n;
}
