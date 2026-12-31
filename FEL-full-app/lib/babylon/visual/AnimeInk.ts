// AnimeInk — NEW (M59). The third leg of the anime style pass: INK LINES
// and CEL MATERIALS. Babylon's outline renderer re-draws a mesh expanded
// along its normals behind itself — on characters that reads as the drawn
// contour line of cel animation. Plus a material flattening pass that kills
// photoreal specular shine (cel shading holds flat color; glints come from
// the rim light, not glossy materials).
//
// ZERO-WIRING DESIGN: autoInk(scene) watches new meshes and inks every
// SKINNED mesh automatically (skinned = a character, in every FEL mode).
// Venue/prop meshes keep their painted look — anime backgrounds are
// painterly, characters are inked, which is exactly the classic cel-over-
// background contrast.

import { showcaseNoInk } from '../scene/showcaseHook';   // lane/rich-look (art.showcaseCourt, 0 = as before)
import '@babylonjs/core/Rendering/outlineRenderer';     // side-effect: enables mesh.renderOutline
import { Color3, ShaderStore, VertexBuffer } from '@babylonjs/core';
import type { AbstractMesh, PBRMaterial, Scene, StandardMaterial } from '@babylonjs/core';
import { sceneModeId } from '../scene/lookPolicy';
import { phoneSkipsInk, PHONE_INK_TRIM } from '../scene/phoneCasters';
import { urlLook } from '../scene/QualityTier';
import { feel } from '@/lib/feel-panel/feel';
import { findBone } from '../anim/boneLookup';
import { duelThinInk } from './duelRivalClean';
import { inLockedMode } from '../core/runningMode';
import { EYES_LINE, eyesWidth, keepEyesClear } from './inkEyes';

const INK_COLOR = Color3.FromHexString('#1a1230');      // deep indigo, softer than pure black
export const INK_WIDTH = 0.015;

// ── THE INK DECISION (visual-foundation A9.6, 2026-10-06) ─────────────────────────────────────────────────────────────
//
// The audit's style clash: a fixed 0.015 m inverted hull is ~7 px of black at a 3 m close-up on a 1080p screen, drawn
// around a photoreal Meshy scan standing in a photographed venue. The anime/party modes are built for that line and keep
// it. The photoreal sports keep a CONTOUR — the silhouette separation is still worth having on a TV — but its width
// follows the camera distance so it stays about one pixel at any range, and never exceeds the anime width.
//
//   anime     the fixed line, exactly as before (combat, party, dance, quiz, the toy racers; any mode not listed)
//   distance  ~1.25 px at 1080p wherever the body is (the sports)
//   off       no line at all (and half the character draws) — for a mode pass that wants it; `?ink=` tries any style
export type InkStyle = 'anime' | 'distance' | 'off';

/** The photoreal sports (keyed by ModeDefinition.modeId). Unlisted modes are 'anime'. */
export const INK_STYLE_BY_MODE: Readonly<Record<string, InkStyle>> = {
  dunk: 'distance', dunkduel: 'distance', onevone: 'distance', threevthree: 'distance', threepoint: 'distance',
  tennis: 'distance', tiebreak: 'distance', volleyball: 'distance', golf: 'distance', baseball: 'distance', derby: 'distance',
  soccer: 'distance', football: 'distance', sprint: 'distance', skateboard: 'distance', snowboard: 'distance',
  surf: 'distance', bigair: 'distance', freerun: 'distance',
};

/** Ink width per metre of camera distance: ~1.25 px at 1080p through the game's ~0.8 rad vertical field of view. */
export const INK_PER_METRE = 0.0009;
/** Never thinner than this (a hull that collapses to nothing z-fights its own body). */
export const INK_MIN = 0.002;

function parseInkStyle(v: unknown): InkStyle | null {
  return v === 'anime' || v === 'distance' || v === 'off' ? v : null;
}

/** The ink style a mode mounts with: `?ink=` for one load (the owner's A/B), else the table, else anime.
 *  `?look=legacy` is the pre-pass look: anime everywhere. */
export function inkStyleFor(modeId: string, search: string | null = typeof window !== 'undefined' ? window.location.search : null): InkStyle {
  const q = search ? new URLSearchParams(search) : null;
  if (q?.get('look') === 'legacy') return 'anime';
  return parseInkStyle(q?.get('ink')) ?? (showcaseNoInk(modeId) ? 'off' : null) ?? storyInkStyle(modeId) ?? (duelThinInk(modeId) ? 'distance' : null) ?? INK_STYLE_BY_MODE[modeId] ?? 'anime';   // art.duelRivalClean (0 = the table alone)
}

// ── THE PEOPLE OF THE STORY AND THE CITY WITHOUT THE THICK PURPLE LINE (lane/story-people, for the owner to see first) ──
// The story, the Coast, the Sanctuary, the hub and the city are in no table above, so everybody there wears the fixed 15 mm anime line, purple once the evening's light is on the screen. `art.storyInk`: 0 = as before;
// 1 = the sports' line, about a pixel wide, none on the head, nearly black; 2 = no line. Read once, at mount. A glowing edge that a fight puts on a body (ChiRim.ts) is not this line and keeps its width.
export const STORY_INK = 2;   // 0 -> 2: the owner, 2026-12-30, "Yes, whole game" to the court with no cartoon outline
export const STORY_INK_MODES: ReadonlySet<string> = new Set(['adventure', 'coast_zone', 'sanctuary', 'venice_hub', 'city']);
export const STORY_INK_HEX = '#0c0b0d';
export const readStoryInk = (): number => urlLook('art.storyInk') ?? feel('art.storyInk', STORY_INK);
export function storyInkStyle(modeId: string, v: number = readStoryInk()): InkStyle | null { return !STORY_INK_MODES.has(modeId) || !(v >= 0.5) ? null : v >= 1.5 ? 'off' : 'distance'; }

/** The hull width for a body `distance` metres from the camera. Pure. */
export function inkWidthAt(style: InkStyle, distance: number): number {
  if (style === 'off') return 0;
  if (style === 'anime' || !Number.isFinite(distance)) return INK_WIDTH;
  return Math.min(INK_WIDTH, Math.max(INK_MIN, distance * INK_PER_METRE));
}

// ── THE INK OFF THE HEAD (art-p1, owner 2026-12-04: "The ink outline on faces in the sports modes: OFF on heads, behind a switch") ──
//
// The close-ups of the art audit (docs/PLAN-ART-10PHASE.md, `-face`) showed the contour as a purple line round the whole head, which
// reads as a cartoon on a realistic face; VISUAL-PASS A9.6 asked for the call and the owner made it. The head is not a mesh of its own
// (the kit body is one skinned mesh, head included), so the line is taken off the head IN THE HULL: the outline renderer's vertex
// shader is given one more line that shrinks the hull's push-out by the vertex's weight on the Head bone (Head 100 % = no hull,
// i.e. the hull lies on the skin and the renderer's negative depth offset hides it; the neck fades it in). The bone is passed in the
// renderer's own `offset` uniform, so no new uniform, define or shader variant exists: a NEGATIVE width means "head off" and carries
// the bone index in its integer part (`-(index + width)`; every width is < 1 m). A positive width — every party mode, and the
// sports with the switch at 0 — runs the line exactly as before.
// A part that hangs on the head alone (the eyes, the baked hair, the brows) draws no hull at all (one draw less each).
// `art.inkHeadOff` (0 = today). WebGPU (the `?engine=webgpu` trial) has its own WGSL outline shader, which is not patched: there only
// the head-only parts drop their line.
export const INK_HEAD_OFF = 1;
export const readInkHeadOff = (): number => urlLook('art.inkHeadOff') ?? feel('art.inkHeadOff', INK_HEAD_OFF);

// ── THE SOFTER LINE IN DAYLIGHT (lane/fel-quality-phase1, Track 1 quick win T1.7) ────────────────────────────────────────────────────
//
// The deep indigo line (#1a1230) reads as a harsh purple halo round a body standing in full daylight. With `art.inkDaylightSoft` on, a
// scene mounted in a DAYLIGHT mood (daylight, alpine, overcast) draws a neutral dark slate line (#2b2f3a), and the fixed anime line is
// 0.012 m instead of 0.015 m. The distance style keeps its width (it is already about a pixel). Golden hour, dusk, the night game, the
// indoor arena and the dojo keep the indigo line at full width: the silhouette there must stay crisp. `?look=legacy` keeps today's line.
// The line is opaque either way (the outline renderer draws no alpha). Picked once, when autoInk mounts. 0 = today everywhere.
export const INK_DAYLIGHT_SOFT = 0;
export const readInkDaylightSoft = (): number => urlLook('art.inkDaylightSoft') ?? feel('art.inkDaylightSoft', INK_DAYLIGHT_SOFT);
export const INK_DAYLIGHT_MOODS: ReadonlySet<string> = new Set(['daylight', 'alpine', 'overcast']);
export const INK_HEX = '#1a1230', INK_DAYLIGHT_HEX = '#2b2f3a';
export const INK_DAYLIGHT_WIDTH = 0.012;
const INK_DAYLIGHT_COLOR = Color3.FromHexString(INK_DAYLIGHT_HEX);
export interface InkLook { color: Color3; hex: string; width: number }
const INK_LOOK: InkLook = { color: INK_COLOR, hex: INK_HEX, width: INK_WIDTH };
const INK_LOOK_STORY: InkLook = { color: Color3.FromHexString(STORY_INK_HEX), hex: STORY_INK_HEX, width: INK_WIDTH };
const INK_LOOK_DAYLIGHT: InkLook = { color: INK_DAYLIGHT_COLOR, hex: INK_DAYLIGHT_HEX, width: INK_DAYLIGHT_WIDTH };
/** The mood a scene was lit in, noted by the look stack before it inks (a note beside the scene, not on it: nothing else can see it). */
const inkMoods = new WeakMap<object, string>();
export function noteInkMood(scene: object, mood: string): void { inkMoods.set(scene, mood); }
export const inkMoodOf = (scene: object): string | null => inkMoods.get(scene) ?? null;
/** The line's colour and anime width for a scene's mood. Pure but for the default reads (the switch, the URL). */
export function inkLookFor(mood: string | null | undefined, on: boolean = readInkDaylightSoft() >= 0.5,
  search: string | null = typeof window !== 'undefined' ? window.location.search : null): InkLook {
  if (!on || !mood || !INK_DAYLIGHT_MOODS.has(mood)) return INK_LOOK;
  if (search && new URLSearchParams(search).get('look') === 'legacy') return INK_LOOK;
  return INK_LOOK_DAYLIGHT;
}

const OUTLINE_VS = 'outlineVertexShader';
const OUTLINE_LINE = 'vec3 offsetPosition=positionUpdated+(normalUpdated*offset);';
/** The hull line with the head mask (see above). Bone weights only exist with NUM_BONE_INFLUENCERS > 0. */
const OUTLINE_PATCH = `float felInkOff=offset;
if (offset<0.0) {
float felA=-offset;float felHb=floor(felA);felInkOff=felA-felHb;
#if NUM_BONE_INFLUENCERS>0
float felHw=dot(matricesWeights,vec4(equal(matricesIndices,vec4(felHb))));
#if NUM_BONE_INFLUENCERS>4
felHw+=dot(matricesWeightsExtra,vec4(equal(matricesIndicesExtra,vec4(felHb))));
#endif
felInkOff*=1.0-smoothstep(0.35,0.85,felHw);
#endif
}
vec3 offsetPosition=positionUpdated+(normalUpdated*felInkOff);`;

// ── THE HULL NOT TOWARD YOU (lane/homes-cities, 2026-12-29: "the woman in the armchair has red eyes") ──
//
// After the body Babylon draws the hull once more into the depth buffer alone, so that nothing drawn later paints over the line. That hull
// swells toward the camera too: 15 mm in front of the skin, across the eye sockets. The eyeballs are drawn after it and lost to it, so in
// every mode with the fixed line you looked at the red insides of the sockets, standing or seated, on a phone and on a computer.
// The line is only ever seen at the body's edge. So where the skin faces you the hull lies on the skin, and it swells to its full width
// where the skin turns away. (`viewProjection * (n, 0)`: its w is how far the normal points away from the camera.) [TUNE] FACING
export const INK_FACING = [-0.15, 0.15] as const;
const OUTLINE_WORLD = 'vec4 worldPos=finalWorld*vec4(offsetPosition,1.0);';
const FACING_PATCH = `vec3 felInkN=normalize(mat3(finalWorld)*normalUpdated);
float felInkF=-(viewProjection*vec4(felInkN,0.0)).w;
vec3 felInkP=mix(offsetPosition,positionUpdated,smoothstep(${INK_FACING[0].toFixed(2)},${INK_FACING[1].toFixed(2)},felInkF));
`;

/** Pure: the outline vertex source with the head mask and, but for `facing` false, the facing rule in (idempotent; a line of Babylon's that is not found stays as it is). */
export function patchOutlineSource(src: string, facing = true): string {
  if (src.includes('felInkOff') || !src.includes(OUTLINE_LINE)) return src;
  const masked = src.replace(OUTLINE_LINE, OUTLINE_PATCH); return facing ? faceHull(masked) : masked;
}
const faceHull = (src: string): string => eyesWidth(src).replace(OUTLINE_WORLD, `${FACING_PATCH}${EYES_LINE}${OUTLINE_WORLD.replace('offsetPosition', 'felInkP')}`);

/**
 * Patch Babylon's GLSL outline vertex shader in the shader store, now and whenever it is (re)registered — Babylon 9 imports it on
 * first use, after this module has loaded. Returns whether the line was found (a Babylon upgrade that renames it leaves the hull
 * as it was; AnimeInk.test pins the real source). A locked mode (scene/lookPolicy.ts) is handed the line as it was before the facing rule: each game
 * makes an engine of its own, so the source is read again for each.
 */
export function installInkHeadMask(): boolean {
  const store = ShaderStore.ShadersStore as Record<string, string>;
  const d = Object.getOwnPropertyDescriptor(store, OUTLINE_VS);
  if (!d?.set) {
    let cur: string | undefined, was: string | undefined;
    const take = (v: string | undefined): void => { cur = typeof v === 'string' ? patchOutlineSource(v) : v; was = typeof v === 'string' ? patchOutlineSource(v, false) : v; };
    take(store[OUTLINE_VS]);
    Object.defineProperty(store, OUTLINE_VS, {
      configurable: true, enumerable: true,
      get: () => (inLockedMode() ? was : cur),
      set: take,
    });
  }
  const now = store[OUTLINE_VS];
  return typeof now !== 'string' || now.includes('felInkOff');
}
installInkHeadMask();

/** Pure: the `outlineWidth` that tells the patched hull to leave out bone `headIndex` (see above). */
export const headOffWidth = (width: number, headIndex: number): number => -(Math.max(0, Math.floor(headIndex)) + Math.min(0.999, Math.max(0, width)));

/** How a skinned part sits on the head: 'all' (every vertex fully on the Head bone: draw no hull), 'some', or 'none'; with the
 *  Head bone's index in the part's skeleton (-1 when the rig has none). Reads the part's bone weights once. */
export function headShare(m: AbstractMesh): { share: 'all' | 'some' | 'none'; index: number } {
  const sk = m.skeleton;
  const bone = sk ? findBone(sk, 'Head') : undefined;
  if (!sk || !bone) return { share: 'none', index: -1 };
  const index = bone.getIndex();
  const mi = m.getVerticesData(VertexBuffer.MatricesIndicesKind), mw = m.getVerticesData(VertexBuffer.MatricesWeightsKind);
  if (!mi || !mw) return { share: 'none', index };
  let all = true, some = false;
  for (let v = 0; v < mw.length; v += 4) {
    let w = 0;
    for (let k = 0; k < 4; k++) if (mi[v + k] === index) w += mw[v + k];
    if (w >= 0.35) some = true;
    if (w < 0.99) all = false;
    if (some && !all) break;
  }
  return { share: all ? 'all' : some ? 'some' : 'none', index };
}

/** Ink one character's meshes + flatten their materials to cel. */
export function inkCharacter(meshes: AbstractMesh[], style: InkStyle = 'anime', look: InkLook = INK_LOOK): void {
  for (const m of meshes) {
    m.renderOutline = style !== 'off';
    m.outlineColor = look.color;
    m.outlineWidth = style === 'off' ? 0 : look.width;
    const mat = m.material as (StandardMaterial & PBRMaterial) | null;
    if (!mat) continue;
    // cel flattening — no glossy hotspots; the rim light supplies the glint
    if ((mat as StandardMaterial).specularColor) (mat as StandardMaterial).specularColor = Color3.Black();
    // Phase 2 (2026-09-02): the skin-shading pass tunes roughness, sheen and
    // subsurface per material and flags them; flattening those again here
    // undid the whole pass (measured roughness 0.95 on skin). The contour
    // line stays on every character; only untuned materials get cel-flattened.
    if ((m.material as { metadata?: { felShaded?: boolean } } | null)?.metadata?.felShaded) continue;
    if ((mat as PBRMaterial).metallic !== undefined) {
      (mat as PBRMaterial).metallic = 0;
      (mat as PBRMaterial).roughness = 0.95;
    }
  }
}

/** Mount once per scene (ModeHarness, right after scene creation): every
 *  skinned mesh that ever spawns — hero, rivals, mobs, the Yeti — gets
 *  inked automatically, existing and future. Returns a disposer.
 *  `style` (A9.6): the mode's ink — see INK_STYLE_BY_MODE; the default is the anime line every caller had. */
export function autoInk(scene: Scene, style: InkStyle = 'anime', tier: string = (scene.metadata as { felTier?: string } | null)?.felTier ?? 'desktop', mood: string | null = inkMoodOf(scene)): () => void {
  const look = storyInkStyle(sceneModeId(scene) ?? '') ? INK_LOOK_STORY : inkLookFor(mood);   // art.storyInk; T1.7 (art.inkDaylightSoft, 0 = the indigo line everywhere): read once, at mount
  // art-p1: the sports' contour leaves the head (INK_HEAD_OFF above); the anime line is untouched. Read once, at mount.
  const headOff = style === 'distance' && readInkHeadOff() >= 0.5;
  const webgpu = !!(scene.getEngine() as { isWebGPU?: boolean }).isWebGPU;
  const headIndex = new WeakMap<AbstractMesh, number>();
  // The outline is an inverted hull drawn with depth: on a body wearing FITTED
  // garments the body's hull buried anything tighter than the ink width — the
  // kit hero played bare-legged (measured 2026-09-04; the Closet, which has no
  // ink, showed the shorts). A NEGATIVE polygon offset pushes every hull behind
  // the surfaces it wraps, so tight cloth wins the depth test while the contour
  // still shows at the silhouette. Trials: +8 speckled, −6 near-clean, −12 clean.
  const outline = scene.getOutlineRenderer();
  outline.zOffset = -12;
  outline.zOffsetUnits = -48;
  keepEyesClear(scene);   // lane/story-people: no red in the whites of the eyes
  const seen = new WeakSet<AbstractMesh>();
  const inked: AbstractMesh[] = [];
  const tryInk = (m: AbstractMesh): void => {
    if (seen.has(m) || !m.skeleton || (m.metadata as { felNoInk?: boolean } | null)?.felNoInk) return;   // art-p1: the brows and lashes
    seen.add(m);
    // hoops-p08: a phone draws no contour for a part inside a bigger part's (phoneCasters.phoneSkipsInk: eyes, sole, sock, accessories)
    let st: InkStyle = phoneSkipsInk(m.name, m.material?.name, tier, feel('perf.phoneInkTrim', PHONE_INK_TRIM)) ? 'off' : style;
    if (headOff && st !== 'off') {
      // the Creator's code-built hair is hair whatever its weights say (measured on the phone rig: its hull kept the full line round
      // the hero's head — its bone indices are its own head field's, not read back here)
      const h = (m.metadata as { felHair?: boolean } | null)?.felHair ? { share: 'all' as const, index: -1 } : headShare(m);
      if (h.share === 'all') st = 'off';
      else if (h.share === 'some' && !webgpu) headIndex.set(m, h.index);
    }
    inkCharacter([m], st, look); if (look === INK_LOOK_STORY) m.outlineColor = look.color.clone();   // (one body's glowing edge is not everybody's)
    if (!m.renderOutline) return;
    if (style === 'distance') inked.push(m);
  };
  for (const m of scene.meshes) tryInk(m);
  const obs = scene.onNewMeshAddedObservable.add((m) => {
    // skeletons attach slightly after mesh add on instantiate — check next frame
    scene.onBeforeRenderObservable.addOnce(() => tryInk(m));
  });
  // 'distance': re-width each inked body from the active camera every frame (a few dozen meshes at most)
  const follow = style === 'distance' ? scene.onBeforeRenderObservable.add(() => {
    const cam = scene.activeCamera;
    if (!cam) return;
    const eye = cam.globalPosition;
    for (let i = inked.length - 1; i >= 0; i--) {
      const m = inked[i];
      if (m.isDisposed()) { inked.splice(i, 1); continue; }
      if (look === INK_LOOK_STORY && !m.outlineColor.equals(look.color)) continue;   // a fight's glowing edge
      const c = m.getBoundingInfo().boundingSphere.centerWorld;
      const w = inkWidthAt(style, Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z));
      const hi = headOff ? headIndex.get(m) : undefined;
      m.outlineWidth = hi === undefined ? w : headOffWidth(w, hi);
    }
  }) : null;
  return () => {
    scene.onNewMeshAddedObservable.remove(obs);
    if (follow) scene.onBeforeRenderObservable.remove(follow);
  };
}

// WIRING (ModeHarness, once per mode load — one line):
//   const uninke = autoInk(scene);      // ... call uninke() on mode dispose
// Or, for explicit control, call inkCharacter(spawn.meshes) after each
// CharacterLibrary.spawn instead. Either path, not both (both is harmless
// but redundant).
