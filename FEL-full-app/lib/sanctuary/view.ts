/**
 * THE SANCTUARY, DRAWN, slice 1 (lane/sanctuary; docs/SANCTUARY-PLAN.md §3.1): the garden's ground and set pieces from code and the
 * shipped kits only — the grass, sand and concrete ground textures (visual/groundTextures), the Kenney nature kit (CC0,
 * public/models/props/nature, loaded through the Coast's own loader, thin-instanced), and primitives for the rest (the plaza, the
 * pond, the half court and its rim, the climb wall's ledges, the rest shelter, the fence, crystals, flowers, the fruit). Nothing new
 * is downloaded or added to the repo.
 *
 * The fruit on each tree is drawn here (`setFruit`): the mode says how many are ripe.
 *
 * Budget (the Adventure's phone budget: ≤ 450 draws, ≤ 300 active meshes): the static garden is ~40 meshes, the kit's trees and
 * bushes a handful of thin-instanced masters.
 */

import { throughSteps } from '@/lib/adventure/coast/steps';
import { Color3, Matrix, Mesh, MeshBuilder, Quaternion, StandardMaterial, Vector3, type Scene } from '@babylonjs/core';
import { groundTextureFor, TILE_M } from '@/lib/babylon/visual/groundTextures';
import { RIM_HEIGHT_M, RIM_RADIUS } from '@/lib/babylon/core/courtDims';
import { loadMasters } from '@/lib/adventure/coast/zoneView';
import {
  CLIMB, COURT, CRYSTALS, FRUIT_COLOR, FRUIT_TREES, GARDEN_HALF, PLAZA, PLAZA_Y, POND, RIM_AT, SAND, SHELTER, SLEEP_SPOTS, SOLIDS, hash01, type FruitKind,
} from './layout';

/** Fruit a tree holds when ripe. */
export const FRUIT_PER_TREE = 3;

export interface GardenView {
  /** Show `n` ripe fruit on tree `i`. */
  setFruit(i: number, n: number): void;
  /** The ball (play): where it is, or hidden. */
  ball(on: boolean, x: number, y: number, z: number): void;
  /** Resolves when the kit's trees and bushes have landed (the garden is usable before). */
  readonly ready: Promise<void>;
  stats(): { meshes: number; kitMasters: number; kitInstances: number };
  dispose(): void;
}

function sm(scene: Scene, name: string, hex: string, o: { emissive?: number; spec?: number; alpha?: number } = {}): StandardMaterial {
  const m = new StandardMaterial(`sanct_${name}`, scene);
  m.diffuseColor = Color3.FromHexString(hex);
  m.specularColor = new Color3(o.spec ?? 0.05, o.spec ?? 0.05, o.spec ?? 0.05);
  if (o.emissive) m.emissiveColor = Color3.FromHexString(hex).scale(o.emissive);
  if (o.alpha !== undefined) m.alpha = o.alpha;
  return m;
}

const KIT_TREE: Readonly<Record<string, string>> = { oak: 'tree_oak.glb', default: 'tree_default.glb', detailed: 'tree_detailed.glb' };

/** Edge dressing: bushes along the fence, a few pines and rocks in the corners. Fixed positions (hash01), never random. */
function edgeDressing(): { model: string; x: number; z: number; yaw: number; scale: number }[] {
  const out: { model: string; x: number; z: number; yaw: number; scale: number }[] = [];
  const edge = GARDEN_HALF - 2.2;
  for (let k = 0; k < 28; k++) {
    const side = k % 4, u = -edge + ((Math.floor(k / 4) + 0.5) / 7) * edge * 2 + (hash01(k, 1, 7) - 0.5) * 2;
    const [x, z] = side === 0 ? [u, edge] : side === 1 ? [edge, u] : side === 2 ? [u, -edge] : [-edge, u];
    if (side === 2 && Math.abs(x) < 4) continue;   // the gate
    if (side === 1 && z > CLIMB.minZ - 1 && z < CLIMB.maxZ + 1) continue;   // the climb wall
    out.push({ model: 'bush', x, z, yaw: hash01(k, 2, 7) * 6.28, scale: 2.6 + hash01(k, 3, 7) * 1.2 });
  }
  for (const [x, z] of [[-26, -26], [26, -26], [-26, 26], [26, 25], [-12, -27], [12, -27]] as const) out.push({ model: 'pine', x, z, yaw: x * 0.3, scale: 3.4 });
  for (const [x, z, s] of [[8, 25.5, 2.2], [24.5, 22, 2.6], [-25, 7, 2], [-9, -25.5, 1.8], [24.5, -22, 2.4]] as const) out.push({ model: 'rock', x, z, yaw: x, scale: s });
  return out;
}

export function mountGardenView(scene: Scene): GardenView { return throughSteps(gardenViewSteps(scene)); }

/** lane/travel: the same garden, able to stop between its parts; `isle`: on its island, the lawn ends at the fence and the gate is open. */
export function* gardenViewSteps(scene: Scene, isle = false): Generator<void, GardenView> {
  const meshes: Mesh[] = [];
  const mats: StandardMaterial[] = [];
  const keep = <T extends Mesh>(m: T, mat?: StandardMaterial): T => { m.isPickable = false; if (mat) m.material = mat; m.receiveShadows = true; meshes.push(m); return m; };
  const mk = (name: string, hex: string, o?: Parameters<typeof sm>[3]): StandardMaterial => { const m = sm(scene, name, hex, o); mats.push(m); return m; };

  // ── the ground ──
  const size = GARDEN_HALF * 2 + (isle ? 0.6 : 20);
  const grassTex = groundTextureFor(scene, 'grass', size / TILE_M.grass, size / TILE_M.grass);
  yield;
  const grass = mk('grass', '#ffffff'); grass.diffuseTexture = grassTex; grass.specularColor = Color3.Black();
  keep(MeshBuilder.CreateGround('sanct_ground', { width: size, height: size, subdivisions: 1 }, scene), grass);
  // the plaza: a low stone disc and a ring of paving
  yield;
  const stoneTex = groundTextureFor(scene, 'concrete', (PLAZA.r * 2) / TILE_M.concrete, (PLAZA.r * 2) / TILE_M.concrete);
  yield;
  const stone = mk('plaza', '#e7dfd2'); stone.diffuseTexture = stoneTex;
  const plaza = keep(MeshBuilder.CreateCylinder('sanct_plaza', { diameter: PLAZA.r * 2, height: PLAZA_Y * 2, tessellation: 48 }, scene), stone);
  plaza.position.set(PLAZA.x, 0, PLAZA.z);
  const rim = keep(MeshBuilder.CreateTorus('sanct_plaza_rim', { diameter: PLAZA.r * 2, thickness: 0.35, tessellation: 48 }, scene), mk('plazaRim', '#a8a29e'));
  rim.position.set(PLAZA.x, PLAZA_Y, PLAZA.z); rim.scaling.y = 0.4;
  // the basket in the middle, full of the three fruit
  const basket = keep(MeshBuilder.CreateCylinder('sanct_basket', { diameterTop: 1.4, diameterBottom: 1.0, height: 0.6, tessellation: 16 }, scene), mk('basket', '#a16207'));
  basket.position.set(0, PLAZA_Y + 0.3, 0);
  const fruitMats: Record<FruitKind, StandardMaterial> = { red: mk('fruit_red', FRUIT_COLOR.red, { emissive: 0.12, spec: 0.3 }), blue: mk('fruit_blue', FRUIT_COLOR.blue, { emissive: 0.12, spec: 0.3 }), gold: mk('fruit_gold', FRUIT_COLOR.gold, { emissive: 0.15, spec: 0.3 }) };
  (['red', 'blue', 'gold', 'red', 'gold', 'blue', 'blue'] as FruitKind[]).forEach((kind, i) => {
    const f = keep(MeshBuilder.CreateSphere(`sanct_basket_f${i}`, { diameter: 0.32, segments: 8 }, scene), fruitMats[kind]);
    const a = i * 0.9;
    f.position.set(Math.cos(a) * (i ? 0.38 : 0), PLAZA_Y + 0.66 + (i ? 0 : 0.12), Math.sin(a) * (i ? 0.38 : 0));
  });

  yield;
  // the sand pit
  yield;
  const sandTex = groundTextureFor(scene, 'sand', (SAND.r * 2) / TILE_M.sand, (SAND.r * 2) / TILE_M.sand);
  yield;
  const sandMat = mk('sand', '#ffffff'); sandMat.diffuseTexture = sandTex; sandMat.specularColor = Color3.Black();
  const sand = keep(MeshBuilder.CreateDisc('sanct_sand', { radius: SAND.r, tessellation: 40 }, scene), sandMat);
  sand.rotation.x = Math.PI / 2; sand.position.set(SAND.x, 0.02, SAND.z);
  const sandRim = keep(MeshBuilder.CreateTorus('sanct_sand_rim', { diameter: SAND.r * 2, thickness: 0.3, tessellation: 40 }, scene), mk('wood', '#8b5e3c'));
  sandRim.position.set(SAND.x, 0.06, SAND.z); sandRim.scaling.y = 0.5;

  yield;
  // the pond: a dark bed, the water, a stone rim
  const bed = keep(MeshBuilder.CreateDisc('sanct_pond_bed', { radius: POND.r, tessellation: 48 }, scene), mk('pondBed', '#1e3a5f'));
  bed.rotation.x = Math.PI / 2; bed.position.set(POND.x, 0.01, POND.z);
  const water = keep(MeshBuilder.CreateDisc('sanct_pond_water', { radius: POND.r - 0.2, tessellation: 48 }, scene), mk('water', '#38bdf8', { alpha: 0.72, spec: 0.6, emissive: 0.12 }));
  water.rotation.x = Math.PI / 2; water.position.set(POND.x, 0.04, POND.z);
  const pondRim = keep(MeshBuilder.CreateTorus('sanct_pond_rim', { diameter: POND.r * 2, thickness: 0.6, tessellation: 48 }, scene), mk('pondRim', '#9ca3af'));
  pondRim.position.set(POND.x, 0.08, POND.z); pondRim.scaling.y = 0.5;
  // lily pads
  const pad = mk('lily', '#4d7c0f');
  for (let i = 0; i < 6; i++) {
    const a = i * 1.7, r = 2 + (i % 3) * 1.4;
    const l = keep(MeshBuilder.CreateDisc(`sanct_lily${i}`, { radius: 0.45 + (i % 2) * 0.15, tessellation: 10 }, scene), pad);
    l.rotation.x = Math.PI / 2; l.position.set(POND.x + Math.cos(a) * r, 0.06, POND.z + Math.sin(a) * r);
  }

  yield;
  // the half court and its rim (10 ft)
  const cw = COURT.maxX - COURT.minX, cd = COURT.maxZ - COURT.minZ;
  yield;
  const courtTex = groundTextureFor(scene, 'concrete', cw / TILE_M.concrete, cd / TILE_M.concrete);
  yield;
  const courtMat = mk('court', '#cbd5e1'); courtMat.diffuseTexture = courtTex;
  const court = keep(MeshBuilder.CreateGround('sanct_court', { width: cw, height: cd }, scene), courtMat);
  court.position.set((COURT.minX + COURT.maxX) / 2, 0.02, (COURT.minZ + COURT.maxZ) / 2);
  const line = mk('line', '#ffffff', { emissive: 0.2 });
  const lineBox = (name: string, x: number, z: number, w: number, d: number) => { const b = keep(MeshBuilder.CreateBox(name, { width: w, height: 0.01, depth: d }, scene), line); b.position.set(x, 0.035, z); };
  lineBox('sanct_key_l', RIM_AT[0] - 2.45, RIM_AT[1] - 2.9, 0.08, 5.8); lineBox('sanct_key_r', RIM_AT[0] + 2.45, RIM_AT[1] - 2.9, 0.08, 5.8);
  lineBox('sanct_key_f', RIM_AT[0], RIM_AT[1] - 5.8, 4.9, 0.08);
  const arc = keep(MeshBuilder.CreateTorus('sanct_arc', { diameter: 13.5, thickness: 0.08, tessellation: 48 }, scene), line);
  arc.position.set(RIM_AT[0], 0.035, RIM_AT[1]); arc.scaling.y = 0.05;
  const metal = mk('pole', '#374151', { spec: 0.4 });
  const pole = keep(MeshBuilder.CreateCylinder('sanct_pole', { diameter: 0.18, height: 3.4, tessellation: 10 }, scene), metal);
  pole.position.set(RIM_AT[0], 1.7, RIM_AT[1] + 1.1);
  const board = keep(MeshBuilder.CreateBox('sanct_board', { width: 1.8, height: 1.05, depth: 0.06 }, scene), mk('board', '#f8fafc'));
  board.position.set(RIM_AT[0], 3.45, RIM_AT[1] + 0.95);
  const hoop = keep(MeshBuilder.CreateTorus('sanct_rim', { diameter: RIM_RADIUS * 2, thickness: 0.03, tessellation: 24 }, scene), mk('rim', '#ea580c', { emissive: 0.15 }));
  hoop.position.set(RIM_AT[0], RIM_HEIGHT_M, RIM_AT[1] + 0.62);

  yield;
  // the climb wall's ledges (stone)
  const ledgeMat = mk('ledge', '#b45309');
  for (const s of SOLIDS.filter((x) => x.kind === 'ledge')) {
    const b = keep(MeshBuilder.CreateBox(`sanct_${s.id}`, { width: s.maxX - s.minX, height: s.top, depth: s.maxZ - s.minZ }, scene), ledgeMat);
    b.position.set((s.minX + s.maxX) / 2, s.top / 2, (s.minZ + s.maxZ) / 2);
  }
  const holdMat = mk('hold', '#fde047', { emissive: 0.2 });
  for (let i = 0; i < 8; i++) {
    const h = keep(MeshBuilder.CreateSphere(`sanct_hold${i}`, { diameter: 0.22, segments: 6 }, scene), holdMat);
    h.position.set(CLIMB.maxX - 0.3, 3.1 + (i % 4) * 0.45, CLIMB.minZ + 2 + i * 1.3);
  }

  yield;
  // the rest shelter: four posts, a pitched roof, soft beds under it
  const wood = mk('shelterWood', '#7c4a2d');
  for (const s of SOLIDS.filter((x) => x.kind === 'post')) {
    const p = keep(MeshBuilder.CreateCylinder(`sanct_${s.id}`, { diameter: 0.3, height: 3.2, tessellation: 8 }, scene), wood);
    p.position.set((s.minX + s.maxX) / 2, 1.6, (s.minZ + s.maxZ) / 2);
  }
  const roofMat = mk('roof', '#9f1239');
  for (const sx of [-1, 1]) {
    const r = keep(MeshBuilder.CreateBox(`sanct_roof${sx}`, { width: 7.2, height: 0.16, depth: SHELTER.maxZ - SHELTER.minZ + 1.2 }, scene), roofMat);
    r.position.set(sx * 3.1, 3.75, (SHELTER.minZ + SHELTER.maxZ) / 2); r.rotation.z = -sx * 0.32;
  }
  const bedMat = mk('bed', '#fcd34d');
  SLEEP_SPOTS.forEach(([x, z], i) => {
    const b = keep(MeshBuilder.CreateCylinder(`sanct_bed${i}`, { diameter: 1.1, height: 0.1, tessellation: 16 }, scene), bedMat);
    b.position.set(x, 0.05, z);
  });

  yield;
  // the fence: posts and two rails, with the gate's arch
  const fenceMat = mk('fence', '#a47148');
  const e = GARDEN_HALF - 0.5;
  for (const [x, z, w, d] of [[0, e, e * 2, 0.12], [0, -e, e * 2, 0.12], [e, 0, 0.12, e * 2], [-e, 0, 0.12, e * 2]] as const) {
    for (const y of [0.55, 1.05]) {
      if (isle && z === -e) {   // the way in: the rail in two, the gate between
        for (const side of [-1, 1]) { const q = keep(MeshBuilder.CreateBox(`sanct_rail_gate_${side}_${y}`, { width: e - 2, height: 0.1, depth: d }, scene), fenceMat); q.position.set(side * (e + 2) / 2, y, z); }
        continue;
      }
      const r = keep(MeshBuilder.CreateBox(`sanct_rail_${x}_${z}_${y}`, { width: w, height: 0.1, depth: d }, scene), fenceMat);
      r.position.set(x, y, z);
    }
  }
  const post = keep(MeshBuilder.CreateBox('sanct_fencepost', { width: 0.18, height: 1.3, depth: 0.18 }, scene), fenceMat);
  const postAt: number[] = [];
  for (let u = -e; u <= e + 0.01; u += 3) postAt.push(u);
  const posts: Matrix[] = [];
  for (const u of postAt) for (const [x, z] of [[u, e], [u, -e], [e, u], [-e, u]] as const) if (!(isle && z === -e && Math.abs(x) < 2)) posts.push(Matrix.Translation(x, 0.65, z));
  const pbuf = new Float32Array(posts.length * 16);
  posts.forEach((m, i) => m.copyToArray(pbuf, i * 16));
  post.thinInstanceSetBuffer('matrix', pbuf, 16, true);
  const arch = keep(MeshBuilder.CreateTorus('sanct_gate_arch', { diameter: 4.4, thickness: 0.22, tessellation: 24, arc: 0.5 } as Parameters<typeof MeshBuilder.CreateTorus>[1], scene), fenceMat);
  arch.position.set(0, 1.2, -e); arch.rotation.x = Math.PI / 2;

  yield;
  // crystals (the concept's purple shapes): a few glowing points per cluster
  const crystal = mk('crystal', '#a78bfa', { emissive: 0.55, spec: 0.8 });
  CRYSTALS.forEach((c, i) => {
    for (let j = 0; j < 3; j++) {
      const h = c.h * (1 - j * 0.28);
      const m = keep(MeshBuilder.CreateCylinder(`sanct_${c.id}_${j}`, { diameterTop: 0, diameterBottom: 0.45 - j * 0.08, height: h, tessellation: 6 }, scene), crystal);
      const a = i + j * 2.1;
      m.position.set(c.x + (j ? Math.cos(a) * 0.35 : 0), h / 2, c.z + (j ? Math.sin(a) * 0.35 : 0));
      m.rotation.z = j ? Math.cos(a) * 0.3 : 0; m.rotation.x = j ? Math.sin(a) * 0.3 : 0;
    }
  });

  yield;
  // flowers: little coloured heads in the grass, thin-instanced
  const flowerMats = ['#f472b6', '#facc15', '#ffffff', '#c084fc'].map((h, i) => mk(`flower${i}`, h, { emissive: 0.18 }));
  flowerMats.forEach((fm, n) => {
    // a blossom, not a marble: a flattened head on the grass
    const f = keep(MeshBuilder.CreateSphere(`sanct_flowers${n}`, { diameterX: 0.2, diameterY: 0.07, diameterZ: 0.2, segments: 4 }, scene), fm);
    const at: [number, number][] = [];
    for (let k = 0; k < 90 && at.length < 40; k++) {
      const x = (hash01(k, n, 11) - 0.5) * 52, z = (hash01(k, n, 12) - 0.5) * 52;
      const busy = Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.r + 1 || Math.hypot(x - POND.x, z - POND.z) < POND.r + 0.8 || Math.hypot(x - SAND.x, z - SAND.z) < SAND.r + 0.5
        || (x > COURT.minX - 0.5 && x < COURT.maxX + 0.5 && z > COURT.minZ - 0.5 && z < COURT.maxZ + 0.5) || (x > CLIMB.minX - 1 && z > CLIMB.minZ - 1 && z < CLIMB.maxZ + 1) || (Math.abs(x) < 7 && z < -19);
      if (!busy) at.push([x, z]);
    }
    const buf = new Float32Array(at.length * 16);
    at.forEach(([x, z], i) => Matrix.Translation(x, 0.06, z).copyToArray(buf, i * 16));
    if (at.length) f.thinInstanceSetBuffer('matrix', buf, 16, true); else f.setEnabled(false);
  });

  yield;
  // the fruit on the trees (placed when the trees land: they hang in each crown)
  const fruit: Mesh[][] = FRUIT_TREES.map((t, i) => Array.from({ length: FRUIT_PER_TREE }, (_, j) => {
    const f = keep(MeshBuilder.CreateSphere(`sanct_fruit${i}_${j}`, { diameter: 0.34, segments: 8 }, scene), fruitMats[t.fruit]);
    const a = j * 2.1 + i;
    f.position.set(t.x + Math.cos(a) * 1.1, 2.6 + (j % 2) * 0.5, t.z + Math.sin(a) * 1.1);
    return f;
  }));

  yield;
  // the ball
  const ballMesh = keep(MeshBuilder.CreateSphere('sanct_ball', { diameter: 0.3, segments: 12 }, scene), mk('ball', '#fb923c', { emissive: 0.15, spec: 0.4 }));
  ballMesh.setEnabled(false);

  // on its island the whole garden is seen from the air at once: what never moves is one mesh a material (the same triangles, a draw each)
  if (isle) {
    const moves = new Set<Mesh>([ballMesh, ...fruit.flat()]), by = new Map<StandardMaterial, Mesh[]>();
    for (const m of meshes) if (!moves.has(m) && !m.hasThinInstances && m.material) by.set(m.material as StandardMaterial, [...(by.get(m.material as StandardMaterial) ?? []), m]);
    for (const [mat, list] of by) {
      if (list.length < 2) continue;
      yield;
      const one = Mesh.MergeMeshes(list, true, true); if (!one) continue;
      one.name = `sanct_all_${mat.name}`; one.material = mat; one.isPickable = false; one.receiveShadows = true; one.freezeWorldMatrix();
      for (const m of list) meshes.splice(meshes.indexOf(m), 1);
      meshes.push(one);
    }
  }

  // ── the kit: fruit trees, bushes, pines, rocks (thin instances of the Coast loader's masters) ──
  const kitMasters: Mesh[] = [];
  let kitInstances = 0;
  const place = (masters: Mesh[], at: { x: number; z: number; yaw: number; scale: number }[]) => {
    if (!masters.length || !at.length) return;
    const buf = new Float32Array(at.length * 16);
    const q = new Quaternion(), s = new Vector3(), t = new Vector3(), m = new Matrix();
    at.forEach((p, i) => { Quaternion.RotationYawPitchRollToRef(p.yaw, 0, 0, q); s.setAll(p.scale); t.set(p.x, 0, p.z); Matrix.ComposeToRef(s, q, t, m); m.copyToArray(buf, i * 16); });
    for (const one of masters) {
      one.thinInstanceSetBuffer('matrix', buf, 16, true);
      one.thinInstanceRefreshBoundingInfo(false);
      one.setEnabled(true);
      kitMasters.push(one);
    }
    kitInstances += at.length;
  };
  const crownY = (masters: Mesh[], scale: number): number => {
    let top = 0;
    for (const m of masters) { m.refreshBoundingInfo(); top = Math.max(top, m.getBoundingInfo().boundingBox.maximum.y); }
    return top * scale;
  };
  let disposed = false;
  const ready = (async () => {
    const dress = edgeDressing();
    const files: Record<string, string> = { ...KIT_TREE, bush: 'plant_bushLarge.glb', pine: 'tree_pineRoundA.glb', rock: 'rock_largeA.glb' };
    for (const [id, file] of Object.entries(files)) {
      if (disposed || scene.isDisposed) return;
      const masters = await loadMasters(scene, { id: `sanct_${id}`, kit: 'nature', file, tall: true });
      if (disposed || scene.isDisposed) { for (const m of masters) m.dispose(); return; }
      if (KIT_TREE[id]) {
        const trees = FRUIT_TREES.filter((t) => t.model === id);
        place(masters, trees.map((t) => ({ x: t.x, z: t.z, yaw: t.yaw, scale: t.scale })));
        // hang the fruit in the crown: two thirds of the way up, out toward the crown's edge
        for (const t of trees) {
          const i = FRUIT_TREES.indexOf(t), top = crownY(masters, t.scale);
          fruit[i].forEach((f, j) => { const a = j * 2.1 + i; f.position.set(t.x + Math.cos(a) * 1.0, top * 0.55 + (j % 2) * 0.35, t.z + Math.sin(a) * 1.0); });
        }
      } else {
        place(masters, dress.filter((d) => d.model === id));
      }
    }
  })().catch(() => { /* the garden works without its kit */ });

  return {
    ready,
    setFruit(i, n) { const row = fruit[i]; if (!row) return; row.forEach((f, j) => { const on = j < n; if (f.isEnabled() !== on) f.setEnabled(on); }); },
    ball(on, x, y, z) { if (ballMesh.isEnabled() !== on) ballMesh.setEnabled(on); if (on) ballMesh.position.set(x, y, z); },
    stats: () => ({ meshes: meshes.length, kitMasters: kitMasters.length, kitInstances }),
    dispose() {
      disposed = true;
      for (const m of [...meshes, ...kitMasters]) m.dispose();
      for (const m of mats) { m.diffuseTexture?.dispose(); m.dispose(); }
    },
  };
}
