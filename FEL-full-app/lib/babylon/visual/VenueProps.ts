// VenueProps — ship pass 4, phase 2: the CC0 prop dressing for every venue.
//
// One loader, one placement table per venue key (venuePropSets.ts). Spec venues
// call it from NexusVenue.mountVenue after the spec is built; the procedural
// modes (skate, snowboard, surf, gymnastics, mixed combat) call it directly.
// Each unique model loads once per scene and repeats as instances; props are
// scenery only — not pickable, no collisions, outside every playing area.
// Assets: public/models/props/<kit>/<model>.glb (Kenney, CC0; see manifest.json).
import { VQ } from '../scene/venueQualityV1';
import { Color3, Matrix, Mesh as BjsMesh, PBRMaterial, Quaternion, Ray, SceneLoader, TransformNode, Vector3 } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';   // hoops-p08: perf.propMergeOn
import type { AbstractMesh, ISceneLoaderAsyncResult, Mesh, Scene } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { VENUE_PROP_SETS, type PropPlacement } from './venuePropSets';
import { MESHY_DIR } from './meshyProps';
import { isPlant, kitSurfaceOn, shareSurface, surfaceKitMesh, varyPlant } from './kitSurfaces';
import { mountStructures } from './venueStructureBuild';
import { structureKeys } from './venueStructures';

export interface VenuePropsHandle { root: TransformNode; count: number; dispose(): void }

const modelCache = new WeakMap<Scene, Map<string, Promise<Mesh[]>>>();

// Pass 7 phase 7 (materials): the Kenney kits export every material with metallicFactor 1 and roughness 1 and NO metallic
// texture (measured 2026-09-06, _mat-diag: leafsGreen / woodBark / grass / dirt all met=1) — under image lighting a fully
// metallic flat colour reads as a dark gem. Untextured metals become matte dielectrics; the kit's teal greens and orange
// bark take real plant colours (a placement `tint` still multiplies on top).
// ARENA-10PHASE P8: the round pines (tree_pineRoundA/B — the dojo set's) carry `leafsDark` / `woodBarkDark`, which the
// palette missed, so they kept the kit's TEAL (0.17/0.65/0.67) and read as "floating blue geo" over the shrine wall.
const KIT_PALETTE: Record<string, string> = { leafsGreen: '#3F9A55', leafsDark: '#2F7A45', grass: '#4C9E58', woodBark: '#8B5E3C', woodBarkDark: '#6E4A30', dirt: '#8A6A4A' };
const kitFixed = new WeakSet<PBRMaterial>();
function normaliseKitMaterial(mat: PBRMaterial): void {
  if (kitFixed.has(mat)) return; kitFixed.add(mat);
  if (mat.unlit) mat.unlit = false;
  if (!mat.metallicTexture && (mat.metallic ?? 0) > 0.5) { mat.metallic = 0; mat.roughness = 0.9; }
  const hex = KIT_PALETTE[mat.name]; if (hex && !mat.albedoTexture) mat.albedoColor = Color3.FromHexString(hex);
}

/** The folder a kit's files are served from. The owner's Meshy props have ONE, meshyProps' /models/meshy/ (FIRST-DUNK-BUDGET,
 *  2026-10-17: this read them again as /models/props/meshy/, a symlink to the same files, so the dunk downloaded its parked bus
 *  and its corner bus — one 4.7 MB file — twice). Every kit loader asks this one (dunkObstacleProps too: 2026-10-20). */
export const kitDir = (kit: string): string => (kit === 'meshy' ? MESHY_DIR : `/models/props/${kit}/`);

/**
 * One import of a kit file per scene. `owner` is who has the imported meshes themselves: the venue's set (they become its hidden
 * thin-instance masters) or one mode copy (parented under its root, as the dunk's corner tent always was). Everyone else asking
 * while it is in flight gets a clone made the moment it lands, before the venue hides and re-parks its masters.
 */
interface KitImport {
  result: Promise<ISceneLoaderAsyncResult>;
  copies: Array<(r: ISceneLoaderAsyncResult, adopt: boolean) => void> | null;   // null once landed
  owner: 'venue' | 'copy' | null;
}
const imports = new WeakMap<Scene, Map<string, KitImport>>();
function importOf(scene: Scene, kit: string, model: string): KitImport {
  let map = imports.get(scene);
  if (!map) { map = new Map(); imports.set(scene, map); const m = map; scene.onDisposeObservable.addOnce(() => { m.clear(); imports.delete(scene); }); }   // OOM-HYGIENE
  const key = `${kit}/${model}`;
  let e = map.get(key);
  if (!e) {
    const entry: KitImport = {
      copies: [],
      owner: null,
      result: SceneLoader.ImportMeshAsync('', kitDir(kit), `${model}.glb`, scene).then((r) => {
        const waiting = entry.copies ?? [];
        entry.copies = null;
        waiting.forEach((serve, i) => serve(r, i === 0 && entry.owner === null));
        return r;
      }),
    };
    entry.result.catch(() => { /* each asker handles the failure */ });
    map.set(key, entry);
    e = entry;
  }
  return e;
}

/** A mode's copy under a fresh root: the import's own root nodes when `adopt` (nobody else has them), else clones of them
 *  (their children with them; geometry and materials shared). */
function copyUnder(scene: Scene, r: ISceneLoaderAsyncResult, name: string, adopt: boolean): TransformNode {
  const root = new TransformNode(name, scene);
  for (const m of r.meshes) if (!m.parent) { if (adopt) m.parent = root; else m.clone(`${name}_${m.name}`, root); }
  for (const m of root.getChildMeshes()) { m.isPickable = false; m.receiveShadows = true; }
  return root;
}

/**
 * FIRST-DUNK-BUDGET (2026-10-17): a kit model of a mode's own (the dunk's corner tent and corner bus) from the SAME import the venue's
 * set uses, so the file comes down once. It was a second ImportMeshAsync of /models/props/racing/tent.glb beside the venue's tents.
 * Ask in the same breath as the venue's set mounts and the copy is cloned as the import lands; with no venue set wanting the file,
 * the copy takes the import itself. Asked after the venue's import landed (those meshes are its masters now), it imports its own.
 */
export function copyKitModel(scene: Scene, kit: string, model: string, name: string): Promise<TransformNode> {
  const e = importOf(scene, kit, model);
  const copies = e.copies;
  if (!copies) {
    console.info(`[FEL-PROPS] ${kit}/${model}: asked after the shared import landed — an import of its own`);
    return SceneLoader.ImportMeshAsync('', kitDir(kit), `${model}.glb`, scene).then((r) => copyUnder(scene, r, name, true));
  }
  return new Promise<TransformNode>((resolve, reject) => {
    copies.push((r, adopt) => { if (adopt) e.owner = 'copy'; resolve(copyUnder(scene, r, name, adopt)); });
    e.result.catch(reject);
  });
}

/** The venue set's import of a model: the shared one, unless a mode's copy already took its meshes (then one of its own). */
function venueImport(scene: Scene, kit: string, model: string): Promise<ISceneLoaderAsyncResult> {
  const e = importOf(scene, kit, model);
  if (e.owner === 'copy') return SceneLoader.ImportMeshAsync('', kitDir(kit), `${model}.glb`, scene);
  e.owner = 'venue';
  return e.result;
}

async function loadModel(scene: Scene, kit: string, model: string): Promise<Mesh[]> {
  let cache = modelCache.get(scene);
  if (!cache) { cache = new Map(); modelCache.set(scene, cache); const c = cache; scene.onDisposeObservable.addOnce(() => { c.clear(); modelCache.delete(scene); }); }   // OOM-HYGIENE: nothing outlives the scene
  const key = `${kit}/${model}`;
  let p = cache.get(key);
  if (!p) {
    p = venueImport(scene, kit, model).then((r) => {
      const meshes = r.meshes.filter((m): m is Mesh => (m as Mesh).getTotalVertices?.() > 0) as Mesh[];
      for (const m of r.meshes) {
        m.isPickable = false; m.setEnabled(false);   // the source stays hidden; instances show
        // Kenney's nature/racing kits export KHR_materials_unlit; lit PBR keeps them in the IBL like everything else.
        const mat = m.material; if (mat instanceof PBRMaterial) normaliseKitMaterial(mat);
      }
      for (const m of meshes) surfaceKitMesh(scene, m, kit, model);   // 2026-12-17: the flat kit colours carry a grain
      return meshes;
    });
    cache.set(key, p);
  }
  return p;
}

export interface MountPropsOptions {
  /** ARENA-10PHASE P9 (2026-09-07): drop every placement onto the ground UNDER it. Placement tables are authored at y = 0,
   *  which is the surface only on a flat venue — the snow piste is pitched 0.22 rad and drops 56 m over the run, so the
   *  'slope' set's pines stood at y 0 while the snow fell away beneath them (playtest d3d4a93: "floating low-poly pine",
   *  worse the further down the run). A ray from 400 m up finds the pickable ground at (x, z); no hit = the authored y. */
  snapToGround?: boolean;
  /**
   * BOARD VENUES (2026-09-12): push every placement OUTWARD along x by this many metres, keeping its sign.
   *
   * Placement tables are authored against one world's width. The slope set's pines stand at x ±19…±24 because
   * the piste was 17 m half-wide; now that each snow venue brings its own corridor the glacier's groom is 34 m
   * half-wide, and those same pines would stand in the middle of the run — trees you ride through. Shifting the
   * set out by (venue bound − the width it was authored for) keeps a hand-composed treeline composed instead of
   * re-authoring three sets, and a placement ON the centre line (x 0: the start flag) stays there.
   */
  lateralShift?: number;
  /**
   * SHARED-PLACE-FLOOR (2026-09-14): scale every placement's x AND z by this factor (model scale untouched).
   *
   * The 'skatepark' set was composed around the old fixed 33 m park. Board venues made the park 48–62 m, and the set
   * never moved: its fence lines and barrier run stood 20 m INSIDE Venice's fence, across the riding area, and its
   * tents sat on the slab. A park that grew keeps its composition when the dressing grows with it.
   */
  spread?: number;
}

/** Mount the prop set for `venueKey` under a fresh root. Resolves after every model loaded (failures skip the prop). */
export async function mountVenueProps(scene: Scene, venueKey: string, parent?: TransformNode, opts: MountPropsOptions = {}): Promise<VenuePropsHandle | null> {
  const set = VENUE_PROP_SETS[venueKey];
  if (!set || !set.length) return null;
  const root = new TransformNode(`venue_props_${venueKey}`, scene);
  if (parent) root.parent = parent;
  const built = mountStructures(scene, structureKeys({ propSet: venueKey }), { ...opts, parent: root });   // 2026-12-17: what is built round this venue
  let count = 0;
  const instances: AbstractMesh[] = [];
  /** Collected per master, then uploaded once as a thin-instance matrix buffer. */
  const thin: Array<{ master: Mesh; matrix: Matrix; local: Matrix; world: Matrix; model: string; light: number }> = [];
  const down = new Vector3(0, -1, 0);
  let snapped = 0, missed = 0;
  // the ground was built THIS frame and has not rendered yet: its world matrix is still identity, so a ray would hit a
  // flat, unrotated, origin-centred copy of it at y 0 (measured 2026-09-08: 62 of 71 slope props "snapped" to y 0 over
  // snow at −9…−54). Bring every pickable mesh's world matrix up to date before the first ray.
  if (opts.snapToGround) for (const m of scene.meshes) if (m.isPickable && m.isEnabled() && m.isVisible) m.computeWorldMatrix(true);
  const groundYAt = (x: number, z: number): number | null => {
    const hit = scene.pickWithRay(new Ray(new Vector3(x, 400, z), down, 800), (m) => m.isPickable && m.isEnabled() && m.isVisible && !instances.includes(m));
    return hit?.hit && hit.pickedPoint ? hit.pickedPoint.y : null;
  };
  await Promise.all(set.map(async (p: PropPlacement, i: number) => {
    let meshes: Mesh[];
    try { meshes = await loadModel(scene, p.kit, p.model); } catch { return; }
    const holder = new TransformNode(`prop_${p.model}_${i}`, scene);
    holder.parent = root;
    const shift = opts.lateralShift ?? 0;
    const k = opts.spread ?? 1;
    const px = (p.at[0] === 0 ? 0 : p.at[0] + Math.sign(p.at[0]) * shift) * k;
    const pz = p.at[2] * k;
    holder.position.set(px, p.at[1], pz);
    if (opts.snapToGround) { const gy = groundYAt(px, pz); if (gy !== null) { holder.position.y = gy + p.at[1]; snapped++; } else missed++; }
    // 2026-12-17: a row of one model was one stamp; a plant's copies differ in size, turn and light
    const vary = kitSurfaceOn() && isPlant(p.kit, p.model) ? varyPlant(p.at[0], p.at[2], i) : null;
    holder.rotation.y = (p.yaw ?? 0) + (vary?.yaw ?? 0);
    const s = (p.scale ?? 1) * (vary?.scale ?? 1), [sx, sy, sz] = p.stretch ?? [1, 1, 1]; holder.scaling.set(s * sx, s * sy, s * sz);
    for (const src of meshes) {
      // a tinted placement instances a TINTED MASTER (one hidden clone per source × tint, shared by every placement with that
      // tint — the slope's 60 green pines were 60 clones = 60 draws, measured 2026-09-06); untinted ones instance the source.
      // A per-material tint ({ woodBark: …, leafsGreen: … }) tints each part by its own material and leaves the rest alone.
      const hex = tintFor(p.tint, src.material?.name);
      const master = hex ? tintedMaster(scene, src, hex) : src;
      // receiveShadows lives on the SOURCE — an InstancedMesh only reads its source's flag, and setting it on the instance
      // is a no-op that logs a BJS warning per instance (217 per /try boot, measured 2026-09-07)
      master.receiveShadows = true;
      // THIN INSTANCES (2026-09-12). createInstance produced one node — and, measured, one shadow-map
      // draw per cascade — for every copy: 321 casters generating ~1017 draws on 1v1, which is the
      // whole draw budget. A thin instance is a matrix in a buffer on the master, so every copy of a
      // palm is ONE draw in the main pass and one per cascade, shadows included. The master must be
      // enabled for that (it is the mesh being drawn), which is also why registering disabled masters
      // as shadow casters silently deleted 187 scenery shadows earlier today.
      // The matrix is the placement's world transform composed with the part's own transform inside
      // the kit file, expressed relative to the master — which is parented to nothing and left at
      // identity below, so "relative to the master" is world space.
      holder.computeWorldMatrix(true);
      const local = Matrix.Compose(
        src.scaling.clone(),
        src.rotationQuaternion?.clone() ?? Quaternion.FromEulerVector(src.rotation),
        src.position.clone(),
      );
      thin.push({ master, matrix: local.multiply(holder.getWorldMatrix()), local, world: holder.getWorldMatrix().clone(), model: `${p.kit}/${p.model}`, light: vary?.light ?? 1 });
    }
    count++;
  }));
  if (opts.snapToGround) console.info(`[FEL-PROPS] ${venueKey}: ${snapped} placements dropped onto the ground, ${missed} kept their authored height`);

  // hoops-p08 (2026-11-12): ONE MASTER PER MATERIAL PER MODEL. A model's parts that share a material (the far pier: a deck, two
  // rails and twelve posts in two materials — fifteen draws for two looks; 35 masters became 22 on the Venice dunk set) are baked into one mesh, each part's own transform in its
  // vertices, and that mesh is thin-instanced at the placements instead. Same pixels; one draw where there were many, in the main
  // pass and in a shadow re-bake. The kit's own meshes are left as they were (a mode's copy clones them). perf.propMergeOn 0 = as before.
  const merged: Mesh[] = [];
  if (feel('perf.propMergeOn', PROP_MERGE_ON) >= 0.5) {
    const groups = new Map<string, Map<Mesh, typeof thin>>();
    for (const t of thin) {
      if (!t.master.material) continue;
      const k = `${t.model}|${t.master.material.uniqueId}`;
      const g = groups.get(k) ?? new Map<Mesh, typeof thin>(); groups.set(k, g);
      const list = g.get(t.master) ?? []; list.push(t); g.set(t.master, list);
    }
    for (const g of groups.values()) {
      const plan = mergePlan(g);
      if (!plan) continue;
      const parts = [...g.keys()].map((m, i) => { const c = m.clone(`${m.name}_part${i}`, null, true, false) as BjsMesh; c.makeGeometryUnique(); c.bakeTransformIntoVertices(plan.locals[i]); return c; });
      const one = BjsMesh.MergeMeshes(parts, true, true);
      if (!one) continue;
      const first = [...g.keys()][0];
      one.name = `${first.name}_merged`; one.material = first.material; one.receiveShadows = true; one.isPickable = false;
      one.parent = null; one.position.set(0, 0, 0); one.rotation.set(0, 0, 0); one.rotationQuaternion = null; one.scaling.set(1, 1, 1);
      const buf = new Float32Array(plan.worlds.length * 16);
      plan.worlds.forEach((w, k) => w.copyToArray(buf, k * 16));
      one.setEnabled(true);
      one.thinInstanceSetBuffer('matrix', buf, 16, true);
      lightCopies(one, [...g.values()][0].map((t) => t.light));
      merged.push(one);
      for (const m of g.keys()) for (let i = thin.length - 1; i >= 0; i--) if (thin[i].master === m) thin.splice(i, 1);   // drawn by the merge now
    }
  }
  // upload one matrix buffer per master: N copies collapse to a single draw each
  const byMaster = new Map<Mesh, Matrix[]>(), lights = new Map<Mesh, number[]>();
  for (const t of thin) { const list = byMaster.get(t.master) ?? []; list.push(t.matrix); byMaster.set(t.master, list); const l = lights.get(t.master) ?? []; l.push(t.light); lights.set(t.master, l); }
  const touched: Mesh[] = [];
  if (feel('art.tintedPlacesOwn', TINTED_PLACES_OWN) >= 0.5) ownPlaces([...byMaster.keys()]);   // play-fixes-b: a tinted copy keeps its own places
  for (const [master, mats] of byMaster) {
    const buf = new Float32Array(mats.length * 16);
    mats.forEach((m, k) => m.copyToArray(buf, k * 16));
    // the master IS the drawn mesh now: parked at identity so its thin matrices read as world space
    master.parent = null;
    master.position.set(0, 0, 0); master.rotation.set(0, 0, 0); master.rotationQuaternion = null; master.scaling.set(1, 1, 1);
    master.isPickable = false;
    master.setEnabled(true);
    master.thinInstanceSetBuffer('matrix', buf, 16, true);
    lightCopies(master, lights.get(master) ?? []);
    touched.push(master);
  }
  console.info(`[FEL-PROPS] ${venueKey}: ${thin.length} placements across ${byMaster.size} thin-instanced masters${merged.length ? ` + ${merged.length} merged by material` : ''}`);
  return {
    root, count,
    dispose() {
      for (const m of touched) { try { m.thinInstanceCount = 0; m.setEnabled(false); } catch { /* disposed */ } }
      for (const m of merged) m.dispose();
      for (const m of instances) m.dispose();
      built?.dispose();
      root.dispose();
    },
  };
}

/** art.tintedPlacesOwn (play-fixes-b, 2026-12-24): 1 = a model placed plain AND tinted stands where each copy was put; 0 = as before. */
export const TINTED_PLACES_OWN = 1;

const PLACE_KINDS = /^(world\d|previousWorld\d|instanceColor)$/;
const hasPlaces = (m: AbstractMesh): boolean => (m as Mesh).hasThinInstances === true;
/**
 * play-fixes-b: ONE GEOMETRY A MASTER. A tinted master is a clone of the plain one and shares its geometry, and Babylon keeps the copies'
 * places (world0..3, their light) ON the geometry: of two masters on one geometry the last to upload won, and the other was drawn at ITS
 * places, so the rocks and pines along both edges of Aero Aces' canyon, glacier and volcano never stood where they were put. Every master
 * past the first on a geometry gets its own copy of it, before anything is uploaded; a model placed one way only still shares.
 */
function ownPlaces(masters: readonly Mesh[]): void {
  const taken = new Set<unknown>();
  for (const m of masters) {
    const g = m.geometry;
    if (!g) continue;
    if (!taken.has(g) && !g.meshes.some((o) => o !== m && hasPlaces(o))) { taken.add(g); continue; }
    m.makeGeometryUnique();
    for (const k of m.getVerticesDataKinds()) if (PLACE_KINDS.test(k)) m.removeVerticesData(k);   // another master's places, copied with the shape
  }
}

/** Each copy's light, multiplied into its colour. Nothing is uploaded when every copy is the same. */
function lightCopies(mesh: Mesh, lights: readonly number[]): void {
  if (!lights.some((l) => l !== 1)) return;
  const c = new Float32Array(lights.length * 4);
  lights.forEach((l, i) => { c[i * 4] = c[i * 4 + 1] = c[i * 4 + 2] = l; c[i * 4 + 3] = 1; });
  mesh.thinInstanceSetBuffer('color', c, 4, true);
}

/** perf.propMergeOn: 1 = a model's parts that share a material are drawn as one mesh (new); 0 = one draw per part, as before. */
export const PROP_MERGE_ON = 1;

/**
 * hoops-p08: may one model's parts that share a material be merged, and with what? Every part must stand at the same placements
 * (it does when one model's placements all carry the same tint — a different tint is a different material, so a different group),
 * in the same order. Returns each part's own transform and the placements' world matrices, or null (fewer than two parts, or the
 * placements differ). Pure.
 */
export function mergePlan<P>(g: Map<P, Array<{ local: Matrix; world: Matrix }>>): { locals: Matrix[]; worlds: Matrix[] } | null {
  if (g.size < 2) return null;
  const lists = [...g.values()];
  const n = lists[0].length;
  if (!n || lists.some((l) => l.length !== n)) return null;
  for (let k = 0; k < n; k++) for (const l of lists) if (!l[k].world.equalsWithEpsilon(lists[0][k].world, 1e-6)) return null;
  return { locals: lists.map((l) => l[0].local), worlds: lists[0].map((t) => t.world) };
}

/** The tint a placement gives one part of its model: a plain hex tints every part, a map tints by the part's material name. */
export function tintFor(tint: PropPlacement['tint'], materialName: string | undefined): string | undefined {
  if (!tint) return undefined;
  if (typeof tint === 'string') return tint;
  return materialName ? tint[materialName] : undefined;
}

/** For a spec venue: the root is the built scene's root; the venue key comes from the spec's venue name map. */
export function propSetFor(specVenueId: string): string | null {
  const map: Record<string, string> = {
    // DUNK-VENICE-ENV-RENDER: the dunk (and the duel, same venue) has its own Venice; the other hoops courts keep theirs
    basketball_dunk: 'venice-dunk', basketball_h2h: 'venice-court-meshy', basketball_3v3: 'venice-court-meshy', court_carnival: 'venice-court',
    karate_h2h: 'dojo', karate_endless: 'dojo', golf_loop: 'links', derby: 'ballpark', penalty: 'stadium', football_rush: 'gridiron',
    tennis: 'venice-court', volleyball: 'beach-court', gymnastics: 'gym', dance: 'dojo',   // P5: volleyball had the SURF set (authored for a 90 m water strip — the bus 60 m out over nothing)
  };
  if (VQ.venice() && (specVenueId === 'basketball_h2h' || specVenueId === 'basketball_3v3')) return 'venice-dunk';   // VENUE-QUALITY v1 (venue.veniceHoopsV1, off): no kit lollipop palms / bushes / lawn tufts
  return map[specVenueId] ?? null;
}

/** Clone a kit mesh with a tinted copy of its material: the palette texture stays, multiplied by `hex`. Cached per (material, tint)
 *  PER SCENE (OOM-HYGIENE, 2026-09-07): this was one module-level Map keyed by the base material's uniqueId, and uniqueIds are
 *  global-monotonic, so every scene's tinted materials stayed in the Map after the scene was disposed — a PBRMaterial holds its
 *  scene, so each exited venue with a tinted line was retained whole (meshes, geometry, textures) for the life of the tab. */
const tintCache = new WeakMap<Scene, Map<string, PBRMaterial>>();
const masterCache = new WeakMap<Scene, Map<string, Mesh>>();
/** One hidden tinted clone per (source mesh, tint) per scene; placements instance it so a tinted line stays one draw. */
function tintedMaster(scene: Scene, src: Mesh, hex: string): Mesh {
  let map = masterCache.get(scene); if (!map) { map = new Map(); masterCache.set(scene, map); }
  const key = `${src.uniqueId}|${hex}`;
  let m = map.get(key);
  if (!m || m.isDisposed()) { m = tintedClone(scene, src, `${src.name}_tm_${hex.replace('#', '')}`, hex); m.setEnabled(false); m.isPickable = false; map.set(key, m); }
  return m;
}

function tintedClone(scene: Scene, src: Mesh, name: string, hex: string): Mesh {
  const c = src.clone(name, null, true) as Mesh;
  const base = src.material;
  if (base instanceof PBRMaterial) {
    const key = `${base.uniqueId}|${hex}`;
    let mats = tintCache.get(scene); if (!mats) { mats = new Map(); tintCache.set(scene, mats); }
    let m = mats.get(key);
    if (!m) { m = base.clone(`${base.name}_tint_${hex}`); m.albedoColor = Color3.FromHexString(hex); shareSurface(scene, base, m); mats.set(key, m); }
    c.material = m;
  }
  return c;
}
