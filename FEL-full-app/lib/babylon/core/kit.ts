// kit — the fitted garment library on a forged body (ship pass 3, rung 3).
//
// A body built by scripts/avatar/mpfb/dress-kit.py carries EVERY garment the
// Closet sells for a slot, each as its own skinned mesh named
// `Kit_<slot>_<itemId>` with its material named `<jersey|shorts|shoes>.<itemId>`,
// so the tint slots (playerIdentity.tintSlot) keep matching by prefix. Like the
// hair styles: show the equipped one per slot, hide the rest. A body without
// kit meshes (the forge hero, roster athletes) is a harmless no-op.
import { SceneLoader, VertexBuffer } from '@babylonjs/core';
import type { AbstractMesh, AssetContainer, Mesh, Scene, Skeleton } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { sportKitDefault } from './sportKitDefaults';
import { wearsGi } from './clothTailored';
import { ensureGarmentUVs, fixGarment, liftOffBody, syncGarmentVisibility } from './garmentFixes';
import { scheduleBodyMask, shareBodyBounds, isBodyMesh } from './bodyMask';
import { coachGarmentSlotOf, demoModelFlags } from './demoModels';
import { mendKitShoe } from './kitShoe';
import { applyBakedHide } from './bodyHideBake';   // lane/perf-carry: kit.bakedHide (KIT-FIT-PLAN 9.5)
import { heightSilhouetteOn } from './heightSilhouetteSwitch';
import { clothingFabricOn, fabricLoadUrl, phoneFullBodiesOn } from './clothingFabricSwitch';
import { isStandardFrame, playContextOf } from './playFrame';

export type KitSlot = 'tops' | 'shorts' | 'shoes';
export const KIT_SLOTS: readonly KitSlot[] = ['tops', 'shorts', 'shoes'];
export type Wardrobe = Partial<Record<KitSlot, string | null>>;

// A garment mesh is `Kit_<slot>_<itemId>`; the identity layer's per-mesh clones append `_c<n>` (PACK THE FIVE #1/#4,
// 2026-09-04: with the suffix unparsed every slot fell back to its FIRST garment — top_bonds and shoes_evo showed,
// tinted in the starters' colours, while top_lab and shoes_flight stayed hidden). The suffix is optional here.
const KIT_RE = /^Kit_(tops|shorts|shoes)_([A-Za-z0-9_-]+)/;
const CLONE_SUFFIX = /_(?:c|pk)\d+(?![A-Za-z0-9])/;   // `Kit_tops_top_lab_c31` → `Kit_tops_top_lab`; kit-pack instances carry `_pk<n>`
// KIT-NO-HIGH-BOOTS (2026-10-20): the low shoe is two primitives (shoe + low sock), and Babylon's glTF loader names each
// `<node>_primitive<i>` under a TransformNode `<node>` — unparsed, the item read `shoes_evo_primitive0` and matched nothing
const PRIMITIVE_SUFFIX = /_primitive\d+(?![0-9])/;   // `Kit_shoes_shoes_evo_primitive1_c4` → `Kit_shoes_shoes_evo`

/** Parse a kit mesh name; null for anything else. Every primitive of a garment parses to the same item. */
export function kitOf(meshName: string): { slot: KitSlot; itemId: string } | null {
  const m = KIT_RE.exec(meshName.replace(CLONE_SUFFIX, '').replace(PRIMITIVE_SUFFIX, '')); return m ? { slot: m[1] as KitSlot, itemId: m[2] } : null;
}

/** The node a garment hangs from on its body: a multi-primitive garment's parts sit one level down, under the
 *  garment's own TransformNode, so their body is that node's parent. */
function bodyNodeOf(m: AbstractMesh): object | null {
  return PRIMITIVE_SUFFIX.test(m.name) && m.parent?.parent ? m.parent.parent : m.parent;
}

/** The mode the harness stamped on the scene these meshes live in (ModeHarness: `scene.metadata.felModeId`). */
function sceneModeId(meshes: AbstractMesh[]): string | undefined {
  for (const m of meshes) {
    const scene = typeof m.getScene === 'function' ? m.getScene() : null;
    if (scene) return (scene.metadata as { felModeId?: string } | undefined)?.felModeId;
  }
  return undefined;
}

/**
 * Show the equipped garment per slot and hide the others. Owner decision 2026-09-05 ("Per-sport defaults"): a Closet
 * pick always wins; a slot the Closet left empty (or every slot when no Closet answered — guests, the dev harness,
 * rivals on the kit body) takes the SPORT's default (sportKitDefaults.ts, by the scene's mode); an item the body does
 * not carry falls to the sport default too, then to the slot's first garment so nobody plays naked. The shown garment
 * gets its runtime read fixes (garmentFixes.ts). Returns kit meshes found (0 = no kit).
 */
export function applyKit(meshes: AbstractMesh[], wardrobe: Wardrobe | null | undefined, modeId: string | null = null, opts: KitOptions = {}): number {
  const bySlot = new Map<KitSlot, AbstractMesh[]>();
  for (const m of meshes) { const k = kitOf(m.name); if (!k) continue; (bySlot.get(k.slot) ?? bySlot.set(k.slot, []).get(k.slot)!).push(m); }
  if (!bySlot.size) { maskCoachBody(meshes); return 0; }
  const sport = sportKitDefault(modeId ?? sceneModeId(meshes));
  // CREATOR-PLAN phase 4e: the slots the player's code-built clothes cover show no kit garment at all (not the Closet pick,
  // not the sport's uniform); remembered on the body's node so a kit pack that lands later stays hidden too
  const covered = opts.covered ?? new Set<KitSlot>();
  const owner = kitOwner(meshes);
  if (owner) coveredSlots.set(owner, covered);
  // every garment on the body, shown or not, gets its UVs at the first apply, before the shape, paint and mask layers
  // cache anything per garment geometry (a top swapped in later must not change vertex count under a cached prep)
  for (const list of bySlot.values()) for (const m of list) ensureGarmentUVs(m);
  let found = 0;
  for (const [slot, list] of bySlot) {
    if (covered.has(slot)) { for (const m of list) { m.isVisible = false; found++; syncGarmentVisibility(m); } continue; }
    const byId = (id: string | null | undefined) => (id ? list.find((m) => kitOf(m.name)!.itemId === id) : undefined);
    const want = wardrobe?.[slot] ?? sport[slot] ?? null;
    const show = byId(wardrobe?.[slot]) ?? byId(sport[slot]) ?? list[0];
    const showId = kitOf(show.name)!.itemId;   // every part of the chosen garment shows (the low shoe's sock too)
    for (const m of list) { m.isVisible = kitOf(m.name)!.itemId === showId; found++; syncGarmentVisibility(m); }
    // the read fixes go on the garment's first primitive (the shoe, not its sock)
    const first = list.find((m) => m.isVisible && !/_primitive[1-9]/.test(m.name)) ?? show;
    if (slot === 'shoes') mendKitShoe(first, list.find((m) => m.isVisible && /_primitive1/.test(m.name)), meshes.filter((m) => isBodyMesh(m.name)).sort((p, q) => q.getTotalVertices() - p.getTotalVertices())[0]);   // lane/closet-clothes (art.kitShoe): before the sole is split off
    fixGarment(first, slot, showId);
    // a garment the body does not carry but a kit PACK does (owner 2026-09-05: Meshy garments skinned to the rig):
    // fetch it, bind it to this body's skeleton, and swap it in when it lands
    if (want && !byId(want) && KIT_PACKS[want] && packFitsBody(meshes)) void attachKitPack(list[0], slot, want, list);
  }
  // lane/cloth-bar (art.clothGi): a gi is worn barefoot, unless the player picked shoes for themselves
  if (wearsGi(meshes) && !wardrobe?.shoes) for (const m of bySlot.get('shoes') ?? []) { m.isVisible = false; syncGarmentVisibility(m); }
  // CLOTHING-ALONE (2026-09-14): garments cull with the body, and the skin under a shown garment is not drawn (bodyMask.ts)
  const body = meshes.find((m) => isBodyMesh(m.name));
  // lane/perf-carry (kit.bakedHide, KIT-FIT-PLAN 9.5): a body file that carries baked hide bits for every shown garment hides its skin
  // here, before the first frame (bodyHideBake.ts); the fitting below then skips the mask for it. Off or not baked: nothing here.
  if (body) { shareBodyBounds(body, meshes); applyBakedHide(meshes); scheduleBodyMask(meshes); }
  return found;
}

/** DEMO-MODELS-1 (2026-11-09): the coach body carries no Kit_ garments (its outfit is baked on as Top_/Bottom_/Shoe_/Sock_), so
 *  applyKit's early return left its skin unmasked. With COACH_BODY_MASK_ENABLED on, a body with coach garments gets the same
 *  bounds share and mask as a kit body; off, nothing runs (as before). Returns whether the mask was scheduled. */
export function maskCoachBody(meshes: AbstractMesh[]): boolean {
  if (!demoModelFlags().coachBodyMask && !clothingFabricOn()) return false;
  const body = meshes.find((m) => isBodyMesh(m.name));
  if (!body || !meshes.some((m) => coachGarmentSlotOf(m.name))) return false;
  shareBodyBounds(body, meshes); scheduleBodyMask(meshes);
  return true;
}

/** CREATOR-PLAN phase 4e (2026-10-06): how applyKit is told what the player's code-built clothes cover. */
export interface KitOptions {
  /** kit slots a code-built piece replaces: every garment there is hidden (lib/creator/look/clothes.clothKitSlots) */
  covered?: ReadonlySet<KitSlot>;
}
/** The node a body's garments hang under (the kit's `Human.rig`), which the covered slots are remembered on. */
function kitOwner(meshes: readonly AbstractMesh[]): object | null {
  for (const m of meshes) if (kitOf(m.name)) return bodyNodeOf(m) ?? m;
  return null;
}
const coveredSlots = new WeakMap<object, ReadonlySet<KitSlot>>();

/**
 * KIT-GLITCH (owner 2026-11-12: "skin pokes through", "wrong or missing pieces"; on rivals). A kit PACK garment is fitted in
 * Blender to ONE body — scripts/meshy/fit-garment.py takes the hero file — and the kit bodies share its shape. The 24 forge
 * rivals are their own builds (scripts/avatar/rivals.mts: MakeHuman's muscle, weight and proportions, 1.70–2.08 m), and the
 * football jersey, the default top for everyone in football, does not fit them: measured on the rig at idle, 50–54 % of the
 * jersey inside the rival's body (its quarter-point 15–18 mm under the skin) and 4,800–6,100 px of skin through it at 1.8 m
 * (grit, tusk, dash), the chest and shoulders bare in a run — against 27–35 % and −2 / −7 mm on the kit bodies it was
 * fitted to. A body that carries its own build (a forge rival: its armature's `athlete` extra) wears no pack: the slot shows
 * the body's own garment, as it does for any item the body does not carry. Kit bodies (the player's) still get the pack.
 */
export function packFitsBody(meshes: readonly AbstractMesh[]): boolean {
  for (const m of meshes) {
    if (!kitOf(m.name)) continue;
    for (let n: { metadata?: unknown; parent?: unknown } | null = m; n; n = (n.parent as typeof n) ?? null) {
      const extras = (n.metadata as { gltf?: { extras?: { athlete?: unknown } } } | null | undefined)?.gltf?.extras;
      if (extras?.athlete != null) return false;
    }
    return true;
  }
  return true;
}
/** Is this kit slot covered by code-built clothes on the body `sibling` belongs to (as applyKit last decided)? */
export function kitSlotCovered(sibling: AbstractMesh, slot: KitSlot): boolean {
  return coveredSlots.get(bodyNodeOf(sibling) ?? sibling)?.has(slot) ?? false;
}

/**
 * Kit PACKS — garments skinned to the FEL rig outside the body file (scripts/meshy/fit-garment.py → public/models/kits).
 * Each holds ONE mesh `Kit_<slot>_<itemId>` on a 22-bone armature with the hero's bone names. At attach time the mesh
 * takes the body's own Skeleton (so the body's animation drives it) after its joint indices are remapped by bone name —
 * the exporter's bone order is not guaranteed to match the body's.
 */
export const KIT_PACKS: Record<string, string> = {
  top_baseball: '/models/kits/top_baseball.glb',
  top_football: '/models/kits/top_football.glb',
};
const packContainers = new WeakMap<Scene, Map<string, Promise<AssetContainer | null>>>();
const attached = new WeakMap<AbstractMesh, Set<string>>();   // per body kit mesh: pack items already attached
const templates = new WeakMap<Scene, Map<string, { mesh: Mesh; skeleton: Skeleton }>>();

/** Quality Phase 2 height silhouette: while ui.heightSilhouette is on outside ranked and standard-frame scenes, a kit pack loads its athletic copy. */
function kitPackUrl(itemId: string, scene: Scene): string {
  const url = KIT_PACKS[itemId];
  if (!url) return url;
  const fabric = clothingFabricOn() && (phoneFullBodiesOn() || (scene.metadata as { felTier?: string } | null)?.felTier !== 'mobile');   // lane/art-on: a pack's name does not say phone
  if (!heightSilhouetteOn() || isStandardFrame(playContextOf(scene.metadata))) return fabricLoadUrl(url, fabric);
  return fabricLoadUrl(url.replace(/\.glb$/, '.silhouette.glb'), fabric);
}

function loadPack(scene: Scene, itemId: string): Promise<AssetContainer | null> {
  let map = packContainers.get(scene);
  if (!map) {
    map = new Map(); packContainers.set(scene, map);
    const m = map;   // OOM-HYGIENE: a pack container is outside the scene's arrays — release it with the scene
    scene.onDisposeObservable.addOnce(() => { for (const q of m.values()) void q.then((c) => { try { c?.dispose(); } catch { /* lost context */ } }, () => undefined); m.clear(); packContainers.delete(scene); templates.delete(scene); });
  }
  const packUrl = kitPackUrl(itemId, scene);
  const key = packUrl === KIT_PACKS[itemId] ? itemId : `${itemId}|${packUrl}`;
  let p = map.get(key);
  if (!p) {
    p = SceneLoader.LoadAssetContainerAsync('', packUrl, scene).catch((e: unknown) => { console.warn(`[FEL-KIT] pack ${itemId} did not load: ${String((e as Error)?.message ?? e).slice(0, 120)}`); return null; });
    map.set(key, p);
  }
  return p;
}

/** Rewrite a skinned mesh's joint indices from its own skeleton's bone order to `target`'s, by bone name. */
export function remapJoints(mesh: Mesh, from: Skeleton, target: Skeleton): boolean {
  const index = new Map(target.bones.map((b, i) => [b.name, i] as const));
  const map = from.bones.map((b) => index.get(b.name) ?? -1);
  if (map.some((i) => i < 0)) return false;
  if (map.every((i, k) => i === k)) return true;   // same order already
  for (const kind of [VertexBuffer.MatricesIndicesKind, VertexBuffer.MatricesIndicesExtraKind]) {
    const data = mesh.getVerticesData(kind);
    if (!data) continue;
    const out = new Float32Array(data.length);
    for (let i = 0; i < data.length; i++) out[i] = map[data[i]] ?? 0;
    mesh.setVerticesData(kind, out, false);
  }
  return true;
}

/** One body's own copy of a pack garment, riding its bones; null when it cannot be had. (lane/builder-bar: a finished body fits it to itself, finishedPack.ts.) */
export async function packInstance(sibling: AbstractMesh, slot: KitSlot, itemId: string): Promise<Mesh | null> {
  const scene = sibling.getScene();
  const c = await loadPack(scene, itemId);
  if (!c || sibling.isDisposed() || !sibling.skeleton) return null;
  // One TEMPLATE per pack per scene (the first body pays the container instantiate); every later body takes a mesh clone
  // that shares the template's geometry plus a 22-bone skeleton clone — football pools a dozen defenders and paid a full
  // instantiate for each (measured 44–50 fps, 2026-09-05).
  const packUrl = kitPackUrl(itemId, scene);
  const tplKey = packUrl === KIT_PACKS[itemId] ? itemId : `${itemId}|${packUrl}`;
  let tpl = templates.get(scene)?.get(tplKey);
  if (!tpl) {
    const inst = c.instantiateModelsToScene((n) => `${n}_pk`, false, { doNotInstantiate: true });
    const prefix = `Kit_${slot}_${itemId}`;
    const m0 = inst.rootNodes.flatMap((r) => [r, ...r.getChildMeshes()]).find((n) => n.name.startsWith(prefix) && ((n as Mesh).getTotalVertices?.() ?? 0) > 0) as Mesh | undefined;
    const s0 = inst.skeletons[0] ?? m0?.skeleton ?? null;
    if (!m0 || !s0) { console.warn(`[FEL-KIT] pack ${itemId}: instantiate produced no skinned mesh`); return null; }
    m0.setEnabled(false); m0.isVisible = false; m0.parent = null;
    // KIT-GLITCH: the pack's tops and shorts stand off the skin like the body's own (GARMENT_INFLATE in metres, the depth
    // offset): done ONCE on the template, whose geometry every spawn's clone shares, so a football defender spawned mid-game
    // pays nothing for it (the per-spawn rewrite was why packs went without, 2026-09-05). Measured on the kit body at idle:
    // see the KIT-GLITCH note in the commit and kitGlitch.test.ts.
    if (slot === 'tops' || slot === 'shorts') liftOffBody(m0, slot);
    for (const r of inst.rootNodes) if (r !== m0 && r.getChildMeshes().length === 0) r.dispose();
    tpl = { mesh: m0, skeleton: s0 };
    let map = templates.get(scene); if (!map) { map = new Map(); templates.set(scene, map); }
    map.set(tplKey, tpl);
  }
  const mesh = tpl.mesh.clone(`Kit_${slot}_${itemId}_pk${sibling.uniqueId}`, null, true) as Mesh;
  mesh.setEnabled(true);
  const packSkeleton = tpl.skeleton.clone(`${tpl.skeleton.name}_pk${sibling.uniqueId}`);
  // The pack mesh's vertices live in the PACK's bind space (Blender's export of the same rig); a straight skeleton swap
  // deformed it into a blob (measured 2026-09-05). So the pack keeps its own Skeleton and inverse binds, and each of its
  // bones reads the BODY's matching transform node — the body's animation drives it through the pack's own binds.
  const heroBones = new Map(sibling.skeleton.bones.map((b) => [b.name, b] as const));
  let linked = 0;
  for (const b of packSkeleton.bones) {
    const hb = heroBones.get(b.name); const tn = hb?.getTransformNode();
    if (tn) { b.linkTransformNode(tn); linked++; }
  }
  if (linked !== packSkeleton.bones.length) { console.warn(`[FEL-KIT] pack ${itemId}: ${linked}/${packSkeleton.bones.length} bones matched the body — skipped`); mesh.dispose(); return null; }
  mesh.skeleton = packSkeleton;
  mesh.parent = sibling.parent;
  mesh.position.copyFrom(sibling.position); mesh.rotationQuaternion = sibling.rotationQuaternion?.clone() ?? null; mesh.rotation.copyFrom(sibling.rotation); mesh.scaling.copyFrom(sibling.scaling);
  mesh.isPickable = false;
  mesh.onDisposeObservable.add(() => packSkeleton.dispose());
  return mesh;
}
async function attachKitPack(sibling: AbstractMesh, slot: KitSlot, itemId: string, list: AbstractMesh[]): Promise<void> {
  const done = attached.get(sibling) ?? new Set<string>();
  if (done.has(itemId)) return;
  done.add(itemId); attached.set(sibling, done);
  const mesh = await packInstance(sibling, slot, itemId); if (!mesh) return;
  // swap in: the fallback the slot showed goes invisible, the pack garment takes the slot's fixes — unless code-built clothes
  // took the slot while the pack loaded (phase 4e): then it stays hidden, ready for when they come off
  for (const m of list) { m.isVisible = false; syncGarmentVisibility(m); }
  list.push(mesh); mesh.isVisible = !kitSlotCovered(sibling, slot);
  // pack garments are fitted with ease in Blender (fit-garment.py) — the runtime inflate is a 15k-vertex CPU rewrite per spawn,
  // and football spawns defenders all game (measured 44–50 fps with it, 2026-09-05); shoes still take their fold
  if (slot === 'shoes') fixGarment(mesh, slot, itemId);
  // the garment under the skin changed after applyKit's mask was scheduled: cull with the body and re-mask on the pack
  if (sibling.parent) { const all = sibling.parent.getChildMeshes(true); const body = all.find((m) => isBodyMesh(m.name)); if (body) { shareBodyBounds(body, all); scheduleBodyMask(all); } }
  console.info(`[FEL-KIT] pack ${itemId} attached to ${sibling.parent?.name ?? 'body'}`);
}
