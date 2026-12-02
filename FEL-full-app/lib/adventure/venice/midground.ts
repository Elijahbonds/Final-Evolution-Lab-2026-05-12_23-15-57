/**
 * VENICE HUB — the middle distance (the depth pass, phase 8: docs/DEPTH-PASS-AUDIT.md finding 9, "the hub camera sees one tile
 * repeated across an empty square with the palms far off"; knob venue.hubMidgroundV1, 0 = today).
 *
 * Shipped kits only, no new art (public/models/props: the Kenney CC0 planter, short palms and bushes, and the smooth market tent the
 * Venice sets already use): a few planter islands and a pair of vendor tents on the open concrete east of the courts, between where
 * you arrive and the courts, at the distance the hub camera looks across. Each model is ONE thin-instanced draw however many copies
 * stand (VenueProps' pattern), and a soft dark footprint under each island (one more instanced draw) grounds them on every tier.
 * The phone draws the islands only (the hub's row is tight: 46 / 56 draws); the tents are desktop and high.
 *
 * Where: off every walk the hub routes (the corridors east of each court column at x -46 / -6, the gap between the rows at z -69 that
 * leads to the boat and the story gate, the arrival spot at (12, -20)), inside the park's concrete (x <= 28), and solid: each island
 * is a block in the hub's pieces when the hub's solids are on, so you walk round it as round a palm.
 */

import { Color3, Matrix, Mesh, MeshBuilder, PBRMaterial, Quaternion, SceneLoader, StandardMaterial, Texture, Vector3, type Scene, type TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { feel } from '@/lib/feel-panel/feel';
import { block, type GroundPiece } from '@/lib/babylon/adventure/world/pieces';
import { makeTexture } from '@/lib/babylon/court/texture';
import { kitDir } from '@/lib/babylon/visual/VenueProps';
import { mountZoneHaze } from '../zoneHaze';

/** venue.hubMidgroundV1: 1 = the planter islands and tents in the hub's middle distance; 0 = the open square (the look before).
 *  Owner 2026-12-02 (the open-calls card, round 3: hub planters "Turn it on"): 0 -> 1. */
export const HUB_MIDGROUND_V1 = 1;

export interface MidProp { kit: string; model: string; scale: number; y?: number; yaw?: number; dx?: number; dz?: number }
/** One island: a planter with a short palm in it and a bush at each end (scales: the Kenney units to metres, as the venice-court set). */
export const ISLAND: readonly MidProp[] = [
  { kit: 'city-suburban', model: 'planter', scale: 6 },                                   // 2.4 × 1.8 m, 1.06 m tall
  { kit: 'nature', model: 'tree_palmShort', scale: 3.0, y: 1.0 },                         // a 3.2 m palm standing in its soil
  { kit: 'nature', model: 'plant_bushLarge', scale: 2.6, dx: -1.9 },
  { kit: 'nature', model: 'plant_bushLarge', scale: 2.2, dx: 1.9, yaw: 1.3 },
];
/** The island's footprint on the ground (m) and its solid (a block you walk round). */
export const ISLAND_FOOT = { w: 5.6, d: 2.8 } as const;
export const ISLAND_SOLID = { halfW: 1.3, halfD: 1.0, top: 1.2 } as const;

/** Where the islands stand (x, z, yaw): the open concrete east of the courts. */
export const ISLANDS: ReadonlyArray<readonly [number, number, number]> = [
  [2, -34, 0.35], [20, -38, -0.2], [6, -52, 0.1], [22, -86, 0.25], [5, -94, -0.3], [19, -112, 0], [4, -8, 0], [24, -6, 0.5],
];
/** The vendor tents (desktop / high): a pair on the square's east side, by the gap that leads to the story gate. */
export const TENTS: ReadonlyArray<readonly [number, number, number]> = [[24, -56, -Math.PI / 2], [24, -82, -Math.PI / 2]];
export const TENT = { kit: 'smooth', model: 'market_tent_v2_lod1', scale: 3 } as const;

/** What must stay open (the hub's routes), for the test: a point inside any of these is a walk. */
export const KEEP_CLEAR = {
  corridorsX: [-46, -6] as const, corridorHalfW: 4,
  gapZ: -69, gapHalfW: 6,
  arrival: { x: 12, z: -20, r: 7 },
  parkMaxX: 28,
} as const;

/** Pure: the islands' solids (blocks), one per island, rotated footprints taken as their axis-aligned bound. */
export function islandSolids(): GroundPiece[] {
  return ISLANDS.map(([x, z, yaw], i) => {
    const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
    const hx = ISLAND_SOLID.halfW * c + ISLAND_SOLID.halfD * s, hz = ISLAND_SOLID.halfW * s + ISLAND_SOLID.halfD * c;
    return block(`venice.mid.${i}`, x - hx, x + hx, z - hz, z + hz, ISLAND_SOLID.top);
  });
}

/** Pure: which pieces this tier draws (the phone: the islands; desktop and high: the tents too). */
export function midgroundSet(tier: string): { islands: number; tents: number } {
  return { islands: ISLANDS.length, tents: tier === 'mobile' ? 0 : TENTS.length };
}

/** Pure: the world matrix of a prop of an island standing at (x, z, yaw). */
export function propMatrix(p: MidProp, x: number, z: number, yaw: number): Matrix {
  const dx = p.dx ?? 0, dz = p.dz ?? 0, c = Math.cos(yaw), s = Math.sin(yaw);
  const at = new Vector3(x + dx * c + dz * s, p.y ?? 0, z - dx * s + dz * c);
  return Matrix.Compose(new Vector3(p.scale, p.scale, p.scale), Quaternion.RotationAxis(Vector3.Up(), yaw + (p.yaw ?? 0)), at);
}

export interface HubMidground { done: Promise<number>; dispose(): void }

/** The Kenney kits' plant colours as the shipped Venice court set draws them (visual/VenueProps.ts KIT_PALETTE, the same values: the
 *  kit's own palette is a teal canopy and an orange trunk, the first hub pictures). */
export const KIT_COLOURS: Readonly<Record<string, string>> = Object.freeze({ leafsGreen: '#3F9A55', leafsDark: '#2F7A45', grass: '#4C9E58', woodBark: '#8B5E3C', woodBarkDark: '#6E4A30', dirt: '#8A6A4A' });
/** The Kenney kits' metals as matte dielectrics and their plants in the court set's colours (VenueProps' rule: a flat metallic colour
 *  reads as a dark gem in the image light). */
function matteKit(m: Mesh): void {
  const mat = m.material;
  if (!(mat instanceof PBRMaterial)) return;
  if (mat.unlit) mat.unlit = false;
  if (!mat.metallicTexture && (mat.metallic ?? 0) > 0.5) { mat.metallic = 0; mat.roughness = 0.9; }
  const hex = KIT_COLOURS[mat.name];
  if (hex && !mat.albedoTexture) mat.albedoColor = Color3.FromHexString(hex);
}

/** One kit model thin-instanced at `worlds`: each of its parts is one draw, parked at identity under `parent`. */
async function instanceModel(scene: Scene, parent: TransformNode, kit: string, model: string, worlds: Matrix[], made: Mesh[]): Promise<void> {
  const r = await SceneLoader.ImportMeshAsync('', kitDir(kit), `${model}.glb`, scene);   // VenueProps' one folder per kit (dunkPropsOnePath guard)
  if (scene.isDisposed) return;
  for (const src of r.meshes) {
    src.isPickable = false;
    const m = src as Mesh;
    if (!(m.getTotalVertices?.() > 0)) continue;
    matteKit(m);
    const local = Matrix.Compose(m.scaling.clone(), m.rotationQuaternion?.clone() ?? Quaternion.FromEulerVector(m.rotation), m.position.clone());
    const buf = new Float32Array(worlds.length * 16);
    worlds.forEach((w, k) => local.multiply(w).copyToArray(buf, k * 16));
    m.name = `venice_mid_${model}_${made.length}`;
    m.parent = parent; m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.rotationQuaternion = null; m.scaling.set(1, 1, 1);
    m.receiveShadows = true;
    m.thinInstanceSetBuffer('matrix', buf, 16, true);
    m.freezeWorldMatrix();
    made.push(m);
  }
  for (const n of r.meshes) if (!(n as Mesh).getTotalVertices?.() && n.getChildMeshes().length === 0) n.dispose();
}

/** The soft dark footprints under the islands: one ground quad, a radial falloff, thin-instanced (one draw), unlit, no shadow. */
function footprints(scene: Scene, parent: TransformNode, made: Mesh[]): StandardMaterial | null {
  const S = 64;   // 16 kB: the hub's texture row is close to its ceiling (docs/FEEL-PANEL.md, Venice's texture memory)
  const t = makeTexture(scene, 'venice_mid_foot_tex', S, S, (g) => {
    g.clearRect(0, 0, S, S);
    const r = g.createRadialGradient(S / 2, S / 2, S * 0.08, S / 2, S / 2, S / 2);
    r.addColorStop(0, 'rgba(0,0,0,0.5)'); r.addColorStop(0.55, 'rgba(0,0,0,0.28)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, S, S);
  });
  if (!t) return null;
  t.hasAlpha = true; t.wrapU = Texture.CLAMP_ADDRESSMODE; t.wrapV = Texture.CLAMP_ADDRESSMODE;
  const m = new StandardMaterial('venice_mid_foot_m', scene);
  m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black(); m.emissiveColor = Color3.Black();
  m.opacityTexture = t; m.disableLighting = true;
  const q = MeshBuilder.CreateGround('venice_mid_foot', { width: ISLAND_FOOT.w, height: ISLAND_FOOT.d }, scene);
  q.parent = parent; q.material = m; q.isPickable = false;
  const buf = new Float32Array(ISLANDS.length * 16);
  ISLANDS.forEach(([x, z, yaw], k) => Matrix.Compose(Vector3.One(), Quaternion.RotationAxis(Vector3.Up(), yaw), new Vector3(x, 0.012, z)).copyToArray(buf, k * 16));
  q.thinInstanceSetBuffer('matrix', buf, 16, true);
  q.freezeWorldMatrix();
  made.push(q);
  return m;
}

/**
 * Mount the hub's middle distance under `parent` (the courts view's root: at identity, disposed with it). `solids`: the hub's
 * pieces when its solids are on (the islands join them, as the palms do); null leaves the walk as it is. Null when the knob is off.
 */
export function mountHubMidground(scene: Scene, parent: TransformNode, solids: GroundPiece[] | null): HubMidground | null {
  if (feel('venue.hubMidgroundV1', HUB_MIDGROUND_V1) < 0.5) return null;
  const tier = (scene.metadata as { felTier?: string } | null)?.felTier ?? 'desktop';
  const want = midgroundSet(tier);
  if (solids) solids.push(...islandSolids());
  const made: Mesh[] = [];
  const foot = footprints(scene, parent, made);
  // one import and one draw a part per model, every copy of it (both bushes of every island) in its matrix buffer
  const byModel = new Map<string, { kit: string; model: string; worlds: Matrix[] }>();
  for (const p of ISLAND) {
    const e = byModel.get(p.model) ?? { kit: p.kit, model: p.model, worlds: [] };
    for (const [x, z, yaw] of ISLANDS.slice(0, want.islands)) e.worlds.push(propMatrix(p, x, z, yaw));
    byModel.set(p.model, e);
  }
  const jobs: Promise<void>[] = [...byModel.values()].map((e) => instanceModel(scene, parent, e.kit, e.model, e.worlds, made));
  if (want.tents) jobs.push(instanceModel(scene, parent, TENT.kit, TENT.model, TENTS.slice(0, want.tents).map(([x, z, yaw]) => propMatrix(TENT, x, z, yaw)), made));
  const done = Promise.all(jobs.map((j) => j.catch((e) => console.warn('[VENICE] mid-ground prop skipped:', (e as Error)?.message)))).then(() => {
    console.info(`[VENICE] mid-ground: ${want.islands} islands, ${want.tents} tents, ${made.length} draws`);
    return made.length;
  });
  return {
    done,
    dispose() { for (const m of made) m.dispose(); foot?.dispose(); },
  };
}

/** The hub's whole depth-pass mount (its one line in VeniceHubMode.load): the middle distance and the zone's air, each behind its own
 *  knob (venue.hubMidgroundV1, look.zoneHaze), each nothing at 0. */
export function mountHubDepth(scene: Scene, parent: TransformNode, solids: GroundPiece[] | null): { dispose(): void } {
  const mid = mountHubMidground(scene, parent, solids), air = mountZoneHaze(scene, 'venice');
  return { dispose() { mid?.dispose(); air?.dispose(); } };
}
