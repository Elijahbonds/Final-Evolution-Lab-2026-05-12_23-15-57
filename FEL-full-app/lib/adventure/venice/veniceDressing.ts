/**
 * VENICE'S BEACH AND BOARDWALK, DRESSED (lane/env-venice, 2026-12-05; art plan phase 7; knob `art.veniceProps`, group "Art · Venice";
 * 0 = nothing built).
 *
 * Measured before: past the rim the hub was bare sand — no towers, no umbrellas, no bikes, no bins: from the boat landing and from beside
 * the courts the beach read as an empty plate. This stands the beach's furniture there, made in code (no file), painted by vertex colour
 * and merged into ONE mesh with ONE material: two lifeguard towers on stilts facing the sea, rows of striped umbrellas with towels,
 * litter bins, bike racks with parked beach cruisers and two vendor carts on the east sand. Placeholders in shape and colour until the
 * art agent's kits land (docs/ART-BRIEF-VENICE.md §3 and §5), at the real sizes those briefs give.
 *
 * WHERE: every piece stands OUTSIDE the hub's walkable rectangle (hubWorld.v1Area: the rim holds the player inside it), so nothing here
 * is in a walk, on a path, at a walk-up ring or in a trigger, and nothing needs a collider. Off the jetty (z −69 ± 8), clear of the
 * swash (west of x −138 the sea runs up the sand).
 * COST: one draw (and its shadow on desktop). Desktop and TV at 1; a phone only at 2 (its row is at 66 of 66 draws: it ships at 1).
 */

import { Color3, Color4, Mesh, MeshBuilder, PBRMaterial, VertexBuffer } from '@babylonjs/core';
import type { Scene, TransformNode } from '@babylonjs/core';
import { v1Area } from './hubWorld';

export type Piece = 'tower' | 'parasol' | 'bin' | 'rack' | 'cart';
export interface Placement { piece: Piece; x: number; z: number; yaw: number; hue: number }

/** The jetty's line (coastDoor JETTY / BOAT_STOP z), kept clear. */
const JETTY_Z = -69, JETTY_CLEAR = 8;
/** West of this the swash runs up the sand (veniceSea: the waterline −150, the run-up ≤ ~6.5 m, the wet band past it). */
const DRY_FROM_X = -138;

/** Pure: a fixed pseudo-random in [0, 1) (the beach looks the same every load). */
function rnd(i: number, k: number): number { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); }

/** Pure: where everything stands. Every footprint is outside the walkable rectangle (the test holds it), off the jetty, on dry sand. */
export function dressingPlan(): Placement[] {
  const a = v1Area();
  const out: Placement[] = [];
  // two lifeguard towers on the west sand, their windows to the sea (−x)
  out.push({ piece: 'tower', x: -129, z: -100, yaw: -Math.PI / 2, hue: 0 }, { piece: 'tower', x: -129, z: -14, yaw: -Math.PI / 2, hue: 1 });
  // umbrellas in loose rows on the west sand and round the north and south ends
  let i = 0;
  for (let z = a.minZ - 52; z <= a.maxZ + 52; z += 11) {
    for (const x0 of [-122, -133]) {
      const x = x0 + (rnd(i, 1) - 0.5) * 4, zz = z + (rnd(i, 2) - 0.5) * 5;
      i++;
      if (Math.abs(zz - JETTY_Z) < JETTY_CLEAR + 2 || Math.abs(zz + 100) < 6 || Math.abs(zz + 14) < 6) continue;   // the jetty, the towers
      if (rnd(i, 3) < 0.28) continue;   // gaps: a beach is never a grid
      out.push({ piece: 'parasol', x: Math.max(x, DRY_FROM_X + 1.5), z: zz, yaw: rnd(i, 4) * Math.PI * 2, hue: Math.floor(rnd(i, 5) * 5) });
    }
  }
  // the east sand: racks of parked bikes along the boardwalk, bins, two vendor carts, a few umbrellas further out
  for (const z of [-128, -112, -30, -12]) out.push({ piece: 'rack', x: a.maxX + 5, z, yaw: 0, hue: Math.floor(Math.abs(z)) % 4 });
  for (const z of [-136, -98, -44, -4]) out.push({ piece: 'bin', x: a.maxX + 3.2, z, yaw: 0, hue: 0 });
  out.push({ piece: 'cart', x: a.maxX + 9, z: -88, yaw: -Math.PI / 2, hue: 2 }, { piece: 'cart', x: a.maxX + 9, z: -50, yaw: -Math.PI / 2, hue: 3 });
  for (let k = 0; k < 10; k++) {
    const x = a.maxX + 22 + rnd(k, 7) * 40, z = a.minZ + 6 + rnd(k, 8) * (a.maxZ - a.minZ - 12);
    out.push({ piece: 'parasol', x, z, yaw: rnd(k, 9) * Math.PI * 2, hue: Math.floor(rnd(k, 10) * 5) });
  }
  return out;
}

/** The footprint half-sizes (m) a piece takes on the ground, for the placement test. */
export const FOOT: Record<Piece, number> = { tower: 4.2, parasol: 1.3, bin: 0.35, rack: 1.7, cart: 1.4 };

const STRIPES: readonly [string, string][] = [['#E8483B', '#F7F1E3'], ['#2E86C1', '#F7F1E3'], ['#F4C542', '#2E86C1'], ['#3FB59A', '#F7F1E3'], ['#E07A9A', '#FFF3D6']];
const TOWER_WALLS = ['#86C5E6', '#F2D16B'];
const BIKES = ['#2BB3A6', '#E5533D', '#F2E2C4', '#F2B134', '#5B7DD8'];

/** Paint a mesh one colour (vertex colours, so everything merges into one draw). */
function paint(m: Mesh, hex: string): Mesh {
  const c = Color4.FromHexString(`${hex}FF`), n = m.getTotalVertices(), a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b, 1], i * 4);
  m.setVerticesData(VertexBuffer.ColorKind, a, false);
  return m;
}

/** A striped canopy: each face coloured by which of the `n` gores its centre falls in. */
function stripedCone(scene: Scene, name: string, d: number, h: number, n: number, a: string, b: string): Mesh {
  const m = MeshBuilder.CreateCylinder(name, { diameterTop: 0.06, diameterBottom: d, height: h, tessellation: n * 2, cap: Mesh.NO_CAP }, scene);
  m.convertToFlatShadedMesh();
  const pos = m.getVerticesData(VertexBuffer.PositionKind)!, col = new Float32Array((pos.length / 3) * 4);
  const ca = Color3.FromHexString(a), cb = Color3.FromHexString(b);
  for (let v = 0; v < pos.length / 3; v += 3) {
    const cx = (pos[v * 3] + pos[v * 3 + 3] + pos[v * 3 + 6]) / 3, cz = (pos[v * 3 + 2] + pos[v * 3 + 5] + pos[v * 3 + 8]) / 3;
    const g = Math.floor(((Math.atan2(cz, cx) + Math.PI) / (Math.PI * 2)) * n * 2) % 2;
    const c = g ? ca : cb;
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b, 1], (v + k) * 4);
  }
  m.setVerticesData(VertexBuffer.ColorKind, col, false);
  return m;
}

function box(scene: Scene, w: number, h: number, d: number, x: number, y: number, z: number, hex: string, rx = 0, rz = 0): Mesh {
  const m = paint(MeshBuilder.CreateBox('vd_part', { width: w, height: h, depth: d }, scene), hex);
  m.position.set(x, y, z); m.rotation.x = rx; m.rotation.z = rz;
  return m;
}
function cyl(scene: Scene, dTop: number, dBot: number, h: number, x: number, y: number, z: number, hex: string, tess = 10): Mesh {
  const m = paint(MeshBuilder.CreateCylinder('vd_part', { diameterTop: dTop, diameterBottom: dBot, height: h, tessellation: tess }, scene), hex);
  m.position.set(x, y, z);
  return m;
}

/** One piece's parts in its own frame (+Z its front, origin its footprint centre on the ground). */
function pieceParts(scene: Scene, p: Placement): Mesh[] {
  const parts: Mesh[] = [];
  if (p.piece === 'tower') {
    // a hut on stilts, a deck with a rail, a slanted roof, a ramp down the land side (−Z), a buoy on the rail, a flag
    const wall = TOWER_WALLS[p.hue % TOWER_WALLS.length];
    for (const [sx, sz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) parts.push(box(scene, 0.2, 2.2, 0.2, sx, 1.1, sz, '#D9CBB0'));
    for (const [sx, sz] of [[-1.3, 0], [1.3, 0]]) parts.push(box(scene, 0.08, 0.08, 2.6, sx, 0.9, sz, '#CDBF9F', 0.8));   // cross braces
    parts.push(box(scene, 3.7, 0.16, 3.7, 0, 2.28, 0, '#BFAF8E'));                     // the deck
    parts.push(box(scene, 2.7, 1.9, 2.5, 0, 3.31, -0.15, wall));                       // the hut
    parts.push(box(scene, 2.5, 0.62, 0.04, 0, 3.55, 1.12, '#22313F'));                 // the sea windows
    for (const sx of [-1.36, 1.36]) parts.push(box(scene, 0.04, 0.6, 1.8, sx, 3.55, 0.1, '#22313F'));
    parts.push(box(scene, 3.3, 0.14, 3.2, 0, 4.38, -0.1, '#F4F1EA', -0.1));            // the roof, sloping to the sea
    for (const sx of [-1.8, 1.8]) parts.push(box(scene, 0.06, 0.06, 3.7, sx, 3.25, 0, '#F4F1EA'));   // the rail
    parts.push(box(scene, 3.66, 0.06, 0.06, 0, 3.25, 1.8, '#F4F1EA'));
    for (const [sx, sz] of [[-1.8, 1.8], [1.8, 1.8], [-1.8, -1.8], [1.8, -1.8]]) parts.push(box(scene, 0.06, 0.95, 0.06, sx, 2.8, sz, '#F4F1EA'));
    const ramp = box(scene, 1.0, 0.1, 6.2, 0.9, 1.2, -4.75, '#BFAF8E', -0.37); parts.push(ramp);   // down to the sand, land side
    parts.push(cyl(scene, 0.42, 0.42, 0.12, 1.2, 2.95, 1.84, '#E8483B', 14));          // the rescue buoy on the rail
    parts[parts.length - 1].rotation.x = Math.PI / 2;
    parts.push(box(scene, 0.42, 0.06, 1.9, -1.2, 2.95, 1.86, '#F2C14E', 0, 0.2));      // a rescue board
    parts.push(cyl(scene, 0.05, 0.05, 2.2, -1.1, 5.4, -0.9, '#DADADA', 6));            // the flag pole
    parts.push(box(scene, 0.02, 0.45, 0.8, -1.1, 6.25, -0.5, '#E8483B'));
  } else if (p.piece === 'parasol') {
    const [a, b] = STRIPES[p.hue % STRIPES.length];
    parts.push(cyl(scene, 0.045, 0.045, 2.3, 0, 1.15, 0, '#EDEDED', 6));
    const cone = stripedCone(scene, 'vd_canopy', 2.4, 0.5, 6, a, b); cone.position.set(0, 2.18, 0); parts.push(cone);
    parts.push(box(scene, 0.95, 0.02, 1.85, 0.55, 0.012, 0.9, b === '#F7F1E3' ? a : b));   // a towel in its shade
  } else if (p.piece === 'bin') {
    parts.push(cyl(scene, 0.56, 0.5, 0.95, 0, 0.475, 0, '#2F5D50', 12));
    parts.push(cyl(scene, 0.3, 0.6, 0.12, 0, 1.0, 0, '#26453C', 12));
  } else if (p.piece === 'rack') {
    // a low steel rack and three parked cruisers, side by side along x
    parts.push(box(scene, 3.0, 0.05, 0.05, 0, 0.75, 0, '#9AA3A8'));
    for (const sx of [-1.4, 1.4]) parts.push(box(scene, 0.05, 0.75, 0.05, sx, 0.375, 0, '#9AA3A8'));
    for (let k = 0; k < 3; k++) parts.push(...bikeParts(scene, -1 + k, 0.55, BIKES[(p.hue + k) % BIKES.length]));
  } else if (p.piece === 'cart') {
    // a vendor cart: a box on two wheels, a striped canopy on four poles
    const [a, b] = STRIPES[p.hue % STRIPES.length];
    parts.push(box(scene, 2.2, 0.9, 1.1, 0, 0.75, 0, '#F4F1EA'));
    parts.push(box(scene, 2.22, 0.2, 1.12, 0, 0.98, 0, a));
    for (const sx of [-0.8, 0.8]) { const w = cyl(scene, 0.55, 0.55, 0.08, sx, 0.3, 0.6, '#2A2A2A', 14); w.rotation.x = Math.PI / 2; parts.push(w); }
    for (const [sx, sz] of [[-1.05, -0.5], [1.05, -0.5], [-1.05, 0.5], [1.05, 0.5]]) parts.push(box(scene, 0.04, 1.3, 0.04, sx, 1.85, sz, '#DADADA'));
    for (let k = 0; k < 6; k++) parts.push(box(scene, 0.4, 0.05, 1.4, -1.0 + k * 0.4, 2.52, 0, k % 2 ? a : b));
  }
  return parts;
}

/** A parked beach cruiser at local x `x`, its wheels along z, leaning a touch on its stand. */
function bikeParts(scene: Scene, x: number, z: number, frame: string): Mesh[] {
  const parts: Mesh[] = [];
  for (const wz of [-0.5, 0.5]) {
    const w = paint(MeshBuilder.CreateTorus('vd_wheel', { diameter: 0.66, thickness: 0.05, tessellation: 14 }, scene), '#23262B');
    w.position.set(x, 0.33, z + wz); w.rotation.z = Math.PI / 2; parts.push(w);
  }
  parts.push(box(scene, 0.045, 0.045, 0.86, x, 0.52, z + 0.08, frame, 0.5));
  parts.push(box(scene, 0.045, 0.045, 0.62, x, 0.78, z - 0.06, frame, 0.16));
  parts.push(box(scene, 0.045, 0.045, 0.46, x, 0.7, z - 0.32, frame, -0.22));
  parts.push(box(scene, 0.62, 0.04, 0.04, x, 1.0, z + 0.32, '#C9C9C9'));
  parts.push(box(scene, 0.14, 0.05, 0.26, x, 0.9, z - 0.44, '#3A2E28'));
  parts.push(box(scene, 0.32, 0.18, 0.24, x, 0.86, z + 0.58, '#B9A27A'));   // the front basket
  return parts;
}

export interface VeniceDressing { mesh: Mesh | null; pieces: number; setEnabled(on: boolean): void; dispose(): void }

/** Build the beach's furniture as one mesh (and cast its shadow on desktop). */
export function mountVeniceDressing(scene: Scene, parent: TransformNode | null, opts: { shadows: boolean }): VeniceDressing {
  const plan = dressingPlan();
  const all: Mesh[] = [];
  for (const p of plan) {
    const parts = pieceParts(scene, p);
    const one = Mesh.MergeMeshes(parts, true, true);
    if (!one) continue;
    one.position.set(p.x, 0, p.z); one.rotation.y = p.yaw;
    one.bakeCurrentTransformIntoVertices();
    all.push(one);
  }
  const mesh = all.length ? Mesh.MergeMeshes(all, true, true) : null;
  const mat = new PBRMaterial('venice_art_dressing_mat', scene);
  mat.albedoColor = Color3.White(); mat.metallic = 0; mat.roughness = 0.72; mat.environmentIntensity = 0.6;
  mat.backFaceCulling = false;   // the canopies are open cones
  if (mesh) {
    mesh.name = 'venice_art_dressing'; mesh.material = mat; mesh.parent = parent; mesh.isPickable = false; mesh.receiveShadows = true;
    // (vertex colours carry every colour: MergeMeshes keeps them)
    if (opts.shadows) for (const gen of scene.getLightByName('fel_sun')?.getShadowGenerators()?.values() ?? []) (gen as { addShadowCaster?(m: Mesh): void }).addShadowCaster?.(mesh);
    mesh.freezeWorldMatrix();
  }
  return {
    mesh,
    pieces: plan.length,
    setEnabled(on) { mesh?.setEnabled(on); },
    dispose() {
      if (mesh) for (const gen of scene.getLightByName('fel_sun')?.getShadowGenerators()?.values() ?? []) (gen as { removeShadowCaster?(m: Mesh): void }).removeShadowCaster?.(mesh);
      mesh?.dispose(); mat.dispose();
    },
  };
}

/** How many of each piece a plan stands (pure). */
export function planCounts(plan: Placement[]): Record<Piece, number> {
  const c: Record<Piece, number> = { tower: 0, parasol: 0, bin: 0, rack: 0, cart: 0 };
  for (const p of plan) c[p.piece]++;
  return c;
}

// ── THE BOAT LANDING, IN WOOD (art.venicePier) ─────────────────────────────────────────────────────────────────────────────────
// The landing (coastDoorView.ts) is a placeholder: one brown slab on posts and a box boat. This draws the same landing at the same
// place and height as real carpentry — sun-bleached planks with gaps across two stringers, round pilings into the water, a rail each
// side, a lamp post at the head, and a boat with a raked bow, a cabin with windows, a mast and a flag — in ONE mesh, ONE material,
// vertex colour only (every plank its own shade of grey-brown). The old mesh is hidden while it shows: one draw for one, every tier.
// The ring, the walk-up and the boat's stop are untouched (coastDoor.ts); the jetty is beyond the rim, never walked.

/** Pure: the planks' x positions along the deck (from x0 toward x1, the sea), each `w` wide with `gap` between. */
export function plankXs(x0: number, x1: number, w = 0.2, gap = 0.025): number[] {
  const out: number[] = [], dir = Math.sign(x1 - x0) || -1;
  for (let x = x0 + (dir * w) / 2; dir < 0 ? x > x1 : x < x1; x += dir * (w + gap)) out.push(x);
  return out;
}

export interface VenicePier { mesh: Mesh; setEnabled(on: boolean): void; dispose(): void }

export function mountVenicePier(scene: Scene, parent: TransformNode | null, J: { x0: number; x1: number; halfW: number; y: number }, z: number): VenicePier {
  const parts: Mesh[] = [];
  const shade = (i: number, base: [number, number, number]): string => {
    const k = 0.86 + rnd(i, 21) * 0.24;
    const h = (v: number) => Math.round(Math.min(255, v * k)).toString(16).padStart(2, '0');
    return `#${h(base[0])}${h(base[1])}${h(base[2])}`;
  };
  const top = J.y + 0.08;   // the old deck's top (a 0.16 slab centred on J.y)
  plankXs(J.x0, J.x1).forEach((x, i) => parts.push(box(scene, 0.2, 0.06, J.halfW * 2, x, top - 0.03, z, shade(i, [176, 160, 136]))));
  const len = Math.abs(J.x0 - J.x1), cx = (J.x0 + J.x1) / 2;
  for (const dz of [-J.halfW + 0.35, J.halfW - 0.35]) parts.push(box(scene, len, 0.22, 0.16, cx, top - 0.17, z + dz, '#6E5A44'));
  // pilings: round, pairs every 4 m, down into the water
  let k = 0;
  for (let x = J.x0 - 2; x > J.x1 - 0.5; x -= 4) for (const dz of [-J.halfW - 0.05, J.halfW + 0.05]) {
    const p = cyl(scene, 0.3, 0.34, 2.6, x, top - 1.3, z + dz, shade(k++, [120, 104, 86]), 10); parts.push(p);
  }
  // the rail each side: posts every 2 m, a top rail and a mid rail
  for (const dz of [-J.halfW + 0.06, J.halfW - 0.06]) {
    for (let x = J.x0 - 1; x > J.x1; x -= 2) parts.push(box(scene, 0.09, 1.05, 0.09, x, top + 0.52, z + dz, '#8B755C'));
    parts.push(box(scene, len - 1, 0.07, 0.11, cx - 0.5, top + 1.05, z + dz, '#A08A6E'));
    parts.push(box(scene, len - 1, 0.05, 0.06, cx - 0.5, top + 0.55, z + dz, '#8B755C'));
  }
  // a lamp post at the head (where the placeholder's post stood), its lantern warm
  const lx = J.x0 + 0.4, lz = z - J.halfW - 0.4;
  parts.push(cyl(scene, 0.12, 0.16, 3.4, lx, 1.7, lz, '#2E3436', 10));
  parts.push(box(scene, 0.42, 0.5, 0.42, lx, 3.6, lz, '#FFD58A'));
  parts.push(box(scene, 0.52, 0.08, 0.52, lx, 3.9, lz, '#2E3436'));
  // the boat, moored beside the end, bow to the sea (−x): a hull with a raked bow, a gunwale stripe, a cabin with windows, a mast
  const bx = J.x1 - 2, bz = z + J.halfW + 2.2;
  parts.push(box(scene, 7.2, 1.1, 3.0, bx + 0.9, 0.12, bz, '#F2F0EA'));
  const bow = box(scene, 2.6, 1.1, 2.12, bx - 3.5, 0.12, bz, '#F2F0EA'); bow.rotation.y = Math.PI / 4; bow.scaling.x = 0.7; parts.push(bow);
  parts.push(box(scene, 7.25, 0.2, 3.06, bx + 0.9, 0.52, bz, '#1F6FB2'));
  parts.push(box(scene, 7.3, 0.12, 3.1, bx + 0.9, -0.38, bz, '#8E2B2B'));   // the antifouling at the waterline
  parts.push(box(scene, 3.0, 1.4, 2.3, bx + 1.6, 1.36, bz, '#E8E3D6'));
  for (const dz of [-1.16, 1.16]) parts.push(box(scene, 2.3, 0.42, 0.03, bx + 1.6, 1.56, bz + dz, '#22313F'));
  parts.push(box(scene, 0.03, 0.42, 1.8, bx + 0.09, 1.56, bz, '#22313F'));
  parts.push(box(scene, 3.4, 0.12, 2.7, bx + 1.6, 2.12, bz, '#1F6FB2'));
  parts.push(cyl(scene, 0.1, 0.12, 4.6, bx - 1.0, 2.9, bz, '#DADADA', 8));
  parts.push(box(scene, 0.03, 0.7, 1.1, bx - 1.0, 4.85, bz + 0.6, '#FFD166'));
  const mesh = Mesh.MergeMeshes(parts, true, true)!;
  mesh.name = 'venice_art_pier';
  const mat = new PBRMaterial('venice_art_pier_mat', scene);
  mat.albedoColor = Color3.White(); mat.metallic = 0; mat.roughness = 0.78; mat.environmentIntensity = 0.6;
  mesh.material = mat; mesh.parent = parent; mesh.isPickable = false; mesh.receiveShadows = true; mesh.freezeWorldMatrix();
  return { mesh, setEnabled(on) { mesh.setEnabled(on); }, dispose() { mesh.dispose(); mat.dispose(); } };
}
