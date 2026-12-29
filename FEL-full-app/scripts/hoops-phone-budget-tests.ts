#!/usr/bin/env -S npx tsx
// HOOPS PHONE BUDGET GUARD (hoops-p08, 2026-11-12) — no hoops mode can grow past its phone budget unnoticed again.
//
// WHY. docs/HOOPS-AAA-GAP-SHOW.md §3.9: 3v3 and 3-Point had grown past their phone rows (lib/babylon/config/mobileBudget.json) by
// 30–50 % and nothing in CI saw it: scripts/mobile-budget-tests.ts checks the TABLE, and the table only moves when someone runs the
// browser probe. The growth came from content — the forge rivals (nine parts each, every part drawn three times with its ink
// contour), the Venice dunk dressing on the half court, the parked vehicles' maps.
//
// WHAT IT MEASURES — A SCENE DESCRIPTION, NOT A RENDER. No GPU, no browser, deterministic: it reads files and calls the shipped rules.
//   * THE BODIES. Each body's draw-producing parts are read from its GLB (public/models/rivals/*.glb, the player's kit body): every
//     primitive the court kit shows (the other shoe model is dropped; one runtime sole is added per shown shoe — CharacterLibrary's
//     kit pipeline, assumption checked against the census: nine parts a rival, eight the kit body). Each part costs, on the phone
//     tier: 1 draw, + 2 when it wears the ink contour (Babylon's outline renderer: the hull, then the mesh again for depth) unless
//     scene/phoneCasters.phoneSkipsInk says no, + 1 when it is a shadow caster unless phoneSkipsCaster / phoneSkipsCasterMaterial
//     say no. The body counts are what the phone's worst frame drew (scripts/probes/hoops-p08/scene-census.mts), pinned below.
//   * THE REST OF THE FRAME is a measured constant per mode (BASE: the worst frame's draws and active meshes that are not bodies,
//     from the same census), so a change there is not seen here — EXCEPT the Venice dressing, which is counted from code: the prop
//     set's thin-instanced masters (visual/venuePropSets + each model's GLB, VenueProps' merge-by-material rule) and the boardwalk's
//     dressing files are pinned to their counts today. Adding a prop model, a placement tint, a dressing file or a part fails here.
//   * TEXTURE MEMORY is computed: every image in every GLB the mode loads, at the size a phone uploads it (scene/phoneTextureCap
//     phoneCapFor, the mode's far-prop cap), RGBA with mips (× 1.33), plus the mode's measured procedural textures (DYNAMIC). The rival
//     files are the mode's cast's largest, one per rival body in the scene (worst case: no two bodies share a file).
// phase1-close (2026-12-04): the Dunk is the fourth mode here (SCENES.dunk), with its own "as before" control below.
// It then holds DRAWS, ACTIVE MESHES and TEXTURE MB to the mode's row in mobileBudget.json (a metric listed in STILL_OVER — a finding
// for the owner — is held to its frozen measured value instead: it may shrink, never grow) — and, as its own control, recomputes the
// same scene with every hoops-p08 phone rule at its "as before" value and checks that 3v3 and 3-Point come out OVER their rows (they
// were, measured): a guard that cannot see the regression it was built for fails.
//
//   npx tsx scripts/hoops-phone-budget-tests.ts
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { VENUE_PROP_SETS, VENICE_ENV2_DIR, VENICE_PALM_LODS } from '../lib/babylon/visual/venuePropSets';
import { MODE_CAST } from '../lib/babylon/core/athleteRoster';
import { phoneSkipsCaster, phoneSkipsCasterMaterial, phoneSkipsInk, PHONE_INK_TRIM, PHONE_SOCK_CAST } from '../lib/babylon/scene/phoneCasters';
import { HERO_ONE_MOBILE_URL, HERO_WOMAN_MOBILE_URL } from '../lib/babylon/core/playerBody';
import { phoneCapFor, PHONE_FAR_PROP_MAX, PHONE_FAR_PROP_MODES, PHONE_MODEL_TEXTURE_MAX } from '../lib/babylon/scene/phoneTextureCap';
// lane/phone-ktx2 (owner card v32, p-ktx2count: "count KTX2 at its real size"): a KTX2 map at the rate a phone uploads it, and the
// player's phone kit body by the shipped rule (heroBody bodyUrlForTier: the KTX2 file when art.phoneKtx2 is on, else the halved one)
import { ktx2PhoneBytes } from '../lib/babylon/core/textureBytes';
import { bodyUrlForTier, KIT_BODY_URL, KIT_BODY_MOBILE_URL, KIT_BODY_PHONE_KTX2_URL } from '../lib/babylon/core/heroBody';
// lane/phone-skin2048: the player's skin map by the shipped rule (art.phoneSkin2048: the skin library's 2048 KTX2, else its 1024 JPEG)
import { phoneSkin2048On } from '../lib/babylon/core/phoneSkinMap';
import { phoneSkinKtx2Url } from '../lib/babylon/core/phoneSkinUrl';
import { PROP_MERGE_ON } from '../lib/babylon/visual/VenueProps';
import { HALF_COURT_CROWD_CARDS, PHONE_RAIL_BODIES, SHARED_GROUND_ON } from '../lib/babylon/nexus/veniceBoardwalk';
import { BODY_INDEX_JOIN, BODY_MERGE_ON, meshesAfterMerge } from '../lib/babylon/core/bodyMerge';
// lane/watchers (owner card 2026-12-05, "Yes, add watchers"): the 1v1 and 3v3 court watchers are in the phone frame
import { COURT_WATCHERS, COURT_WATCHERS_PHONE, COURT_WATCHERS_PHONE_BODIES } from '../lib/babylon/visual/crowd/courtWatchers';
import { CROWD_BODY_URLS } from '../lib/babylon/visual/crowd/crowdBake';
import { layoutClips } from '../lib/babylon/visual/crowd/crowdVat';

const PUB = resolve(process.cwd(), 'public');

// ── reading a GLB ─────────────────────────────────────────────────────────────────────────────────────────────────────
interface Glb { json: { meshes?: Array<{ name?: string; primitives: Array<{ material?: number; targets?: unknown[]; attributes?: Record<string, number> }> }>; materials?: Array<{ name?: string }>; images?: Array<{ bufferView?: number; uri?: string; mimeType?: string }>; bufferViews?: Array<{ byteOffset?: number; byteLength: number }> }; bin: Buffer }
const glbCache = new Map<string, Glb>();
export function readGlb(url: string): Glb {
  const hit = glbCache.get(url); if (hit) return hit;
  const b = readFileSync(resolve(PUB, url.replace(/^\//, '')));
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error(`${url}: not a GLB`);
  const jl = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
  const bo = 20 + jl;
  const bin = bo + 8 <= b.length ? b.subarray(bo + 8, bo + 8 + b.readUInt32LE(bo)) : Buffer.alloc(0);
  const g = { json, bin }; glbCache.set(url, g); return g;
}
/** An image's pixel size from its header (PNG, JPEG, WebP lossy / lossless / extended). */
export function imageSize(d: Buffer): { w: number; h: number } {
  if (d.readUInt32BE(0) === 0x89504e47) return { w: d.readUInt32BE(16), h: d.readUInt32BE(20) };
  if (d[0] === 0xff && d[1] === 0xd8) {
    let i = 2;
    while (i < d.length) {
      if (d[i] !== 0xff) { i++; continue; }
      const m = d[i + 1], len = d.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: d.readUInt16BE(i + 5), w: d.readUInt16BE(i + 7) };
      i += 2 + len;
    }
  }
  if (d.toString('ascii', 0, 4) === 'RIFF' && d.toString('ascii', 8, 12) === 'WEBP') {
    const kind = d.toString('ascii', 12, 16);
    if (kind === 'VP8 ') return { w: d.readUInt16LE(26) & 0x3fff, h: d.readUInt16LE(28) & 0x3fff };
    if (kind === 'VP8L') { const b0 = d[21], b1 = d[22], b2 = d[23], b3 = d[24]; return { w: 1 + (((b1 & 0x3f) << 8) | b0), h: 1 + (((b3 & 0xf) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)) }; }
    if (kind === 'VP8X') return { w: 1 + d.readUIntLE(24, 3), h: 1 + d.readUIntLE(27, 3) };
  }
  throw new Error('unknown image format');
}
/** GPU MB a phone holds for one GLB's images (each at its phone upload size, RGBA, mips).
 *  lane/phone-ktx2 (owner card v32): a KTX2 map at its REAL size — the block format a phone uploads it as (textureBytes
 *  ktx2PhoneBytes: ETC1S → ETC2 0.5 or 1 B/px, UASTC → ASTC 4×4 1 B/px), at its own pixel size: a compressed map is never resized
 *  by the phone texture cap (scene/phoneTextureCap only wraps the canvas path an image takes). `ktx2AsRgba` prices it as the rows did
 *  before (4 B/px at its own size: what the sweep's RGBA count read), kept for the control. */
export function phoneTexMbOf(url: string, farProp: number, ktx2AsRgba = false): number {
  const { json, bin } = readGlb(url);
  let mb = 0;
  (json.images ?? []).forEach((img, i) => {
    if (img.bufferView === undefined) return;
    const bv = json.bufferViews![img.bufferView];
    const bytes = bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength);
    const k = ktx2PhoneBytes(bytes);
    if (k !== null) { const { w, h } = ktx2SizeOf(bytes); mb += (ktx2AsRgba ? w * h * 4 * 1.33 : k) / 1048576; return; }   // never capped
    const { w, h } = imageSize(bytes);
    const cap = phoneCapFor(`${url}#image${i}`, w, h, farProp);
    const cw = Math.min(w, cap), ch = Math.min(h, cap);
    mb += (cw * ch * 4 * 1.33) / 1048576;
  });
  return mb;
}
function ktx2SizeOf(b: Buffer): { w: number; h: number } { return { w: b.readUInt32LE(20), h: b.readUInt32LE(24) }; }
/** Plain image files (the hero's skin maps). lane/phone-skin2048: a KTX2 file at the rate a phone uploads it (never capped). */
function phoneTexMbOfImage(url: string): number {
  const bytes = readFileSync(resolve(PUB, url.replace(/^\//, '')));
  const k = ktx2PhoneBytes(bytes); if (k !== null) return k / 1048576;
  const { w, h } = imageSize(bytes); return (w * h * 4 * 1.33) / 1048576;
}

// ── the bodies ───────────────────────────────────────────────────────────────────────────────────────────────────────
export interface Part { name: string; mat: string; skinned: boolean; /** carries morph targets (the skin: the face shapes) */ morph?: boolean; /** drawn with 32-bit indices: a garment the kit gives an atlas (garmentFixes.ensureGarmentUVs: a garment with no UVs is unwelded, Uint32) */ idx32?: boolean }
/** The parts a court body shows, from its GLB: every primitive but the other shoe models', one hair (the file's first, as the kit
 *  shows one), and a runtime sole per shown shoe. Runtime names (the rules key on them): the eyes `eyes_`, the sole `KitSole_`. */
export function bodyParts(url: string, shoe = 'shoes_evo'): Part[] {
  const { json } = readGlb(url);
  const parts: Part[] = [];
  let hair = false;
  for (const m of json.meshes ?? []) for (const p of m.primitives) {
    const mat = p.material !== undefined ? json.materials?.[p.material]?.name ?? '' : '';
    if (/^shoes\./.test(mat) && !mat.startsWith(`shoes.${shoe}`)) continue;
    if (/^hair\./.test(mat)) { if (hair) continue; hair = true; }
    const garment = /^(jersey|shorts|shoes)\./.test(mat);
    parts.push({ name: mat === 'eyes' ? 'eyes_' : `${m.name ?? 'part'}`, mat, skinned: true, morph: (p.targets?.length ?? 0) > 0, idx32: garment && p.attributes?.TEXCOORD_0 === undefined });
    if (mat === `shoes.${shoe}`) parts.push({ name: 'KitSole_', mat: 'kitSole', skinned: true });
  }
  return parts;
}
export interface Rules { inkTrim: number; sockCast: number; farProp: number; propMerge: number; crowdCards: number; sharedGround: number; railBodies: number; bodyMerge: number; indexJoin: number; /** lane/watchers: the court watchers on a phone (1v1 and 3v3) */ watchers: number }
export const SHIPPED: Rules = { inkTrim: PHONE_INK_TRIM, sockCast: PHONE_SOCK_CAST, farProp: PHONE_FAR_PROP_MAX, propMerge: PROP_MERGE_ON, crowdCards: HALF_COURT_CROWD_CARDS, sharedGround: SHARED_GROUND_ON, railBodies: PHONE_RAIL_BODIES, bodyMerge: BODY_MERGE_ON, indexJoin: BODY_INDEX_JOIN, watchers: COURT_WATCHERS >= 0.5 ? COURT_WATCHERS_PHONE : 0 };
/** Every hoops-p08 / hoops-perf phone rule at the value its knob calls "as before" (lane/watchers: and no watchers, the courts as before). */
export const AS_BEFORE: Rules = { inkTrim: 0, sockCast: 1, farProp: PHONE_MODEL_TEXTURE_MAX, propMerge: 0, crowdCards: 1, sharedGround: 0, railBodies: 5, bodyMerge: 0, indexJoin: 0, watchers: 0 };

// ── the court watchers (lane/watchers, counted from code) ───────────────────────────────────────────────────────────────
/** On a phone the watchers are COURT_WATCHERS_PHONE_BODIES blocks of the baked crowd, one per body worn: one draw and one active mesh
 *  each (no ink, no shadow: crowdStands' quarantine and the '__' name). The bake's maps: the first body's base colour only (crowdBake.adoptMaterial drops the other three; the other
 *  bodies load no material), at the phone's upload size, plus one vertex-animation texture a body — (bones + 1) × 4 px by the bake's rows,
 *  priced as every counter prices a texture (4 B a pixel; the GPU holds float32, 4× that: a finding in the lane's report). */
export function watcherCost(n: number, farProp: number = PHONE_FAR_PROP_MAX): { draws: number; meshes: number; textureMb: number } {
  if (n <= 0) return { draws: 0, meshes: 0, textureMb: 0 };
  const bodies = Math.min(CROWD_BODY_URLS.length, n, COURT_WATCHERS_PHONE_BODIES);
  const { json, bin } = readGlb(CROWD_BODY_URLS[0]);
  const img = json.images?.[0], bv = img?.bufferView !== undefined ? json.bufferViews![img.bufferView] : null;
  const { w, h } = bv ? imageSize(bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength)) : { w: 0, h: 0 };
  const cap = phoneCapFor(`${CROWD_BODY_URLS[0]}#image0`, w, h, farProp);   // the half-court modes' far-prop cap (phoneTextureCap)
  const base = (Math.min(w, cap) * Math.min(h, cap) * 4 * 1.33) / 1048576;
  const vat = (bodies * (22 + 1) * 4 * layoutClips().rows * 4) / 1048576;
  return { draws: bodies, meshes: bodies, textureMb: base + vat };
}
/** A body part's shadow-map membership on the phone tier under the rules. */
function castsOnPhone(p: Part, r: Rules): boolean { return !phoneSkipsCaster(p.name, 'mobile') && !phoneSkipsCasterMaterial(p.mat, 'mobile', r.sockCast); }
/** hoops-perf: the MESHES one body is on the phone (core/bodyMerge: parts the renderer treats alike share one — on a court body the
 *  shadow maps, the morph targets and the index width are what split them; the rest is alike, measured with the rig). Off: one per part.
 *  phase1-finish: with perf.bodyIndexJoin on, the index width no longer splits them (the sock joins the eyes and the sole; the ledger
 *  gives the player's kit body its old count, as its sock stays apart). */
export function bodyMeshes(parts: Part[], r: Rules): number {
  return meshesAfterMerge(parts.map((p) => `${castsOnPhone(p, r) ? 'cast' : 'none'}|${p.morph ? 'morph' : ''}|${r.indexJoin >= 0.5 ? 'any' : p.idx32 ? 32 : 16}`), r.bodyMerge);
}
/** One body's draws on the phone tier (main pass, ink, shadow map) under the rules. */
export function bodyDraws(parts: Part[], r: Rules): number {
  let d = 0;
  for (const p of parts) {
    d += 1;
    if (p.skinned && !phoneSkipsInk(p.name, p.mat, 'mobile', r.inkTrim)) d += 2;
    if (castsOnPhone(p, r)) d += 1;
  }
  return d;
}

// ── the Venice dressing (counted from code) ──────────────────────────────────────────────────────────────────────────
const kitDir = (kit: string): string => (kit === 'meshy' ? '/models/meshy/' : `/models/props/${kit}/`);   // VenueProps' kitDir
/** The prop set's thin-instanced masters under VenueProps' merge rule: per (model, tint) one per material when merged, else one per part. */
export function propMasters(set: string, merge: number): number {
  const groups = new Map<string, true>();
  let n = 0;
  for (const p of VENUE_PROP_SETS[set] ?? []) {
    const key = `${p.kit}/${p.model}|${JSON.stringify(p.tint ?? null)}`;
    if (groups.has(key)) continue; groups.set(key, true);
    const url = `${kitDir(p.kit)}${p.model}.glb`;
    if (!existsSync(resolve(PUB, url.replace(/^\//, '')))) continue;
    const { json } = readGlb(url);
    const prims = (json.meshes ?? []).flatMap((m) => m.primitives.map((q) => q.material ?? -1));
    n += merge >= 0.5 ? new Set(prims).size : prims.length;
  }
  return n;
}
/** The files the Venice dunk dressing loads (veniceBoardwalk.mountVeniceDunkDressing). */
export function dressingFiles(crowdCards: boolean): string[] {
  return [...VENICE_PALM_LODS.files, 'venice_boardwalk_kit.glb', ...(crowdCards ? ['venice_crowd_cards.glb'] : [])].map((f) => VENICE_ENV2_DIR + f);
}
export function propFiles(set: string): string[] {
  return [...new Set((VENUE_PROP_SETS[set] ?? []).map((p) => `${kitDir(p.kit)}${p.model}.glb`))].filter((u) => existsSync(resolve(PUB, u.replace(/^\//, ''))));
}

// ── the modes ────────────────────────────────────────────────────────────────────────────────────────────────────────
// the guest player's phone kit body (census: fel-kit-male.mobile.glb). lane/phone-ktx2: by the shipped rule, so the guard follows
// art.phoneKtx2 (the full-size KTX2 file when it is on; the halved file, as before, when it is off)
export const KIT_BODY = bodyUrlForTier(KIT_BODY_URL.male, 'mobile');
/** The player's skin library maps on a phone (the guest's light-male): its colour map by the shipped rule (art.phoneSkin2048), and the
 *  detail normal (always the 1024 JPEG). */
export const HERO_SKIN_JPEG = '/models/skins/light-male-1024.jpg', HERO_SKIN_KTX2 = phoneSkinKtx2Url('/models/skins/light-male.jpg')!;
export const HERO_SKIN = phoneSkin2048On() ? HERO_SKIN_KTX2 : HERO_SKIN_JPEG;
const HERO_DETAIL_NORMAL = '/models/skins/detail-normal-1024.jpg';
const COMMON_FILES = ['/models/meshy/hoop.glb', '/models/meshy/ball-basketball.glb'];
interface ModeScene {
  /** The budget row (mobileBudget.json) and the cast (athleteRoster MODE_CAST). */
  row: string; cast: string;
  /** Bodies drawn in the phone's worst frame (the player's, and rivals at the cast's costliest), and the rival bodies in the scene
   *  besides the rail (each its own file: the worst case). */
  heroInFrame: number; rivalsInFrame: number; rivalsInScene: number;
  /** The court: 'half' = the half-court Venice (1v1, 3v3, 3-Point: every hoops-p08 phone rule), 'dunk' = the dunk's Venice (the ink,
   *  the sock and the shared grounds; it keeps its crowd cards, its rail and its maps), 'other' = no Venice boardwalk (the carnival). */
  court: 'half' | 'dunk' | 'other';
  /** lane/watchers: the court has the watchers (1v1 and 3v3: visual/crowd/courtWatchers, mounted by court/mount/hoopsCourt). */
  watchers?: boolean;
  /** MEASURED (scripts/probes/_perf-sweep.mts on the lane's after build: the row's own profile): the worst frame's draws and active
   *  meshes, and the texture MB, less what this file models — everything else in the frame (court, sky, HUD-in-world, crowd, props
   *  in view, the shadow re-bake). */
  baseDraws: number; baseMeshes: number; baseTexMb: number;
  /** Measured: the procedural textures the shared grounds saved (the copies a plane used to paint), for the "as before" control. */
  copiedGroundMb: number;
}
// measured 2026-11-12 on the lane's after build (390×844 DPR 3, mobile tier, SEED 7, 6 game s, 4× throttle; perf-after4, commit 'the three
// Venice concretes are one mesh'): base = the sweep's worst-frame drawsMax / meshesMax / texMb − ledger(mode, SHIPPED, false)
// (LEDGER_RAW=1 prints that). 3v3 194 / 109 / 165; 3-Point 231 / 101 / 159; 1v1 113 / 56 / 129.
// RE-MEASURED 2026-11-13 (lane/hoops-perf, the body merge on: scripts/probes/hoops-perf/run.sh perf, the same profile, tag a2):
// 3v3 194 / 79 / 165; 3-Point 231 / 94 / 159; 1v1 113 / 50 / 129. Draws and textures did not move (a merged part keeps its own draw);
// the mesh bases were re-derived against the merged ledger. They hold more than the venue now: the player's kit body merges less than
// a forge rival (its tops, shorts and sock are re-indexed 32-bit by the kit's UV atlas and its skin carries the face morphs), and a
// body that changed in the last 12 frames shows its parts until it settles — the worst frame of a run is such a frame.
// RE-MEASURED 2026-11-18/19 (lane/hoops-followups: scripts/probes/hoops-followups/perf3v3.sh, the same profile, TRACE_WORST=1, every
// frame of play counted, the first 30 too). Without perf.shadowBakeAtStart the worst frame depends on where the first shadow bake falls:
// the probe presses START on the first READY frame, the cache's 1 s warm-up runs on into play (59 shadow draws a frame against 29) and
// the bake lands 55-58 frames in — 164-169 draws on a cheap intro frame (10 of 12 runs on d985a128, 87b5d1dd, 86084097 and fbee4861:
// worst 194, a settled court frame 2.5 s in), or 207 on a full-court one (2 runs on 87b5d1dd; hoops-items saw 209). With it (the START
// press ends the warm-up; the bake runs on the first play frame, measured 150 draws): worst 194 in every run. The merge does not move
// the draws (194 on and off; meshes 79 against 109). Row 208.
/** The Dunk's measured base (phase1-close, 2026-12-04; SCENES.dunk below): the worst frame of 3 runs upright and 3 sideways on the lane's
 *  build, 131 draws / 76 active meshes / 201 MB (sideways; the same in all three runs), less ledger('dunk', SHIPPED, false) = 57 / 13 / 155. */
const DUNK_BASE = { draws: 74, meshes: 63, texMb: 46 };
export const SCENES: Record<string, ModeScene> = {
  threevthree: { row: 'threevthree', cast: 'threevthree', heroInFrame: 1, rivalsInFrame: 5, rivalsInScene: 5, court: 'half', watchers: true, baseDraws: 42, baseMeshes: 54, baseTexMb: 31, copiedGroundMb: 9.3 },
  threepoint: { row: 'threepoint', cast: 'threepoint', heroInFrame: 1, rivalsInFrame: 3, rivalsInScene: 4, court: 'half', baseDraws: 127, baseMeshes: 75, baseTexMb: 35, copiedGroundMb: 9.3 },
  onevone: { row: 'onevone', cast: 'onevone', heroInFrame: 1, rivalsInFrame: 1, rivalsInScene: 1, court: 'half', watchers: true, baseDraws: 57, baseMeshes: 37, baseTexMb: 33, copiedGroundMb: 9.3 },
  // phase1-close (2026-12-04; Phase 1's done line, "The Dunk has a scene guard like the other three"): the Dunk on its own Venice court
  // (court 'dunk': the ink, the sock and the shared grounds; its crowd cards, its five rail onlookers and its full-size maps kept). The
  // modelled bodies are the player and the rival dunker (the cast's costliest), as the other rows model their players; the five rail
  // onlookers are in the scene for textures (the rail, one file each) and their draws and meshes are in the base (sideways scene census:
  // they draw un-inked, one draw a part, no shadow). 7 people on the page (the row's skinnedBodies). Base = the worst frame of
  // scripts/probes/phase1-close/run.sh sweep (3 runs upright and 3 sideways on the lane's build, _perf-sweep.mts as the row is measured)
  // less ledger('dunk', SHIPPED, false) (LEDGER_RAW=1 prints it).
  dunk: { row: 'dunk', cast: 'dunk', heroInFrame: 1, rivalsInFrame: 1, rivalsInScene: 1, court: 'dunk', baseDraws: DUNK_BASE.draws, baseMeshes: DUNK_BASE.meshes, baseTexMb: DUNK_BASE.texMb, copiedGroundMb: 9.3 },
};

function rivalFiles(cast: string): string[] {
  return (MODE_CAST[cast] ?? []).map((k) => `/models/rivals/${k}.glb`).filter((u) => existsSync(resolve(PUB, u.replace(/^\//, ''))));
}
export interface Ledger { draws: number; meshes: number; textureMb: number; bodies: number; propMasters: number; files: number }
/** The modeled part of a mode's phone frame under the rules (no base), and with it. */
export function ledger(mode: string, r: Rules, withBase = true, kitBody: string = KIT_BODY, heroSkin: string = HERO_SKIN): Ledger {   // lane/phone-ktx2: kitBody, to price either phone file; lane/phone-skin2048: heroSkin, either skin map
  const s = SCENES[mode];
  const half = s.court === 'half', venice = s.court !== 'other';
  // the rules that the half court alone takes; the dunk keeps its crowd cards, rail and maps whatever the knobs say
  const rr: Rules = half ? r : { ...r, crowdCards: 1, railBodies: 5, farProp: PHONE_MODEL_TEXTURE_MAX };
  const casts = rivalFiles(s.cast);
  const perRival = casts.map((u) => ({ u, d: bodyDraws(bodyParts(u), rr), n: bodyMeshes(bodyParts(u), rr), mb: phoneTexMbOf(u, PHONE_MODEL_TEXTURE_MAX) }));
  const byDraws = [...perRival].sort((a, b) => b.d - a.d), byMb = [...perRival].sort((a, b) => b.mb - a.mb);
  const hero = bodyParts(kitBody);
  // phase1-finish: the player's kit body wears its parts on copies of the rig (another bind space): its lone sock would be copied with an
  // offset, so it does not join (core/bodyMerge indexJoinPlan, measured) — the index join is modelled on the rivals' bodies only
  let draws = s.heroInFrame * bodyDraws(hero, rr), meshes = s.heroInFrame * bodyMeshes(hero, { ...rr, indexJoin: 0 });
  for (let i = 0; i < s.rivalsInFrame && byDraws.length; i++) { const b = byDraws[i % byDraws.length]; draws += b.d; meshes += b.n; }
  const masters = venice ? propMasters('venice-dunk', rr.propMerge) : 0;
  // textures: the player, one file per rival body in the scene (players + the rail), the court's own models, the Venice dressing
  const rail = venice ? Math.min(5, rr.railBodies) : 0;
  const bodies = Math.min(casts.length, s.rivalsInScene + rail);
  const far = half && PHONE_FAR_PROP_MODES.has(mode) ? rr.farProp : PHONE_MODEL_TEXTURE_MAX;
  const files = [...COMMON_FILES, ...(venice ? [...propFiles('venice-dunk'), ...dressingFiles(rr.crowdCards >= 0.5)] : [])];
  let tex = phoneTexMbOf(kitBody, far) + phoneTexMbOfImage(heroSkin) + phoneTexMbOfImage(HERO_DETAIL_NORMAL);
  for (let i = 0; i < bodies; i++) tex += byMb[i].mb;
  for (const u of files) tex += phoneTexMbOf(u, far);
  if (venice && rr.sharedGround < 0.5) tex += s.copiedGroundMb;
  // the dressing's own draws and meshes that the rules change (the four aprons with the walk and the plaza — one concrete when
  // shared —, the two posts, the four flags, the two seas and the two surf strips — one each when shared — and the crowd cards)
  const dress = venice ? (rr.sharedGround >= 0.5 ? 1 + 1 + 1 + 1 + 1 : 6 + 2 + 4 + 2 + 2) + (rr.crowdCards >= 0.5 ? 1 : 0) : 0;
  draws += dress; meshes += dress;
  // lane/watchers: the court watchers (their blocks are in view in the worst frame: the far sideline and the corners face the high view)
  if (s.watchers) { const w = watcherCost(r.watchers, far); draws += w.draws; meshes += w.meshes; tex += w.textureMb; }
  if (withBase) { draws += s.baseDraws; meshes += s.baseMeshes; tex += s.baseTexMb; }
  return { draws, meshes, textureMb: Math.round(tex), bodies: s.heroInFrame + s.rivalsInFrame, propMasters: masters, files: files.length };
}

// ── the checks ───────────────────────────────────────────────────────────────────────────────────────────────────────
/** STILL OVER — a finding, frozen, printed every run (hoops-p08, measured 2026-11-12; lowered by lane/hoops-perf 2026-11-13). p08 left the
 *  ACTIVE MESHES of 3v3 (109 vs 98) and 3-Point (101 vs 93) over their rows: a body was nine or ten meshes. The body merge
 *  (core/bodyMerge.ts, perf.bodyMergeOn) draws a body's parts with a few meshes: measured 3v3 79 — inside its row, entry removed —
 *  and 3-Point 94, ONE over its row of 93 in its worst frame (its median frame is 77; the worst is a rival stepping up whose parts
 *  show until it settles, the rack balls and the crowd cards' pose meshes). Frozen at 94: it may shrink, never grow; stale when back
 *  inside.
 *  phase1-finish (owner card v14, 2026-12-03: "Do the two safe cuts, then raise to the measured number"): the sock joins the eyes' mesh
 *  (perf.bodyIndexJoin) and the row's activeMeshes was raised to 3-Point's measured worst frame; modelled here 3-Point reads inside it,
 *  so the entry went stale and was removed, as this rule asks. */
export const STILL_OVER: Record<string, Partial<Record<'drawCalls' | 'activeMeshes' | 'textureMb', number>>> = {};

/** The Venice dressing's content today (after hoops-p08): a new prop model, placement tint or dressing file must be measured first. */
export const VENICE_CONTENT = { propMasters: 22, dressingFiles: 4 };

const isMain = (() => { try { return resolve(process.argv[1] ?? '') === resolve(new URL(import.meta.url).pathname); } catch { return false; } })();
if (isMain) {
  const table = JSON.parse(readFileSync(resolve(process.cwd(), 'lib/babylon/config/mobileBudget.json'), 'utf8')) as { modes: Record<string, { budget: { drawCalls: number; activeMeshes: number; textureMb: number } }> };
  const fail: string[] = []; let checks = 0;
  const ok = (c: boolean, label: string) => { checks++; if (!c) fail.push(label); };
  console.log('hoops-phone-budget-tests: the phone frame of each hoops mode, from its scene description (no GPU)');
  // LEDGER_RAW=1: the modeled part alone (no measured base), to re-derive the bases after a re-measure: base = measured − this
  if (process.env.LEDGER_RAW) for (const m of Object.keys(SCENES)) console.log(`  raw ${m}: ${JSON.stringify(ledger(m, SHIPPED, false))} · as before ${JSON.stringify(ledger(m, AS_BEFORE, false))}`);
  for (const mode of Object.keys(SCENES)) {
    const b = table.modes[SCENES[mode].row]?.budget;
    ok(!!b, `${mode}: has a row in mobileBudget.json`);
    if (!b) continue;
    const now = ledger(mode, SHIPPED), before = ledger(mode, AS_BEFORE);
    console.log(`  ${mode.padEnd(12)} draws ${now.draws}/${b.drawCalls} (as before ${before.draws}) · active meshes ${now.meshes}/${b.activeMeshes} (as before ${before.meshes}) · texture ${now.textureMb}/${b.textureMb} MB (as before ${before.textureMb}) · ${now.bodies} bodies in frame, ${now.propMasters} prop masters, ${now.files} venue files`);
    const held = (metric: 'drawCalls' | 'activeMeshes' | 'textureMb', v: number, row: number, unit: string) => {
      const frozen = STILL_OVER[mode]?.[metric];
      if (frozen === undefined) { ok(v <= row, `${mode}: ${v} ${unit} > budget ${row}`); return; }
      console.log(`    FINDING (STILL_OVER, waits on the owner): ${mode} ${metric} ${v} over its row ${row}, frozen at ${frozen}`);
      ok(v <= frozen, `${mode}: ${v} ${unit} — grew past its frozen STILL_OVER value ${frozen} (it may shrink, never grow)`);
      ok(v > row, `${mode}: ${metric} ${v} is back inside its row ${row} — remove the stale STILL_OVER entry`);
    };
    held('drawCalls', now.draws, b.drawCalls, 'draws');
    held('activeMeshes', now.meshes, b.activeMeshes, 'active meshes');
    held('textureMb', now.textureMb, b.textureMb, 'MB of textures');
  }
  // the content pins
  ok(propMasters('venice-dunk', SHIPPED.propMerge) === VENICE_CONTENT.propMasters, `venice-dunk: ${propMasters('venice-dunk', SHIPPED.propMerge)} prop masters (pinned ${VENICE_CONTENT.propMasters}) — a new prop model or tint: re-measure the phone (scene-census) and update SCENES`);
  ok(dressingFiles(false).length === VENICE_CONTENT.dressingFiles, `the half-court Venice dressing loads ${dressingFiles(false).length} files (pinned ${VENICE_CONTENT.dressingFiles})`);
  // the control: with every hoops-p08 rule "as before", 3v3 and 3-Point are over their rows (they were, measured) — the guard sees it
  for (const mode of ['threevthree', 'threepoint']) {
    const b = table.modes[mode].budget, before = ledger(mode, AS_BEFORE);
    ok(before.draws > b.drawCalls || before.textureMb > b.textureMb || before.meshes > b.activeMeshes, `control: ${mode} "as before" should be over its row and is not (draws ${before.draws}, meshes ${before.meshes}, ${before.textureMb} MB) — the guard has lost its sight`);
  }
  // phase1-close: the Dunk's own control — with every phone rule "as before" (the body merge, the sock join, the ink trim, the sock's
  // shadow, the prop merge, the shared grounds) its frame is over its row, so a guard that lost the Dunk's bodies or dressing fails here
  {
    const b = table.modes.dunk.budget, before = ledger('dunk', AS_BEFORE);
    ok(before.draws > b.drawCalls || before.textureMb > b.textureMb || before.meshes > b.activeMeshes, `control: dunk "as before" should be over its row and is not (draws ${before.draws}, meshes ${before.meshes}, ${before.textureMb} MB) — the guard has lost its sight`);
    // and the body merge alone: off, the two modelled bodies are their parts again (the regression the merge's knob would bring back)
    const noMerge = ledger('dunk', { ...SHIPPED, bodyMerge: 0 });
    ok(noMerge.meshes > b.activeMeshes, `control: dunk with perf.bodyMergeOn 0 should be over its ${b.activeMeshes} active meshes and is not (${noMerge.meshes})`);
  }
  // phase1-finish: the guard sees the index join — with perf.bodyIndexJoin at 0 (the sock its own mesh, as before) each hoops mode's
  // bodies are more meshes than shipped
  for (const mode of Object.keys(SCENES)) {
    const on = ledger(mode, SHIPPED), off = ledger(mode, { ...SHIPPED, indexJoin: 0 });
    ok(off.meshes > on.meshes, `control: ${mode} with perf.bodyIndexJoin 0 should be more active meshes than shipped (${off.meshes} vs ${on.meshes}) — the guard has lost the sock`);
  }
  // lane/phone-ktx2 (owner card v32, p-ktx2count: "count KTX2 at its real size"): the unit. The kit body's KTX2 phone file is priced
  // at the rate a phone uploads it (textureBytes ktx2PhoneBytes), not at 4 B/px as the rows counted it before; the same body's two
  // phone files read the same parts (GATE 0, heroBody.test), so the draws and meshes do not move with the file.
  {
    const k = KIT_BODY_PHONE_KTX2_URL.male!, half = KIT_BODY_MOBILE_URL.male;
    const real = phoneTexMbOf(k, PHONE_MODEL_TEXTURE_MAX), asRgba = phoneTexMbOf(k, PHONE_MODEL_TEXTURE_MAX, true), halved = phoneTexMbOf(half, PHONE_MODEL_TEXTURE_MAX);
    console.log(`  the kit body's phone textures: halved RGBA ${halved.toFixed(1)} MB · KTX2 at its real size ${real.toFixed(1)} MB (counted as RGBA, the old unit: ${asRgba.toFixed(1)}) · this guard models ${KIT_BODY}`);
    ok(KIT_BODY === bodyUrlForTier(KIT_BODY_URL.male, 'mobile'), 'the modelled kit body is the shipped rule\'s phone file (art.phoneKtx2)');
    ok(real > 0 && real < asRgba / 2, `a KTX2 map is priced at its block rate (${real.toFixed(1)} MB), not as RGBA (${asRgba.toFixed(1)}) — the guard has lost the unit`);
    for (const mode of Object.keys(SCENES)) {
      const b = table.modes[SCENES[mode].row].budget;
      const on = ledger(mode, SHIPPED, true, k), off = ledger(mode, SHIPPED, true, half);
      console.log(`    ${mode.padEnd(12)} with the KTX2 kit body: draws ${on.draws}/${b.drawCalls} · active meshes ${on.meshes}/${b.activeMeshes} · texture ${on.textureMb}/${b.textureMb} MB (halved file: ${off.textureMb} MB)`);
      ok(on.draws === off.draws && on.meshes === off.meshes, `${mode}: the two phone files of one body draw the same (${on.draws}/${on.meshes} vs ${off.draws}/${off.meshes})`);
    }
  }
  // lane/phone-skin2048 (art.phoneSkin2048): the player's skin map as the skin library's 2048 KTX2 is priced at a phone's upload rate
  // (UASTC → ASTC 4×4, 1 B/px), the same GPU memory as the 1024 JPEG at 4 B/px; draws and meshes do not move with the map. Every hoops
  // row holds with either map, with either kit body file.
  {
    const jpg = phoneTexMbOfImage(HERO_SKIN_JPEG), ktx = phoneTexMbOfImage(HERO_SKIN_KTX2);
    console.log(`  the player's skin map on a phone: 1024 JPEG ${jpg.toFixed(2)} MB · 2048 KTX2 ${ktx.toFixed(2)} MB · this guard models ${HERO_SKIN}`);
    ok(HERO_SKIN === (phoneSkin2048On() ? HERO_SKIN_KTX2 : HERO_SKIN_JPEG), 'the modelled skin map is the shipped rule\'s (art.phoneSkin2048)');
    ok(Math.abs(ktx - jpg) < 0.01, `the 2048 KTX2 skin map costs what the 1024 JPEG does on a phone (${ktx.toFixed(2)} vs ${jpg.toFixed(2)} MB)`);
    for (const mode of Object.keys(SCENES)) {
      const b = table.modes[SCENES[mode].row].budget;
      for (const kit of [KIT_BODY_MOBILE_URL.male, KIT_BODY_PHONE_KTX2_URL.male!]) {
        const on = ledger(mode, SHIPPED, true, kit, HERO_SKIN_KTX2), off = ledger(mode, SHIPPED, true, kit, HERO_SKIN_JPEG);
        ok(on.draws === off.draws && on.meshes === off.meshes, `${mode}: the skin map does not change the draws or meshes`);
        ok(on.draws <= b.drawCalls && on.meshes <= b.activeMeshes && on.textureMb <= b.textureMb, `${mode} (${kit.replace(/^.*\//, '')}) with the 2048 KTX2 skin map: ${on.draws}/${b.drawCalls} draws, ${on.meshes}/${b.activeMeshes} meshes, ${on.textureMb}/${b.textureMb} MB`);
      }
    }
  }
  // lane/swap-in: the finished pair (core/playerBody.ts, art.heroOne) as the player on a phone. Their phone files carry their own skin,
  // so the skin library's maps are not theirs; they are left in the count here (what a body beside them may still wear), which can only
  // read high. Every hoops row holds with either body, and neither costs more texture memory than today's body.
  for (const u of [HERO_ONE_MOBILE_URL, HERO_WOMAN_MOBILE_URL]) for (const mode of Object.keys(SCENES)) {
    const b = table.modes[SCENES[mode].row].budget, on = ledger(mode, SHIPPED, true, u), now = ledger(mode, SHIPPED), n = u.replace(/^.*\//, '');
    console.log(`    ${mode.padEnd(12)} with ${n}: draws ${on.draws}/${b.drawCalls} · active meshes ${on.meshes}/${b.activeMeshes} · texture ${on.textureMb}/${b.textureMb} MB (today's body: ${now.draws} · ${now.meshes} · ${now.textureMb} MB)`);
    ok(on.draws <= b.drawCalls && on.meshes <= b.activeMeshes && on.textureMb <= b.textureMb, `${mode} with ${n}: ${on.draws}/${b.drawCalls} draws, ${on.meshes}/${b.activeMeshes} meshes, ${on.textureMb}/${b.textureMb} MB`);
    ok(on.textureMb <= now.textureMb, `${mode} with ${n}: ${on.textureMb} MB of textures, more than today's body (${now.textureMb} MB)`);
  }
  if (fail.length) { console.error(`hoops-phone-budget-tests: ${fail.length} FAILED of ${checks}`); for (const f of fail) console.error('  ✗ ' + f); process.exit(1); }
  console.log(`hoops-phone-budget-tests: ${checks} checks green`);
}
