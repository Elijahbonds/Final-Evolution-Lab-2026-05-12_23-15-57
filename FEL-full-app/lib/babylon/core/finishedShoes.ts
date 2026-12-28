// A SECOND PAIR FOR THE FINISHED BODIES (lane/outfits, 2026-12-27; the owner: yes to "Should the 800-coin Low-Tops get their own shoe?").
// The finished bodies come with one modelled pair, and a bought pair was that one in another colour. A pair with a file here is a shoe of its own: made on
// these bodies (scripts/avatar/hero-one/lowtops.py), standing on the same ground, moved by the same joints. One file fits him and her: below the knee they are
// the same leg. It is fetched only for someone who wears it. The file also holds the bare ankle the made pair's tall sock hid, which wears the body's own skin.

import { Mesh, SceneLoader, type AbstractMesh, type AssetContainer, type Scene, type Skeleton, type TransformNode } from '@babylonjs/core';
import type { PlayerIdentity } from './playerIdentity';
import { clothKitSlots } from '@/lib/creator/look/clothes';
import { feel } from '../../feel-panel/feel';
import { finishHeroOne, smoothTangents } from './heroOne';
import { ownMaterials } from './mirrorLook';
import { remapJoints } from './kit';

/** Store id → its file on a computer and on a phone. */
export const FINISHED_SHOES: Readonly<Record<string, { url: string; phone: string }>> = {
  shoes_evo: { url: '/models/players/shoes/shoes_evo.glb', phone: '/models/players/shoes/shoes_evo.mobile.glb' },
};
/** art.finishedShoes: 1 = a pair with a file of its own shows it, 0 = every pair is the made one in its colour. */
export const FINISHED_SHOES_ON = 1;
const ANKLE = /^(Clone of )?Skin_ankle_/;
/** The bare ankle of a second pair: skin, but no part of the body's own (finishedRef leaves it out). */
export const isAnkle = (m: AbstractMesh): boolean => ANKLE.test(m.name);

/** Pure: the pair of its own this look wears on a finished body, or null (the made pair, or the Creator's clothes stand there). */
export function shoesOf(id: Pick<PlayerIdentity, 'wardrobe' | 'creator'>, on = feel('art.finishedShoes', FINISHED_SHOES_ON)): string | null {
  const item = id.wardrobe.shoes; if (!on || !item || !Object.prototype.hasOwnProperty.call(FINISHED_SHOES, item)) return null;
  return id.creator?.flags.suit || clothKitSlots(id.creator?.clothes).has('shoes') ? null : item;
}

interface Pack { boxed: AssetContainer | null }
const packs = new WeakMap<Scene, Map<string, { done: Promise<Pack>; got: Pack | null }>>();
function pack(scene: Scene, item: string, phone: boolean): { done: Promise<Pack>; got: Pack | null } {
  let map = packs.get(scene);
  if (!map) { const m = new Map<string, { done: Promise<Pack>; got: Pack | null }>(); map = m; packs.set(scene, m); scene.onDisposeObservable.addOnce(() => { for (const p of m.values()) void p.done.then((q) => { try { q.boxed?.dispose(); } catch { /* lost context */ } }); m.clear(); }); }
  const url = FINISHED_SHOES[item][phone ? 'phone' : 'url']; let p = map.get(url);
  if (!p) {
    const made = { done: null as unknown as Promise<Pack>, got: null as Pack | null };
    made.done = SceneLoader.LoadAssetContainerAsync('', url, scene).then((boxed): Pack => ({ boxed }), (e: unknown): Pack => { console.warn(`[FEL-SHOES] ${item} did not load, the made pair stands in: ${String((e as Error)?.message ?? e).slice(0, 120)}`); return { boxed: null }; }).then((g) => { made.got = g; return g; });
    p = made; map.set(url, p);
  }
  return p;
}
/** Fetch what this look needs, so the body can be dressed in one go (a spawn waits for it; without it the shoes would change under a player). */
export async function bringShoes(scene: Scene, id: PlayerIdentity, tier: string): Promise<void> { const item = shoesOf(id); if (item) await pack(scene, item, tier === 'mobile').done; }

interface Body { root: TransformNode; meshes: AbstractMesh[]; skeleton: Skeleton }
interface Pair { item: string; shoe: Mesh; ankle: Mesh | null }
const pairs = new WeakMap<TransformNode, Map<string, Pair>>(), asked = new WeakMap<TransformNode, string>();
/** Put the pair on, or take the last one off (null). It joins the body's own parts, so what paints, shades, measures and shadows the body has it too. The pair
 *  that stands now comes back; one still on its way calls `then` when it is there. */
export function wearShoes(body: Body, item: string | null, scene: Scene, tier: string, then: () => void): Pair | null {
  const { root } = body, phone = tier === 'mobile'; let mine = pairs.get(root); asked.set(root, item ?? '');
  for (const p of mine?.values() ?? []) if (p.item !== item) show(body, p, false);
  if (!item) return null;
  const had = mine?.get(item); if (had) { show(body, had, true); return had; }
  const p = pack(scene, item, phone);
  if (!p.got) { void p.done.then((g) => { if (g.boxed && asked.get(root) === item && !root.isDisposed()) then(); }); return null; }
  const made = p.got.boxed ? hang(body, item, p.got.boxed, scene, tier) : null; if (!made) return null;
  if (!mine) { mine = new Map(); pairs.set(root, mine); } mine.set(item, made); show(body, made, true); return made;
}
const partsOf = (p: Pair): Mesh[] => (p.ankle ? [p.shoe, p.ankle] : [p.shoe]);
function show(body: Body, p: Pair, on: boolean): void {
  for (const m of partsOf(p)) { m.setEnabled(on); m.isVisible = on; const at = body.meshes.indexOf(m); if (on && at < 0) body.meshes.push(m); else if (!on && at >= 0) body.meshes.splice(at, 1); }
}
function hang(body: Body, item: string, boxed: AssetContainer, scene: Scene, tier: string): Pair | null {
  // the game names a spawned body's parts with its own number (`Body_c12`), and on a computer the face is a part before it, with a skin map of its own
  const like = body.meshes.find((m): m is Mesh => m instanceof Mesh && /^(Clone of )?Body(_c\d+)?$/.test(m.name) && m.skeleton === body.skeleton) ?? body.meshes.find((m): m is Mesh => m instanceof Mesh && m.skeleton === body.skeleton && /^skin(?!\.face)/i.test(m.material?.name ?? '')); if (!like) return null;
  const inst = boxed.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true }), all = inst.rootNodes.flatMap((r) => r.getChildMeshes()).filter((m): m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0), own = inst.skeletons[0] ?? all[0]?.skeleton;
  const shoe = all.find((m) => m.name.startsWith(`Kit_shoes_${item}`)), ankle = all.find(isAnkle) ?? null, clear = (): void => { for (const r of inst.rootNodes) r.dispose(); for (const s of inst.skeletons) s.dispose(); for (const g of inst.animationGroups) g.dispose(); };
  // the file's joints are the bodies' own 22, in the same place at rest: the parts go straight on the body's bones (a body with more of them has these first)
  const parts = ankle ? [shoe, ankle] : [shoe], names = new Set(body.skeleton.bones.map((b) => b.name)); if (!shoe || !own || own.bones.some((b) => !names.has(b.name))) { clear(); console.warn(`[FEL-SHOES] ${item} does not fit this body's joints`); return null; }
  const same = own.bones.every((b, i) => body.skeleton.bones[i].name === b.name);
  for (const m of parts as Mesh[]) {
    if (!same) { m.makeGeometryUnique(); remapJoints(m, own, body.skeleton); }
    m.skeleton = body.skeleton; m.parent = like.parent; m.position.copyFrom(like.position); m.rotationQuaternion = like.rotationQuaternion?.clone() ?? null; m.rotation.copyFrom(like.rotation); m.scaling.copyFrom(like.scaling);
    m.isPickable = like.isPickable; m.receiveShadows = like.receiveShadows; m.layerMask = like.layerMask; m.renderingGroupId = like.renderingGroupId; m.metadata = { ...(m.metadata ?? {}), felFinishedShoes: item };
  }
  clear();
  ownMaterials(body.root, [shoe]); finishHeroOne([shoe], scene, tier); if (ankle) { ankle.material = like.material; ankle.alwaysSelectAsActiveMesh = true; ankle.metadata = { ...ankle.metadata, felNoInk: true }; if (tier !== 'mobile') smoothTangents(ankle); }
  // put on later than the match's lights: into the shadow of whatever the body is in
  for (const l of scene.lights) { const list = l.getShadowGenerator?.()?.getShadowMap()?.renderList; if (list?.includes(like)) list.push(...parts as Mesh[]); }
  return { item, shoe, ankle };
}
