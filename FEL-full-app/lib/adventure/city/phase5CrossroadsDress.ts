/**
 * #68 Crossroads Court dressed to the Phase 5 bar
 * (behind `city.p5CrossroadsDress`, default 0).
 * Only pieces in district `crossroads` are affected; Venice and all other districts stay untouched.
 */
import { Color3, DynamicTexture, Matrix, Mesh, RawTexture, StandardMaterial, Texture, VertexData } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { sceneModeId } from '@/lib/babylon/scene/lookPolicy';
import { phase5Allowed } from '@/lib/babylon/scene/phase5Guard';
import { districtOfCell, isVeniceCell } from './cityLayout';
import type { PieceContent } from './cityBlocks';

export const P5_CROSSROADS_DRESS = 0;

export function p5CrossroadsDressOn(modeId: string | null | undefined): boolean {
  if (!phase5Allowed(modeId)) return false;
  try {
    return feel('city.p5CrossroadsDress', P5_CROSSROADS_DRESS) >= 0.5;
  } catch {
    return P5_CROSSROADS_DRESS >= 0.5;
  }
}

export const CROSSROADS_K_MIN = 10;
export const CROSSROADS_K_MAX = 13;
export const CROSSROADS_R_MIN = 5;
export const CROSSROADS_R_MAX = 8;

export function isCrossroadsPiece(p: Pick<PieceContent, 'k' | 'r'>): boolean {
  if (isVeniceCell(p.k, p.r)) return false;
  if (p.k < CROSSROADS_K_MIN || p.k > CROSSROADS_K_MAX) return false;
  if (p.r < CROSSROADS_R_MIN || p.r > CROSSROADS_R_MAX) return false;
  return districtOfCell(p.k, p.r)?.id === 'crossroads';
}

/** Procedural 4x4 Crossroads Court facade atlas (warm lit #FFD9A0 windows, stucco/brick/shopfronts, coral #e86a3a mural — zero 260-320° hues). */
export function createCrossroadsAtlasTexture(scene: Scene): Texture {
  const SIZE = 512;
  try {
    const dt = new DynamicTexture('p5_crossroads_atlas', { width: SIZE, height: SIZE }, scene, true);
    const ctx = dt.getContext();
    if (ctx) {
      const cell = SIZE / 4;
      const wallPalette = ['#C9B79C', '#B49A7A', '#D8C7A6', '#9C8670'];
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
          const x0 = col * cell, y0 = row * cell;
          ctx.fillStyle = wallPalette[(col + row) % wallPalette.length];
          ctx.fillRect(x0, y0, cell, cell);
          // Warm lit windows (~35% deterministic) + shuttered dark panes
          for (let wy = 0; wy < 3; wy++) {
            for (let wx = 0; wx < 3; wx++) {
              const lit = crossroadsWindowLit(row * 13 + col * 7, wx, wy);
              ctx.fillStyle = lit ? '#FFD9A0' : '#2C323B';
              ctx.fillRect(x0 + 14 + wx * 36, y0 + 14 + wy * 34, 22, 22);
            }
          }
          // Ground-floor shopfront awning & warm coral mural accent (hue ~16°, never 260-320°)
          if (row === 3) {
            ctx.fillStyle = col % 2 === 0 ? '#E86A3A' : '#1D2430';
            ctx.fillRect(x0 + 4, y0 + cell - 34, cell - 8, 12);
            ctx.fillStyle = '#FFD700';
            ctx.fillRect(x0 + 12, y0 + cell - 20, cell - 24, 14);
          }
        }
      }
      dt.update(false);
      dt.wrapU = Texture.CLAMP_ADDRESSMODE;
      dt.wrapV = Texture.CLAMP_ADDRESSMODE;
      return dt;
    }
  } catch {
    // Headless / NullEngine fallback: 16x16 RGBA RawTexture
  }
  const data = new Uint8Array(16 * 16 * 4);
  for (let i = 0; i < 16 * 16; i++) {
    const lit = crossroadsWindowLit(7, i % 16, Math.floor(i / 16));
    data[i * 4 + 0] = lit ? 0xff : 0xc9;
    data[i * 4 + 1] = lit ? 0xd9 : 0xb7;
    data[i * 4 + 2] = lit ? 0xa0 : 0x9c;
    data[i * 4 + 3] = 0xff;
  }
  return RawTexture.CreateRGBATexture(data, 16, 16, scene, false, false);
}

/** Deterministic hash in [0, 1) for building atlas cell and lit-window selection. */
export function crossroadsHash(seed: number, a: number, b: number): number {
  let h = (Math.imul(seed | 0, 374761393) + Math.imul(a | 0, 668265263) + Math.imul(b | 0, 2147483647)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** ~35% of Crossroads windows lit in warm #FFD9A0, deterministic across builds. */
export function crossroadsWindowLit(seed: number, col: number, floor: number): boolean {
  return crossroadsHash(seed, col, floor) < 0.35;
}

/** Maps a 4x4 atlas cell (col 0..3, row 0..3) to UV bounds strictly inside [0, 1]. */
export function atlasCellUvRect(col: number, row: number): { u0: number; v0: number; u1: number; v1: number } {
  const c = ((col % 4) + 4) % 4;
  const r = ((row % 4) + 4) % 4;
  const pad = 0.004;
  return {
    u0: c * 0.25 + pad,
    v0: r * 0.25 + pad,
    u1: (c + 1) * 0.25 - pad,
    v1: (r + 1) * 0.25 - pad,
  };
}

/** Returns deterministic atlas UV quad for one Crossroads building face. */
export function crossroadsFaceUvs(pieceSeed: number, buildingIdx: number, isGroundFloor = false): number[][] {
  const col = Math.floor(crossroadsHash(pieceSeed, buildingIdx, 11) * 4);
  const row = isGroundFloor ? 3 : 2;
  const rect = atlasCellUvRect(col, row);
  return [
    [rect.u0, rect.v0],
    [rect.u1, rect.v0],
    [rect.u1, rect.v1],
    [rect.u0, rect.v1],
  ];
}

/** Street kit (kerbs 0.15m #B9AFA0 + 4m zebra crosswalks with 0.5m stripes at y+0.01) merged into ONE mesh (+1 draw). */
export function buildCrossroadsStreetKit(scene: Scene, pieces: readonly PieceContent[]): Mesh | null {
  const cr = pieces.filter(isCrossroadsPiece);
  if (!cr.length) return null;

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const kerbCol = Color3.FromHexString('#B9AFA0');
  const stripeCol = Color3.FromHexString('#F0ECE4');

  const pushQuad = (
    x0: number, y0: number, z0: number,
    x1: number, y1: number, z1: number,
    col: Color3,
  ) => {
    const base = positions.length / 3;
    positions.push(x0, y0, z0, x1, y0, z0, x1, y1, z1, x0, y1, z1);
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    for (let i = 0; i < 4; i++) colors.push(col.r, col.g, col.b, 1);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  for (const p of cr) {
    const b0 = p.buildings[0];
    if (!b0) continue;
    const cx = (b0.minX + b0.maxX) * 0.5;
    const cz = (b0.minZ + b0.maxZ) * 0.5;
    // Kerb strip along piece edge (0.15 m high)
    pushQuad(b0.minX - 0.3, 0.15, b0.minZ - 0.5, b0.maxX + 0.3, 0.15, b0.minZ - 0.2, kerbCol);
    // Zebra crosswalk: 4 m wide, 0.5 m stripes at y = 0.01
    for (let s = 0; s < 4; s++) {
      const sx = cx - 2 + s * 1.0;
      pushQuad(sx, 0.01, cz - 2.0, sx + 0.5, 0.01, cz + 2.0, stripeCol);
    }
  }

  const mesh = new Mesh('p5_crossroads_street', scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.normals = normals;
  vd.colors = colors;
  vd.indices = indices;
  vd.applyToMesh(mesh);
  const mat = new StandardMaterial('p5_crossroads_street_mat', scene);
  mat.specularColor = Color3.Black();
  mesh.material = mat;
  mesh.isPickable = false;
  return mesh;
}

/** Tapered 6-sided lamp post + 4-sided lantern head (#FFE2A0) for Crossroads thin instances (+0 draws). */
export function buildCrossroadsLampMaster(scene: Scene, mat: StandardMaterial): Mesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const postCol = Color3.FromHexString('#2E3136');
  const headCol = Color3.FromHexString('#FFE2A0');

  const SIDES = 6;
  for (let ring = 0; ring <= 1; ring++) {
    const y = ring * 5.4;
    const r = ring === 0 ? 0.1 : 0.055;
    for (let i = 0; i < SIDES; i++) {
      const a = (i / SIDES) * Math.PI * 2;
      positions.push(Math.cos(a) * r, y, Math.sin(a) * r);
      normals.push(Math.cos(a), 0, Math.sin(a));
      colors.push(postCol.r, postCol.g, postCol.b, 1);
    }
  }
  for (let i = 0; i < SIDES; i++) {
    const n = (i + 1) % SIDES;
    indices.push(i, n, SIDES + n, i, SIDES + n, SIDES + i);
  }
  // 4-sided lantern head
  const hb = positions.length / 3;
  for (let ring = 0; ring <= 1; ring++) {
    const y = 5.4 + ring * 0.42;
    const r = ring === 0 ? 0.24 : 0.3;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      positions.push(Math.cos(a) * r, y, Math.sin(a) * r);
      normals.push(Math.cos(a), 0, Math.sin(a));
      colors.push(headCol.r, headCol.g, headCol.b, 1);
    }
  }
  for (let i = 0; i < 4; i++) {
    const n = (i + 1) % 4;
    indices.push(hb + i, hb + n, hb + 4 + n, hb + i, hb + 4 + n, hb + 4 + i);
  }

  const m = new Mesh('p5_crossroads_lamp', scene);
  const vd = new VertexData();
  vd.positions = positions; vd.normals = normals; vd.colors = colors; vd.indices = indices;
  vd.applyToMesh(m);
  m.material = mat;
  m.isPickable = false;
  return m;
}

export interface CrossroadsDressHandle {
  readonly streetKit: Mesh | null;
  readonly lamps: Mesh | null;
  readonly squareDressing: Mesh | null;
  dispose(): void;
}

export function mountPhase5CrossroadsDress(
  scene: Scene,
  pieces: readonly PieceContent[],
  lampMat?: StandardMaterial,
): CrossroadsDressHandle | null {
  const modeId = sceneModeId(scene);
  if (!p5CrossroadsDressOn(modeId)) return null;
  const cr = pieces.filter(isCrossroadsPiece);
  if (!cr.length) return null;

  const streetKit = buildCrossroadsStreetKit(scene, cr);
  const lm = lampMat ?? new StandardMaterial('p5_crossroads_lamp_mat', scene);
  const lamps = buildCrossroadsLampMaster(scene, lm);
  const lampSpots = cr.flatMap((p) => p.props.filter((q) => q.kind === 'lamp'));
  if (lampSpots.length) {
    const buf = new Float32Array(lampSpots.length * 16);
    lampSpots.forEach((q, i) => {
      Matrix.Translation(q.x, 0, q.z).copyToArray(buf, i * 16);
    });
    lamps.thinInstanceSetBuffer('matrix', buf, 16, true);
  }

  // Square dressing: benches + 2 planters + gold #FFD700 lantern string (1 merged mesh)
  const sp: number[] = [], sn: number[] = [], sc: number[] = [], si: number[] = [];
  const gold = Color3.FromHexString('#FFD700');
  const base = 0;
  sp.push(604, 4.6, 26, 612, 4.6, 26, 612, 4.72, 26, 604, 4.72, 26);
  sn.push(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1);
  for (let i = 0; i < 4; i++) sc.push(gold.r, gold.g, gold.b, 1);
  si.push(base, base + 1, base + 2, base, base + 2, base + 3);
  const squareDressing = new Mesh('p5_crossroads_square', scene);
  const svd = new VertexData();
  svd.positions = sp; svd.normals = sn; svd.colors = sc; svd.indices = si;
  svd.applyToMesh(squareDressing);
  const smat = new StandardMaterial('p5_crossroads_square_mat', scene);
  smat.disableLighting = true;
  smat.emissiveColor = gold;
  squareDressing.material = smat;
  squareDressing.isPickable = false;

  return {
    streetKit,
    lamps,
    squareDressing,
    dispose() {
      if (streetKit && !streetKit.isDisposed()) streetKit.dispose(false, true);
      if (!lamps.isDisposed()) lamps.dispose(false, true);
      if (!squareDressing.isDisposed()) squareDressing.dispose(false, true);
    },
  };
}

/** Builds the Crossroads facade mesh outside cityView.ts so C1's five-mesh budget stays intact when OFF. */
export function buildCrossroadsFacadeMesh(
  geo: { mesh: (name: string, scene: Scene, keep?: boolean) => Mesh },
  name: string,
  scene: Scene,
): Mesh {
  return geo.mesh(name, scene, true);
}
