/**
 * ONE DRAW PER FEL BODY (polish pass, 2026-12-28).
 *
 * A finished body is 7 to 9 skinned parts, each its own material and so its own draw: 27 agents cost about 250 yard
 * draws against the old 84. Here the parts of one copy are joined into ONE skinned mesh on the same skeleton, and their
 * base-colour maps are packed into ONE atlas texture, so the body draws once and keeps its FEL look.
 *
 * Every part sits at identity under the same armature and shares one skeleton, so the join is a straight concatenation
 * of positions, normals, skin indices and weights, with each part's UVs moved into its atlas cell.
 *
 * Hair can tile: cast-one's braids run v up to about 6.2 and many triangles cross a repeat, so the hair cell holds the
 * hair map repeated as many times as the UVs span (and the same across u). Every other part stays inside 0..1.
 *
 * Alpha-tested parts (hair) keep their alpha in the atlas, and the joined material alpha-tests; opaque parts are
 * written fully opaque.
 */

import { imagePixels, type DecodedImage } from './agentFelTextures';
import { Mesh, PBRMaterial, RawTexture, Texture, VertexBuffer, VertexData, Constants, type AbstractMesh, type Scene } from '@babylonjs/core';

interface Cell { x: number; y: number; w: number; h: number; repU: number; repV: number }

const CELL = 256;
const PAD = 2;
/** Largest atlas packed in memory before it is downscaled for upload. */
export const ATLAS_PACK_MAX_W = 1024;
export const ATLAS_PACK_MAX_H = 4096;

async function pixelsOf(tex: Texture | null): Promise<{ data: Uint8Array; w: number; h: number } | null> {
  if (!tex) return null;
  try {
    // KTX2 maps give an empty array from Texture.readPixels; the engine's own read returns the decoded pixels.
    const size = tex.getSize();
    const it = tex.getInternalTexture();
    let px: ArrayBufferView | null = null;
    if (it) { try { px = await tex.getScene()!.getEngine()._readTexturePixels(it, size.width, size.height); } catch { px = null; } }
    if (!px || px.byteLength === 0) px = await tex.readPixels();
    if (!px || px.byteLength === 0) return null;
    const s = tex.getSize();
    const n = s.width * s.height;
    const src = px as unknown as ArrayLike<number>;
    const out = new Uint8Array(n * 4);
    const float = !(src instanceof Uint8Array) && !(src instanceof Uint8ClampedArray);
    const comps = Math.round(src.length / n);
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 4; c++) {
        const v = c < comps ? src[i * comps + c] : (c === 3 ? (float ? 1 : 255) : 0);
        out[i * 4 + c] = float ? Math.round(Math.max(0, Math.min(1, v)) * 255) : v;
      }
    }
    return { data: out, w: s.width, h: s.height };
  } catch {
    return null;
  }
}

/** Bilinear sample of a source map at wrapped u, v (0..1 inside one repeat). */
function sample(src: { data: Uint8Array; w: number; h: number }, u: number, v: number, out: Uint8Array, o: number, alpha: boolean): void {
  const x = u * src.w - 0.5, y = v * src.h - 0.5;
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const wrap = (a: number, n: number) => ((a % n) + n) % n;
  for (let c = 0; c < 4; c++) {
    if (c === 3 && !alpha) { out[o + 3] = 255; continue; }
    const p = (xx: number, yy: number) => src.data[(wrap(yy, src.h) * src.w + wrap(xx, src.w)) * 4 + c];
    const top = p(x0, y0) * (1 - fx) + p(x0 + 1, y0) * fx;
    const bot = p(x0, y0 + 1) * (1 - fx) + p(x0 + 1, y0 + 1) * fx;
    out[o + c] = Math.round(top * (1 - fy) + bot * fy);
  }
}

export interface JoinedBody { readonly mesh: Mesh; readonly material: PBRMaterial; readonly atlas: RawTexture }

/**
 * Joins the skinned parts of one body copy into one mesh. Returns null if the parts cannot be joined (no skeleton,
 * missing attributes), so the caller keeps the parts as they are.
 */
export async function joinBodyParts(scene: Scene, parts: readonly AbstractMesh[], name: string, decoded?: Map<string, DecodedImage> | null): Promise<JoinedBody | null> {
  const list = parts.filter((m): m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0 && !!m.skeleton);
  if (list.length < 2) return null;
  const sk = list[0].skeleton!;
  if (!list.every((m) => m.skeleton === sk && m.getVerticesData(VertexBuffer.UVKind) && m.getVerticesData(VertexBuffer.MatricesIndicesKind))) return null;

  // cells: a 4 x 4 grid of CELL px; hair takes a taller block when it tiles
  const info = list.map((m) => {
    const uv = m.getVerticesData(VertexBuffer.UVKind)!;
    let maxU = 0, maxV = 0;
    for (let i = 0; i < uv.length; i += 2) { maxU = Math.max(maxU, uv[i]); maxV = Math.max(maxV, uv[i + 1]); }
    return { m, repU: Math.max(1, Math.ceil(maxU - 1e-4)), repV: Math.max(1, Math.ceil(maxV - 1e-4)) };
  });
  const cols = 4;
  const atlasW = cols * CELL;
  // simple shelf pack: normal cells first in rows, tiled hair last
  const cells = new Map<Mesh, Cell>();
  let cx = 0, cy = 0, rowH = 0;
  const plain = info.filter((i) => i.repU === 1 && i.repV === 1);
  const tiled = info.filter((i) => !(i.repU === 1 && i.repV === 1));
  for (const i of plain) {
    if (cx + CELL > atlasW) { cx = 0; cy += rowH; rowH = 0; }
    cells.set(i.m, { x: cx, y: cy, w: CELL, h: CELL, repU: 1, repV: 1 });
    cx += CELL; rowH = Math.max(rowH, CELL);
  }
  cy += rowH; cx = 0;
  let atlasH = cy;
  for (const i of tiled) {
    const w = CELL * i.repU, h = CELL * i.repV;
    if (cx + w > atlasW) { cx = 0; cy = atlasH; }
    cells.set(i.m, { x: cx, y: cy, w, h, repU: i.repU, repV: i.repV });
    cx += w; atlasH = Math.max(atlasH, cy + h);
  }
  atlasH = Math.max(atlasH, cy);
  // power-of-two height
  let H = 1; while (H < atlasH) H *= 2;

  // Refuse an oversized atlas before allocating it. The cast body's tiled hair needs 1024 x 4096 here (16 MiB) and is
  // uploaded smaller below; anything larger leaves the agent with its unjoined parts.
  if (!Number.isFinite(H) || atlasW > ATLAS_PACK_MAX_W || H > ATLAS_PACK_MAX_H) return null;
  for (const cell of cells.values()) {
    if (cell.x < 0 || cell.y < 0 || cell.x + cell.w > atlasW || cell.y + cell.h > H) return null;
  }

  const atlas = new Uint8Array(atlasW * H * 4);
  let anyAlphaTest = false;
  for (const { m } of info) {
    const cell = cells.get(m)!;
    const mat = m.material as PBRMaterial | null;
    const alphaTest = !!mat && mat.transparencyMode === PBRMaterial.PBRMATERIAL_ALPHATEST;
    if (alphaTest) anyAlphaTest = true;
    const dimg = decoded && mat ? decoded.get(mat.name.toLowerCase()) : undefined;
    const src = dimg ? imagePixels(dimg, Math.min(dimg.w, 512), Math.min(dimg.h, 512)) : await pixelsOf((mat?.albedoTexture as Texture | null) ?? null);
    const base = mat?.albedoColor;
    for (let y = 0; y < cell.h; y++) {
      for (let x = 0; x < cell.w; x++) {
        const o = ((cell.y + y) * atlasW + cell.x + x) * 4;
        if (src) {
          const u = ((x + 0.5) / cell.w) * cell.repU;
          const v = ((y + 0.5) / cell.h) * cell.repV;
          sample(src, u - Math.floor(u), v - Math.floor(v), atlas, o, alphaTest);
          if (base) { atlas[o] = Math.round(atlas[o] * base.r); atlas[o + 1] = Math.round(atlas[o + 1] * base.g); atlas[o + 2] = Math.round(atlas[o + 2] * base.b); }
        } else {
          atlas[o] = Math.round((base?.r ?? 0.7) * 255); atlas[o + 1] = Math.round((base?.g ?? 0.7) * 255); atlas[o + 2] = Math.round((base?.b ?? 0.7) * 255); atlas[o + 3] = 255;
        }
      }
    }
    // padding: copy edge pixels outward so bilinear filtering never pulls a neighbour cell in
    for (let p = 1; p <= PAD; p++) {
      for (let y = -p; y < cell.h + p; y++) {
        for (const x of [-p, cell.w - 1 + p]) {
          const sx = Math.max(0, Math.min(cell.w - 1, x)), sy = Math.max(0, Math.min(cell.h - 1, y));
          const dx = cell.x + x, dy = cell.y + y;
          if (dx < 0 || dy < 0 || dx >= atlasW || dy >= H) continue;
          atlas.set(atlas.subarray(((cell.y + sy) * atlasW + cell.x + sx) * 4, ((cell.y + sy) * atlasW + cell.x + sx) * 4 + 4), (dy * atlasW + dx) * 4);
        }
      }
      for (let x = -p; x < cell.w + p; x++) {
        for (const y of [-p, cell.h - 1 + p]) {
          const sx = Math.max(0, Math.min(cell.w - 1, x)), sy = Math.max(0, Math.min(cell.h - 1, y));
          const dx = cell.x + x, dy = cell.y + y;
          if (dx < 0 || dy < 0 || dx >= atlasW || dy >= H) continue;
          atlas.set(atlas.subarray(((cell.y + sy) * atlasW + cell.x + sx) * 4, ((cell.y + sy) * atlasW + cell.x + sx) * 4 + 4), (dy * atlasW + dx) * 4);
        }
      }
    }
  }

  // geometry
  const pos: number[] = [], nrm: number[] = [], uvOut: number[] = [], idx: number[] = [], ji: number[] = [], jw: number[] = [];
  let vbase = 0;
  for (const m of list) {
    const cell = cells.get(m)!;
    const p = m.getVerticesData(VertexBuffer.PositionKind)!;
    const n = m.getVerticesData(VertexBuffer.NormalKind);
    const uv = m.getVerticesData(VertexBuffer.UVKind)!;
    const a = m.getVerticesData(VertexBuffer.MatricesIndicesKind)!;
    const w = m.getVerticesData(VertexBuffer.MatricesWeightsKind)!;
    const count = p.length / 3;
    for (let i = 0; i < count; i++) {
      pos.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
      nrm.push(n ? n[i * 3] : 0, n ? n[i * 3 + 1] : 1, n ? n[i * 3 + 2] : 0);
      const u = Math.max(0, uv[i * 2]), v = Math.max(0, uv[i * 2 + 1]);
      // RawTexture is uploaded flipped compared with the loader's textures? handled by invertY below
      uvOut.push((cell.x + PAD + (u / cell.repU) * (cell.w - 2 * PAD)) / atlasW, (cell.y + PAD + (v / cell.repV) * (cell.h - 2 * PAD)) / H);
      for (let k = 0; k < 4; k++) { ji.push(a[i * 4 + k] ?? 0); jw.push(w[i * 4 + k] ?? 0); }
    }
    const ind = m.getIndices()!;
    for (let k = 0; k < ind.length; k++) idx.push(ind[k] + vbase);
    vbase += count;
  }

  const mesh = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = pos; vd.normals = nrm; vd.uvs = uvOut; vd.indices = idx;
  vd.matricesIndices = ji; vd.matricesWeights = jw;
  vd.applyToMesh(mesh, false);
  mesh.parent = list[0].parent;
  mesh.skeleton = sk;
  mesh.numBoneInfluencers = 4;
  mesh.isPickable = false;
  mesh.receiveShadows = false;

  // Cap the atlas at 1024 x 1024. The braids tile their map about six times, which otherwise pads the cast atlas to
  // 1024 x 4096 (about 21 MB with mipmaps). UVs are normalised, so a smaller upload keeps the same mapping.
  let upW = atlasW, upH = H, upload = atlas;
  if (upH > 2048 || upW > 2048) {
    const src = new OffscreenCanvas(atlasW, H);
    const sctx = src.getContext('2d')!;
    const img = sctx.createImageData(atlasW, H);
    img.data.set(atlas);
    sctx.putImageData(img, 0, 0);
    const dstW = Math.min(upW, 1024), dstH = Math.min(upH, 1024);
    const dst = new OffscreenCanvas(dstW, dstH);
    const dctx = dst.getContext('2d', { willReadFrequently: true })!;
    dctx.imageSmoothingEnabled = true;
    dctx.imageSmoothingQuality = 'high';
    dctx.drawImage(src, 0, 0, dstW, dstH);
    upload = new Uint8Array(dctx.getImageData(0, 0, dstW, dstH).data.buffer.slice(0));
    upW = dstW; upH = dstH;
  }
  const tex = RawTexture.CreateRGBATexture(upload, upW, upH, scene, true, false, Texture.BILINEAR_SAMPLINGMODE);
  tex.name = `${name}_atlas`;
  tex.wrapU = Texture.CLAMP_ADDRESSMODE; tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  tex.gammaSpace = (list[0].material as PBRMaterial | null)?.albedoTexture?.gammaSpace ?? true;

  const material = new PBRMaterial(`${name}_mat`, scene);
  material.albedoTexture = tex;
  material.metallic = 0;
  material.roughness = 0.75;
  if (anyAlphaTest) { material.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST; material.useAlphaFromAlbedoTexture = true; material.backFaceCulling = false; }
  (material.metadata ??= {}).felShaded = true;
  mesh.material = material;
  void Constants;
  return { mesh, material, atlas: tex };
}
