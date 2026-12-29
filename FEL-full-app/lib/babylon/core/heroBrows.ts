// BROWS AND LASHES ON THE HERO (art phase 1, lane/art-p1, owner 2026-12-04; docs/PLAN-ART-10PHASE.md start-now item 8 and phase 1
// "Brows and ink: the hero has brows"). Knob `art.heroBrows` (0 = none, as before). Desktop and TV: a phone's body rows have no
// room for two more parts per body (the 3v3 row was at 207 of 208 draws), so a phone keeps today's face.
//
// The kit body (every guest's and player's hero) ships no brow and no lash mesh; the audit's close-up showed a bare brow ridge over
// two dark slits. The forge rivals carry MakeHuman's eyebrow003 card on the SAME base mesh (14,517 vertices, one topology in every
// kit and rival file), so the brow is bound to that surface (heroBrowsData.ts, measured by scripts/probes/art-p1/brow-fit.mjs):
// each brow vertex is a point on a body triangle plus a lift along its normal. Here it is rebuilt in the body's own mesh space,
// skinned to the body's own Head bone and carrying the body's face morphs (so a raised brow or a long face moves it), on whichever
// MakeHuman body it is given. The lashes come from the body too: the eye opening is a hole in the base mesh, and the upper lid's
// margin is its boundary (LID_MARGINS); a short ribbon of lashes grows from it, out and up.
//
// Both textures are drawn in code (the repo's rule for generated maps): the brow's shape is the eyebrow003 card's, measured per
// column (BROW_SHAPE), filled with fine strands; the lashes are tapering strands. One material each per scene, alpha-blended over the
// skin with a small depth bias; no shadow cast (a `__` name: LightRig never makes it a caster), shadows received; never inked.

import { BoundingInfo, Color3, Engine, Mesh, MorphTarget, MorphTargetManager, PBRMaterial, RawTexture, Texture, VertexBuffer, VertexData } from '@babylonjs/core';
import type { AbstractMesh, Observer, Scene, Skeleton } from '@babylonjs/core';
import { BROW_BODY_VERTS, BROW_VERTS, BROW_TRIS, BROW_SHAPE, LID_MARGINS } from './heroBrowsData';
import { findBone } from '../anim/boneLookup';
import { faceMorphsIn } from './cleanRiggingSwitch';

/** The brow card stands at least this far off the skin (Head-bone units ≈ m): the rival's card dips 0.8 mm into the kit's skin. */
export const BROW_MIN_LIFT = 0.0007;
/** The lashes: length at the middle of the lid and at its corners (m), and how far the root sits out of the lid margin. */
export const LASH_LEN_MID = 0.0075, LASH_LEN_CORNER = 0.0035, LASH_ROOT_OUT = 0.0004;
/** The brows' and lashes' colour (a near-black brown; the hair's own colour is not read: assumption, flagged). */
export const BROW_COLOUR = new Color3(0.07, 0.05, 0.04);
export const LASH_COLOUR = new Color3(0.03, 0.024, 0.02);
export const BROW_TEX = 256, LASH_TEX_W = 128, LASH_TEX_H = 32;

const h1 = (x: number): number => { const s = Math.sin(x * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Pure: the brow shape at u on island k (BROW_SHAPE, linear between the measured columns): centre v, half-thickness, density. */
export function browShapeAt(k: number, u: number): { vc: number; half: number; dens: number } {
  const cols = BROW_SHAPE[k];
  let i = 0; while (i < cols.length - 2 && cols[i + 1][0] < u) i++;
  const [u0, v0, h0, d0] = cols[i], [u1, v1, h1_, d1] = cols[i + 1];
  if (!d0 && !d1) return { vc: 0, half: 0, dens: 0 };
  const t = Math.max(0, Math.min(1, (u - u0) / ((u1 - u0) || 1)));
  // an empty column next to a full one: hold the full one's line and fade its density
  const vc = !d0 ? v1 : !d1 ? v0 : v0 + (v1 - v0) * t, half = !d0 ? h1_ : !d1 ? h0 : h0 + (h1_ - h0) * t;
  return { vc, half, dens: d0 + (d1 - d0) * t };
}

/** Pure: the brow map's alpha at (u, v): inside the measured shape, broken into fine slanted strands (0..1). */
export function browAlpha(u: number, v: number): number {
  let a = 0;
  for (let k = 0; k < BROW_SHAPE.length; k++) {
    const s = browShapeAt(k, u);
    if (s.half <= 0) continue;
    const d = (v - s.vc) / s.half;                        // −1..1 across the brow
    if (Math.abs(d) > 1.35) continue;
    const body = 1 - ss(0.55, 1.3, Math.abs(d));         // soft top and bottom edges
    // strands: lines slanted across the brow, one every ~1/170 of the map, each its own strength
    const x = u * 170 + d * 2.2;
    const line = Math.abs(x - Math.round(x));
    const strand = (1 - ss(0.2, 0.5, line)) * (0.6 + 0.4 * h1(Math.round(x)));
    a = Math.max(a, Math.min(1, s.dens * 1.3) * body * (0.5 + 0.5 * strand));
  }
  return Math.min(1, a);
}

/** Pure: the lash map's alpha at (u along the lid, v root → tip): tapering strands, denser at the middle of the lid. */
export function lashAlpha(u: number, v: number): number {
  const x = u * 46 + v * v * 1.4;                         // each lash curls a little toward the outer corner
  const line = Math.abs(x - Math.round(x));
  const width = 0.32 * (1 - 0.75 * v);                    // thick at the root, thin at the tip
  const strand = 1 - ss(width * 0.5, width, line);
  const len = 0.55 + 0.45 * h1(Math.round(x) * 1.7);      // lashes of different lengths
  return strand * (1 - ss(len * 0.75, len, v)) * (0.6 + 0.4 * Math.sin(Math.PI * Math.min(1, Math.max(0, u))));
}

function rawMap(scene: Scene, w: number, h: number, alpha: (u: number, v: number) => number, name: string): RawTexture {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, a = alpha((x + 0.5) / w, (y + 0.5) / h);
    data[i] = 255; data[i + 1] = 255; data[i + 2] = 255; data[i + 3] = Math.round(Math.max(0, Math.min(1, a)) * 255);
  }
  const t = new RawTexture(data, w, h, Engine.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  t.name = name; t.hasAlpha = true;
  t.wrapU = Texture.CLAMP_ADDRESSMODE; t.wrapV = Texture.CLAMP_ADDRESSMODE;
  return t;
}

/** Quality Phase 2 face morphs r2: the Thick and Bold brow cards. Thick is a broad, low, heavy brow; Bold is a darker,
 *  sharply arched brow. Natural and the other presets keep the brow card as it is. */
export type BrowPresetStyle = 'Thick' | 'Bold';
export function browPresetAlpha(style: BrowPresetStyle, u: number, v: number): number {
  let a = 0;
  for (let k = 0; k < BROW_SHAPE.length; k++) {
    const s = browShapeAt(k, u);
    if (s.half <= 0) continue;
    // the brow's run along the card: 0 at the inner head, 1 at the tail
    const t = Math.max(0, Math.min(1, (u - 0.06) / 0.86));
    const arch = Math.sin(Math.PI * Math.min(1, t * 1.15));
    if (style === 'Thick') {
      const vc = s.vc - s.half * 0.35;
      const half = s.half * 1.85;
      const d = (v - vc) / half;
      if (Math.abs(d) > 1.25) continue;
      const body = 1 - ss(0.7, 1.2, Math.abs(d));
      const x = u * 170 + d * 2.2;
      const line = Math.abs(x - Math.round(x));
      const strand = 1 - ss(0.2, 0.5, line);
      a = Math.max(a, Math.min(1, s.dens * 1.55) * body * (0.7 + 0.3 * strand));
    } else {
      const vc = s.vc + s.half * (1.6 * arch - 0.2);
      const half = s.half * (1.35 - 0.55 * t);
      const d = (v - vc) / half;
      if (Math.abs(d) > 1.15) continue;
      const body = 1 - ss(0.85, 1.1, Math.abs(d));
      a = Math.max(a, body);
    }
  }
  return Math.min(1, a);
}
const BOLD_BROW_COLOUR = new Color3(0.02, 0.015, 0.012);
const THICK_BROW_COLOUR = new Color3(0.05, 0.035, 0.028);

const mats = new WeakMap<Scene, { brow: PBRMaterial; lash: PBRMaterial }>();
const presetMats = new WeakMap<Scene, Partial<Record<BrowPresetStyle, PBRMaterial>>>();

/** The brow card's material for a Thick or Bold preset, one per scene. */
function presetBrowMaterial(scene: Scene, style: BrowPresetStyle): PBRMaterial {
  let have = presetMats.get(scene);
  if (!have) { have = {}; presetMats.set(scene, have); scene.onDisposeObservable.addOnce(() => presetMats.delete(scene)); }
  const kept = have[style];
  if (kept && scene.materials.includes(kept)) return kept;
  const m = new PBRMaterial(`felBrows${style}`, scene);
  m.albedoTexture = rawMap(scene, BROW_TEX, BROW_TEX, (u, v) => browPresetAlpha(style, u, v), `felBrowsMap${style}`);
  m.albedoColor = (style === 'Bold' ? BOLD_BROW_COLOUR : THICK_BROW_COLOUR).clone();
  m.useAlphaFromAlbedoTexture = true;
  m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  m.metallic = 0; m.roughness = 0.72;
  m.backFaceCulling = false; m.twoSidedLighting = true;
  m.zOffset = -2;
  m.metadata = { felShaded: true, felBrows: true };
  have[style] = m;
  return m;
}

/** Wear the Thick or Bold brow card on this body's brow mesh while ui.closetFaceMorphs is on. The choice is kept on the body so
 *  brows attached later take it too. Off, or any other preset: the brow card as it is. */
export function styleBrowPreset(meshes: readonly AbstractMesh[], preset: string | null | undefined): void {
  const style: BrowPresetStyle | null = faceMorphsIn(meshes[0]?.getScene?.()) && (preset === 'Thick' || preset === 'Bold') ? preset : null;
  const seen = new Set<AbstractMesh>();
  const visit = (m: AbstractMesh) => {
    if (seen.has(m)) return;
    seen.add(m);
    if (m instanceof Mesh && /^__felBrows_/.test(m.name)) {
      const scene = m.getScene();
      const want = style ? presetBrowMaterial(scene, style) : materials(scene).brow;
      if (m.material !== want) m.material = want;
    }
    if (style || (m.metadata && (m.metadata as { felBrowPreset?: string | null }).felBrowPreset)) {
      if (m.metadata && typeof m.metadata === 'object') (m.metadata as { felBrowPreset?: string | null }).felBrowPreset = style;
      else m.metadata = { felBrowPreset: style };
    }
    for (const c of m.getChildMeshes(true)) visit(c);
  };
  for (const m of meshes) visit(m);
}

function materials(scene: Scene): { brow: PBRMaterial; lash: PBRMaterial } {
  const have = mats.get(scene);
  if (have && scene.materials.includes(have.brow) && scene.materials.includes(have.lash)) return have;
  const mk = (name: string, tex: RawTexture, colour: Color3): PBRMaterial => {
    const m = new PBRMaterial(name, scene);
    m.albedoTexture = tex; m.albedoColor = colour.clone();
    m.useAlphaFromAlbedoTexture = true;
    m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    m.metallic = 0; m.roughness = 0.72;
    m.backFaceCulling = false; m.twoSidedLighting = true;
    m.zOffset = -2;                                       // over the skin it lies on, never fighting it
    m.metadata = { felShaded: true, felBrows: true };     // AnimeInk leaves it alone
    return m;
  };
  const out = {
    brow: mk('felBrows', rawMap(scene, BROW_TEX, BROW_TEX, browAlpha, 'felBrowsMap'), BROW_COLOUR),
    lash: mk('felLashes', rawMap(scene, LASH_TEX_W, LASH_TEX_H, lashAlpha, 'felLashesMap'), LASH_COLOUR),
  };
  mats.set(scene, out);
  scene.onDisposeObservable.addOnce(() => mats.delete(scene));
  return out;
}

/** A body that already wears brows (a forge rival's eyebrow card rides in its `eyes` node). */
export const wearsBrows = (meshes: readonly AbstractMesh[]): boolean =>
  meshes.some((m) => /brow/i.test(m.name) || /brow/i.test((m.material as PBRMaterial | null)?.albedoTexture?.name ?? ''));

/** The MakeHuman skin mesh of a body (the material `skin…`, the base mesh's vertex count), or null. */
export function baseSkinOf(meshes: readonly AbstractMesh[]): Mesh | null {
  for (const m of meshes) {
    if (!(m instanceof Mesh) || !m.skeleton || !m.material || !/^skin/i.test(m.material.name)) continue;
    if (m.getTotalVertices() === BROW_BODY_VERTS) return m;
  }
  return null;
}

export interface BrowsHandle { readonly meshes: readonly Mesh[]; dispose(): void }

/** Pure-ish: a point on body triangle (a, b, c) with weights (1 − wb − wc, wb, wc), from a flat xyz array. */
function bary(P: ArrayLike<number>, a: number, b: number, c: number, wb: number, wc: number, out: number[]): number[] {
  const wa = 1 - wb - wc;
  for (let k = 0; k < 3; k++) out[k] = wa * P[a * 3 + k] + wb * P[b * 3 + k] + wc * P[c * 3 + k];
  return out;
}
const norm = (v: number[]): number[] => { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; };

/**
 * Brows and upper lashes on a MakeHuman body that has none. Returns null when the body is not one (another topology, no skin mesh,
 * no Head bone) or already wears brows. Called at spawn (inside the load); the two materials are compiled there.
 */
export function attachBrows(scene: Scene, meshes: readonly AbstractMesh[], skeleton: Skeleton, o: { force?: boolean } = {}): BrowsHandle | null {
  // lane/players-cc0: `force` builds them on a body that wears its own brow card too (the face rig hides that card: a card in the file
  // cannot follow the face's brow shapes, these can)
  if (!o.force && wearsBrows(meshes)) return null;
  const body = baseSkinOf(meshes);
  if (!body) return null;
  const sk = body.skeleton ?? skeleton;
  const head = findBone(sk, 'Head');
  const P = body.getVerticesData(VertexBuffer.PositionKind), N = body.getVerticesData(VertexBuffer.NormalKind);
  if (!head || !P || !N) return null;
  const headIdx = head.getIndex();
  // Head-bone units → the body's mesh units: the inverse bind maps mesh space into the bone's; its scale is the file's quantization
  const ib = head.getAbsoluteInverseBindMatrix().m;
  const s = Math.cbrt(Math.abs(ib[0] * (ib[5] * ib[10] - ib[6] * ib[9]) - ib[1] * (ib[4] * ib[10] - ib[6] * ib[8]) + ib[2] * (ib[4] * ib[9] - ib[5] * ib[8]))) || 1;
  const toMesh = 1 / s;
  // mesh-space up and out of the face: the base mesh is modelled y up, facing +z (its eyes' discs face +z; the quantization only
  // scales and moves it)
  const up = [0, 1, 0], fwd = [0, 0, 1];
  const { brow: browMat, lash: lashMat } = materials(scene);
  const made: Mesh[] = [];
  const mgr = body.morphTargetManager;
  const targets: { src: MorphTarget; dst: MorphTarget }[] = [];

  // ── the brows ──
  {
    const n = BROW_VERTS.length, pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    const p = [0, 0, 0], q = [0, 0, 0];
    const lifts: number[] = [];
    BROW_VERTS.forEach(([a, b, c, wb, wc, lift, u, v], i) => {
      bary(P, a, b, c, wb, wc, p); norm(bary(N, a, b, c, wb, wc, q));
      const l = (Math.max(lift, 0) + BROW_MIN_LIFT) * toMesh; lifts.push(l);
      for (let k = 0; k < 3; k++) { pos[i * 3 + k] = p[k] + q[k] * l; nrm[i * 3 + k] = q[k]; }
      uv[i * 2] = u; uv[i * 2 + 1] = v;
    });
    const m = skinnedPart(scene, `__felBrows_${body.uniqueId}`, body, headIdx, pos, nrm, uv, BROW_TRIS);
    m.material = browMat;
    const preset = (body.metadata as { felBrowPreset?: BrowPresetStyle | null } | null)?.felBrowPreset;
    if (faceMorphsIn(scene) && (preset === 'Thick' || preset === 'Bold')) m.material = presetBrowMaterial(scene, preset);
    if (mgr) {
      const tm = new MorphTargetManager(scene);
      for (let t = 0; t < mgr.numTargets; t++) {
        const src = mgr.getTarget(t), tp = src.getPositions(), tn = src.getNormals();
        if (!tp) continue;
        const out = new Float32Array(n * 3);
        BROW_VERTS.forEach(([a, b, c, wb, wc], i) => {
          bary(tp, a, b, c, wb, wc, p); if (tn) norm(bary(tn, a, b, c, wb, wc, q)); else { q[0] = nrm[i * 3]; q[1] = nrm[i * 3 + 1]; q[2] = nrm[i * 3 + 2]; }
          for (let k = 0; k < 3; k++) out[i * 3 + k] = p[k] + q[k] * lifts[i];
        });
        const dst = new MorphTarget(src.name, src.influence, scene);
        dst.setPositions(out);
        tm.addTarget(dst); targets.push({ src, dst });
      }
      if (tm.numTargets) m.morphTargetManager = tm;
    }
    made.push(m);
  }

  // ── the lashes: per eye, a ribbon from the upper lid margin, out of the face and up ──
  {
    const pos: number[] = [], nrm: number[] = [], uv: number[] = [], ind: number[] = [];
    const morphPos: number[][] = targets.map(() => []);
    for (const lid of LID_MARGINS) {
      const L = lid.loop, nL = L.length;
      const mid = [0, 0, 0]; for (const v of L) for (let k = 0; k < 3; k++) mid[k] += P[v * 3 + k] / nL;
      const base = pos.length / 3;
      L.forEach((v, j) => {
        const t = nL > 1 ? j / (nL - 1) : 0.5;
        const len = (LASH_LEN_CORNER + (LASH_LEN_MID - LASH_LEN_CORNER) * Math.sin(Math.PI * t)) * toMesh;
        const radial = norm([P[v * 3] - mid[0], P[v * 3 + 1] - mid[1], P[v * 3 + 2] - mid[2]]);
        const dir = norm([fwd[0] * 0.8 + up[0] * 0.55 + radial[0] * 0.3, fwd[1] * 0.8 + up[1] * 0.55 + radial[1] * 0.3, fwd[2] * 0.8 + up[2] * 0.55 + radial[2] * 0.3]);
        const out = LASH_ROOT_OUT * toMesh;
        const root = [P[v * 3] + fwd[0] * out, P[v * 3 + 1] + fwd[1] * out, P[v * 3 + 2] + fwd[2] * out];
        // the normal faces out of the face, tipped up (lit like the lid it grows from)
        const nn = norm([fwd[0] + up[0] * 0.4, fwd[1] + up[1] * 0.4, fwd[2] + up[2] * 0.4]);
        pos.push(...root, root[0] + dir[0] * len, root[1] + dir[1] * len, root[2] + dir[2] * len);
        nrm.push(...nn, ...nn);
        uv.push(t, 0, t, 1);
        targets.forEach(({ src }, ti) => {
          const tp = src.getPositions()!;
          const dx = tp[v * 3] - P[v * 3], dy = tp[v * 3 + 1] - P[v * 3 + 1], dz = tp[v * 3 + 2] - P[v * 3 + 2];
          const i0 = (base + j * 2) * 3;
          morphPos[ti].push(pos[i0] + dx, pos[i0 + 1] + dy, pos[i0 + 2] + dz, pos[i0 + 3] + dx, pos[i0 + 4] + dy, pos[i0 + 5] + dz);
        });
        if (j < nL - 1) { const r0 = base + j * 2, r1 = r0 + 2; ind.push(r0, r0 + 1, r1, r1, r0 + 1, r1 + 1); }
      });
    }
    if (ind.length) {
      const m = skinnedPart(scene, `__felLashes_${body.uniqueId}`, body, headIdx, new Float32Array(pos), new Float32Array(nrm), new Float32Array(uv), ind);
      m.material = lashMat;
      if (targets.length) {
        const tm = new MorphTargetManager(scene);
        targets.forEach(({ src }, ti) => { const dst = new MorphTarget(src.name, src.influence, scene); dst.setPositions(new Float32Array(morphPos[ti])); tm.addTarget(dst); });
        m.morphTargetManager = tm;
      }
      made.push(m);
    }
  }

  // the face morphs follow the body's (the Creator sets them at spawn; a Closet drag sets them live): seven floats a frame
  let obs: Observer<Scene> | null = null;
  if (targets.length) {
    const lashTargets = made[1]?.morphTargetManager;
    obs = scene.onBeforeRenderObservable.add(() => {
      targets.forEach(({ src, dst }, i) => {
        if (dst.influence !== src.influence) dst.influence = src.influence;
        const l = lashTargets?.getTarget(i); if (l && l.influence !== src.influence) l.influence = src.influence;
      });
    });
  }
  for (const m of made) { try { void m.material?.forceCompilationAsync(m).catch(() => undefined); } catch { /* a headless engine */ } }
  return {
    meshes: made,
    dispose() {
      if (obs) scene.onBeforeRenderObservable.remove(obs);
      for (const m of made) { try { m.morphTargetManager?.dispose(); m.dispose(false, false); } catch { /* gone with the scene */ } }
      made.length = 0;
    },
  };
}

/** A part skinned 100 % to the body's Head bone, in the body's mesh space, riding the body's world transform. */
function skinnedPart(scene: Scene, name: string, body: Mesh, headIdx: number, pos: Float32Array, nrm: Float32Array, uv: Float32Array, ind: readonly number[]): Mesh {
  const n = pos.length / 3;
  const m = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = pos; vd.normals = nrm; vd.uvs = uv; vd.indices = Array.from(ind);
  const mi = new Float32Array(n * 4), mw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { mi[i * 4] = headIdx; mw[i * 4] = 1; }
  vd.matricesIndices = mi; vd.matricesWeights = mw;
  vd.applyToMesh(m, false);
  m.skeleton = body.skeleton;
  m.numBoneInfluencers = 1;
  m.parent = body;                                         // the body's world (a skinned glTF part's own node is identity under it)
  m.isPickable = false;
  m.receiveShadows = true;
  m.alwaysSelectAsActiveMesh = false;
  m.metadata = { felNoInk: true, felBrows: true };
  // culled with the body's box (a copy: a part's own bind box is only the head's, and a dunk carries the head far from it)
  const bb = body.getBoundingInfo();
  m.setBoundingInfo(new BoundingInfo(bb.minimum.clone(), bb.maximum.clone()));
  return m;
}
