/**
 * LANTERNSIDE — ONE DISTRICT DRESSED (quality pass 7, docs/QUALITY-PLAN-ITEMS.md #68; `city.districtDressed`, ships 0).
 *
 * The open-world look test: Floodlight Hill, the district the layout itself describes as "banners, ticket gates, big concourses" and
 * the one whose concourse pieces stand empty today (cityBlocks 'stadia': a venue on every other piece, bare ground on the rest).
 * Chosen for its measured phone headroom too: 42 draws / 24 active meshes recorded there against the city row's 76 / 56
 * (scripts/probes/city-cull/record.jsonl, lib/babylon/config/mobileBudget.json).
 *
 * The kit is in-house and built in code, in the city's own style (vertex colour, no file, no texture: the city row has no texture
 * headroom, 88 of 88 MB): streets (kerbs, lane dashes, crosswalks), concourses (paving bands, banner poles, a ticket gate, benches,
 * planters) and the venues' entrances (awnings, a plinth). Three meshes at most, near pieces only, each one draw:
 *   city_dress_near   everything lit (the rig's one key and its shadows: #25)
 *   city_dress_glow   the gate's and the awnings' light strips (unlit)
 *   city_dress_feet   a soft dark pool under every bench, planter, gate and pole (#26), vertex alpha, no texture
 * With the switch off none of this file's mount is called: the city's meshes and materials are today's, to the count.
 * Scenery only: no colliders (cityWorld is not touched), so a bench can be walked through. Nothing here was judged on a screen.
 */
import { Color3, Mesh, StandardMaterial, VertexData, type Scene, type TransformNode } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { cellKey, cityDistrictById, cityTiersAround, pieceRect, ringsFor, streamCentre, type CityCell } from './cityLayout';
import { ROAD_HALF, lotOf, pieceContent, type Building } from './cityBlocks';
import { DOORS_OFF, type DoorsOn } from './cityDoors';
import { Geo } from './cityView';
import { cityDressKitOn } from './cityDressSwitches';   // quality pass 10: with city.dressKit on the kit draws this district (cityDressKit.ts)

/** city.districtDressed: 1 = Floodlight Hill is dressed (streets, concourses, entrances); 0 = the city exactly as before. */
export const CITY_DISTRICT_DRESSED = 0;
export const cityDistrictDressedOn = (): boolean => feel('city.districtDressed', CITY_DISTRICT_DRESSED) >= 0.5;

/** The one district dressed. */
export const DRESSED_DISTRICT = 'floodlight';
/** The most triangles the dressing may put near the player (all three meshes), per tier. assumption: the phone's is on the order of the
 *  other near views together (edges 574, life 446, sports 780). */
export const DRESS_MAX_TRIS = { mobile: 2200, desktop: 7000 } as const;
/** What the dressing adds to a frame at most: draws, active meshes, materials, textures. */
export const DRESS_ADDS = { draws: 3, meshes: 3, materials: 3, textures: 0 } as const;

// assumption (every colour and size below, unseen): the district's own blue and a floodlight gold over neutral concrete
const C = {
  kerb: '#C4C8CE', dash: '#E9D38A', stripe: '#E8E6DF', paveA: '#A9AEB6', paveB: '#8F959E', pole: '#6B7480', bannerA: '#5B8BD9', bannerB: '#F2B134',
  canopy: '#3E4A5C', post: '#8A929C', stile: '#C9CED4', seat: '#9C6B3F', seatBack: '#7E5531', planter: '#7B8087', bush: '#3F7A45',
  awning: '#4D78C0', plinth: '#565D68', glow: '#FFF3C4',
} as const;

export interface DressFoot { x: number; z: number; w: number; d: number; dark: number }
export interface DressGeometry { near: Geo; glow: Geo; feet: DressFoot[] }
type Box = Pick<Building, 'minX' | 'maxX' | 'minZ' | 'maxZ' | 'h' | 'y0' | 'wall' | 'roof'>;
const box = (cx: number, cz: number, w: number, d: number, y0: number, y1: number, hex: string, top = hex): Box =>
  ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, y0, h: y1, wall: hex, roof: top });

/** The district's cells. */
export function dressedCells(): CityCell[] { return (cityDistrictById(DRESSED_DISTRICT)?.cells ?? []).map(([k, r]) => [k, r] as CityCell); }

/** What stands on a piece today decides what it takes: a venue gets entrances, an empty concourse gets its furniture, a door's lot
 *  (a game's own building) only its streets. */
export function dressKindOf(k: number, r: number, doors: DoorsOn = DOORS_OFF): 'venue' | 'concourse' | 'streets' {
  const id = `city.${k}.${r}.`, b = pieceContent(k, r, doors).buildings;
  if (b.some((x) => !x.id.startsWith(id) || !/\.(venue|mast|lamps)$/.test(x.id))) return 'streets';
  return b.some((x) => x.id.endsWith('.venue')) ? 'venue' : 'concourse';
}

/** One piece's dressing into `out` (pure apart from Babylon's colour maths). `lite` is the phone's cut. */
export function dressPiece(out: DressGeometry, k: number, r: number, doors: DoorsOn = DOORS_OFF, lite = false): void {
  const p = pieceRect(k, r), lot = lotOf(k, r), g = out.near, cx = (lot.minX + lot.maxX) / 2, cz = (lot.minZ + lot.maxZ) / 2;
  const W = lot.maxX - lot.minX, D = lot.maxZ - lot.minZ;
  // ── streets: a kerb round the lot, lane dashes on the two streets this piece owns, a crosswalk at its corner ──
  g.box(box(cx, lot.minZ + 0.18, W, 0.36, 0, 0.14, C.kerb)); g.box(box(cx, lot.maxZ - 0.18, W, 0.36, 0, 0.14, C.kerb));
  g.box(box(lot.minX + 0.18, cz, 0.36, D - 0.72, 0, 0.14, C.kerb)); g.box(box(lot.maxX - 0.18, cz, 0.36, D - 0.72, 0, 0.14, C.kerb));
  for (let i = 0; i < 6; i++) {
    const t = lot.minX + 4 + i * ((W - 8) / 5);
    g.ground({ minX: t - 1.5, maxX: t + 1.5, minZ: p.minZ - 0.12, maxZ: p.minZ + 0.12, color: C.dash, y: 0.035 });
    if (!lite) { const u = lot.minZ + 4 + i * ((D - 8) / 5); g.ground({ minX: p.minX - 0.12, maxX: p.minX + 0.12, minZ: u - 1.5, maxZ: u + 1.5, color: C.dash, y: 0.035 }); }
  }
  for (let i = 0; i < (lite ? 4 : 5); i++) {
    const z = p.minZ - ROAD_HALF + 1 + i * (lite ? 2.5 : 1.9);
    g.ground({ minX: lot.minX + 1, maxX: lot.minX + 3.6, minZ: z, maxZ: z + 0.6, color: C.stripe, y: 0.04 });
  }
  const kind = dressKindOf(k, r, doors);
  if (kind === 'concourse') {
    // paving bands: the walk from the street to the gate, and across
    g.ground({ minX: cx - 3, maxX: cx + 3, minZ: lot.minZ + 0.4, maxZ: lot.maxZ - 0.4, color: C.paveA, y: 0.025 });
    g.ground({ minX: lot.minX + 0.4, maxX: cx - 3, minZ: cz - 2, maxZ: cz + 2, color: C.paveB, y: 0.025 });
    g.ground({ minX: cx + 3, maxX: lot.maxX - 0.4, minZ: cz - 2, maxZ: cz + 2, color: C.paveB, y: 0.025 });
    // banner poles along the north edge, banners in the district's two colours
    const poles = lite ? 2 : 4;
    for (let i = 0; i < poles; i++) {
      const x = lot.minX + W * ((i + 0.5) / poles), z = lot.minZ + 3;
      g.box(box(x, z, 0.14, 0.14, 0, 6.2, C.pole));
      g.box(box(x + 0.55, z, 0.9, 0.06, 3.3, 5.9, (i + k + r) % 2 ? C.bannerA : C.bannerB));
      out.feet.push({ x, z, w: 0.7, d: 0.7, dark: 0.4 });
    }
    // the ticket gate: a canopy on two posts, turnstiles under it, a light strip along its front
    const gz = lot.maxZ - 9;
    g.box(box(cx, gz, 9, 2.6, 2.95, 3.2, C.canopy)); g.box(box(cx - 4.2, gz, 0.22, 0.22, 0, 2.95, C.post)); g.box(box(cx + 4.2, gz, 0.22, 0.22, 0, 2.95, C.post));
    for (const dx of lite ? [-1.6, 1.6] : [-2.6, 0, 2.6]) g.box(box(cx + dx, gz, 0.5, 1.1, 0, 1.15, C.stile, C.canopy));
    out.glow.quad([[cx - 4.4, 2.78, gz + 1.32], [cx + 4.4, 2.78, gz + 1.32], [cx + 4.4, 2.94, gz + 1.32], [cx - 4.4, 2.94, gz + 1.32]], [0, 0, 1], C.glow);
    out.feet.push({ x: cx, z: gz, w: 9.6, d: 3.2, dark: 0.3 });
    // benches facing the walk, planters beside them
    for (const side of lite ? [-1] : [-1, 1]) {
      const bx = cx + side * 5.2, bz = cz + 8;
      g.box(box(bx, bz, 0.55, 2.1, 0.36, 0.46, C.seat)); g.box(box(bx + side * 0.25, bz, 0.08, 2.1, 0.46, 0.95, C.seatBack));
      out.feet.push({ x: bx, z: bz, w: 1, d: 2.4, dark: 0.42 });
    }
    for (const side of lite ? [1] : [-1, 1]) {
      const px = cx + side * 5.2, pz = cz - 8;
      g.box(box(px, pz, 1.5, 1.5, 0, 0.6, C.planter));
      g.box(box(px, pz, 1.3, 1.3, 0.6, 1.55, C.bush), 0.45);
      out.feet.push({ x: px, z: pz, w: 1.9, d: 1.9, dark: 0.42 });
    }
  } else if (kind === 'venue') {
    const v = pieceContent(k, r, doors).buildings.find((b) => b.id.endsWith('.venue'))!;
    const vx = (v.minX + v.maxX) / 2;
    // an awning over the north and south entrances, a light strip under each; a plinth round the foot (not on a phone)
    for (const [z, n] of [[v.minZ - 1.3, -1], [v.maxZ + 1.3, 1]] as const) {
      g.box(box(vx, z, 12, 2.6, 3.4, 3.7, C.awning));
      out.glow.quad([[vx - 5.6, 3.22, z + n * 1.28], [vx + 5.6, 3.22, z + n * 1.28], [vx + 5.6, 3.38, z + n * 1.28], [vx - 5.6, 3.38, z + n * 1.28]], [0, 0, n], C.glow);
      out.feet.push({ x: vx, z, w: 12.4, d: 3, dark: 0.28 });
    }
    if (!lite) {
      const vz = (v.minZ + v.maxZ) / 2, vw = v.maxX - v.minX, vd = v.maxZ - v.minZ;
      g.box(box(vx, v.minZ - 0.1, vw + 0.4, 0.2, 0, 1, C.plinth)); g.box(box(vx, v.maxZ + 0.1, vw + 0.4, 0.2, 0, 1, C.plinth));
      g.box(box(v.minX - 0.1, vz, 0.2, vd, 0, 1, C.plinth)); g.box(box(v.maxX + 0.1, vz, 0.2, vd, 0, 1, C.plinth));
    }
  }
}

/** The dressing for a list of pieces. */
export function dressGeometry(cells: readonly CityCell[], doors: DoorsOn = DOORS_OFF, lite = false): DressGeometry {
  const out: DressGeometry = { near: new Geo(), glow: new Geo(), feet: [] };
  for (const [k, r] of cells) dressPiece(out, k, r, doors, lite);
  return out;
}
/** A foot is a fan of eight triangles (a dark centre fading to nothing at its rim). */
export const FOOT_TRIS = 8;
/** Triangles in a dressing, all three meshes. */
export function dressTris(g: DressGeometry): number { return (g.near.idx.length + g.glow.idx.length) / 3 + g.feet.length * FOOT_TRIS; }

/** The district's pieces in the near rings of a player at (x, z) on a tier (the view's rule; the test reads it too). */
export function dressNearAt(x: number, z: number, tier: string): CityCell[] {
  const tiers = cityTiersAround(x, z, ringsFor(tier));
  // a phone dresses its full ring only (3 × 3 pieces); a desktop every piece that is not far
  return dressedCells().filter(([k, r]) => { const t = tiers.get(cellKey(k, r)) ?? 'far'; return tier === 'mobile' ? t === 'full' : t !== 'far'; });
}

/** The pools under the furniture: one mesh, vertex alpha (dark centre, clear rim), a hair over the paving. No texture. */
function feetMesh(scene: Scene, feet: readonly DressFoot[]): Mesh {
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  for (const f of feet) {
    const base = pos.length / 3;
    pos.push(f.x, 0.05, f.z); col.push(0, 0, 0, f.dark);
    for (let i = 0; i < FOOT_TRIS; i++) {
      const a = (i / FOOT_TRIS) * Math.PI * 2;
      pos.push(f.x + Math.cos(a) * f.w * 0.75, 0.05, f.z + Math.sin(a) * f.d * 0.75); col.push(0, 0, 0, 0);
    }
    for (let i = 0; i < FOOT_TRIS; i++) idx.push(base, base + 1 + ((i + 1) % FOOT_TRIS), base + 1 + i);
  }
  const m = new Mesh('city_dress_feet', scene), vd = new VertexData();
  vd.positions = pos; vd.colors = col; vd.indices = idx; vd.normals = pos.map((_, i) => (i % 3 === 1 ? 1 : 0));
  vd.applyToMesh(m, false);
  m.hasVertexAlpha = true;
  return m;
}

export interface DressView {
  stream(x: number, z: number): void;
  stats(): { pieces: number; tris: number; meshes: number };
  dispose(): void;
}

/** Mount the dressed district's near meshes. Call only with the switch on (CityMode does): off, nothing of this exists. */
export function mountDressView(scene: Scene, parent: TransformNode | null, o: { tier: string; streamOn: boolean; doors?: DoorsOn }): DressView {
  // quality pass 10 (city.dressKit, ships 0 = everything below as before): the kit draws Floodlight Hill in its own three meshes, so this makes none
  if (cityDressKitOn()) return { stream() { /* the kit's */ }, stats: () => ({ pieces: 0, tris: 0, meshes: 0 }), dispose() { /* nothing made */ } };
  const lit = new StandardMaterial('city_dress_mat', scene); lit.specularColor = new Color3(0.05, 0.05, 0.05);
  const glow = new StandardMaterial('city_dress_glow_mat', scene); glow.disableLighting = true; glow.backFaceCulling = false; glow.emissiveColor = Color3.FromHexString(C.glow); glow.diffuseColor = Color3.Black(); glow.specularColor = Color3.Black();
  const dark = new StandardMaterial('city_dress_feet_mat', scene); dark.disableLighting = true; dark.emissiveColor = Color3.Black(); dark.diffuseColor = Color3.Black(); dark.specularColor = Color3.Black(); dark.zOffset = -2;
  const lite = o.tier === 'mobile';
  let meshes: Mesh[] = [], near = '', tris = 0, pieces = 0, centre: CityCell | null = null;
  const build = (cells: readonly CityCell[]): void => {
    const key = cells.map(([k, r]) => cellKey(k, r)).join(';');
    if (key === near) return;
    near = key;
    for (const m of meshes) m.dispose();
    meshes = []; tris = 0; pieces = cells.length;
    if (!cells.length) return;
    const g = dressGeometry(cells, o.doors ?? DOORS_OFF, lite);
    const add = (m: Mesh, mat: StandardMaterial, shadows: boolean): void => {
      m.parent = parent; m.isPickable = false; m.material = mat; m.receiveShadows = shadows; m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true; meshes.push(m);
    };
    if (!g.near.empty) add(g.near.mesh('city_dress_near', scene), lit, true);
    if (!g.glow.empty) add(g.glow.mesh('city_dress_glow', scene), glow, false);
    if (g.feet.length) add(feetMesh(scene, g.feet), dark, false);
    tris = dressTris(g);
  };
  return {
    stream(x, z) {
      if (!o.streamOn) { if (!centre) { centre = [0, 0]; build(dressedCells()); } return; }
      const c = streamCentre(centre, x, z);
      if (centre && c[0] === centre[0] && c[1] === centre[1]) return;
      centre = c;
      build(dressNearAt(x, z, o.tier));
    },
    stats: () => ({ pieces, tris, meshes: meshes.length }),
    dispose() { for (const m of meshes) m.dispose(); meshes = []; lit.dispose(); glow.dispose(); dark.dispose(); },
  };
}
