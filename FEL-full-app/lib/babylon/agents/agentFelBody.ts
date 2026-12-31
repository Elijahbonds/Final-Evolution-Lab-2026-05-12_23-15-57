/**
 * AN AGENT IN A FEL BODY (docs/AGENT-OFFICE-OPEN-WORLD-LINK-SPEC.md §2).
 *
 * Loads FEL's finished player bodies, hero-one and cast-one (their LOD2 and LOD3 copies), once per scene, and gives each
 * agent its own instance of them: the same skeleton, skinning and PBR materials the modes use, finished by the same
 * finishHeroOne pass. Geometry and materials are shared between instances of one file.
 *
 * Each agent gets a near copy (LOD2) and a far copy (LOD3); only one is enabled at a time, by distance from the camera.
 * The posture comes from the same pure agentPose.poseAt rules the primitive figure used, applied to the bones.
 *
 * Never loads owner-one or any elijah-* file: the URLs come only from agentFelLod.ts.
 */

import '@babylonjs/loaders/glTF';
import { Mesh, Quaternion, SceneLoader, TransformNode, Vector3, type AbstractMesh, type PBRMaterial, type RawTexture, type AssetContainer, type Scene, type Skeleton } from '@babylonjs/core';
import { finishHeroOne } from '@/lib/babylon/core/heroOne';
import { useSelfHostedKtx2 } from '@/lib/babylon/core/ktx2Decoder';
import type { AgentState } from '@/lib/agents/agentState';
import { isFrozen, phaseOf, poseAt } from './agentPose';
import { AGENT_MESH } from './agentBody';
import { felBodyUrl, felLodForDistance, type FelBodyKind, type FelLod } from './agentFelLod';
import { joinBodyParts } from './agentFelMerge';
import { decodeGlbBaseColors, type DecodedImage } from './agentFelTextures';
import { FEL_BODY_BASE } from './agentFelLod';

const containers = new WeakMap<Scene, Map<string, Promise<AssetContainer | null>>>();

async function containerFor(scene: Scene, kind: FelBodyKind, lod: FelLod): Promise<AssetContainer | null> {
  let m = containers.get(scene);
  if (!m) { m = new Map(); containers.set(scene, m); }
  const url = felBodyUrl(kind, lod);
  let p = m.get(url);
  if (!p) {
    p = (async () => {
      try {
        useSelfHostedKtx2();
        const c = await SceneLoader.LoadAssetContainerAsync('', url, scene);
        finishHeroOne(c.meshes, scene, 'desktop');
        return c;
      } catch (e) {
        console.warn(`[agent-office] FEL body ${url} did not load; the simple figure stays: ${(e as Error)?.message ?? e}`);
        return null;
      }
    })();
    m.set(url, p);
  }
  return p;
}

interface Joined { mesh: Mesh; material: PBRMaterial }

/** The decoded images, atlases and joined templates of one scene. Released when the last yard in that scene is disposed. */
interface FelTextureCache {
  readonly atlases: Map<FelBodyKind, RawTexture>;
  readonly decoded: Map<FelBodyKind, Promise<Map<string, DecodedImage> | null>>;
  readonly joins: Map<AssetContainer, Promise<Joined | null>>;
  yards: number;
  released: boolean;
}
const textureCaches = new WeakMap<Scene, FelTextureCache>();

function cacheFor(scene: Scene): FelTextureCache {
  let c = textureCaches.get(scene);
  if (!c) {
    c = { atlases: new Map(), decoded: new Map(), joins: new Map(), yards: 0, released: false };
    textureCaches.set(scene, c);
  }
  return c;
}

function closeImages(d: Map<string, DecodedImage> | null): void {
  if (!d) return;
  for (const img of d.values()) { try { img.bmp.close(); } catch { /* already closed */ } }
  d.clear();
}

function freeCache(scene: Scene, c: FelTextureCache): void {
  if (c.released) return;
  c.released = true;
  if (textureCaches.get(scene) === c) textureCaches.delete(scene);
  for (const p of c.joins.values()) {
    void p.then((j) => {
      if (!j) return;
      j.mesh.dispose(false, false);
      j.material.dispose(false, false);
    });
  }
  for (const tex of c.atlases.values()) tex.dispose();
  c.atlases.clear();
  // a join still packing reads the decoded images, so close them once every join has finished
  const joins = [...c.joins.values()];
  const decoded = [...c.decoded.values()];
  void Promise.allSettled([...joins, ...decoded]).then(async () => {
    for (const d of decoded) closeImages(await d);
  });
  c.joins.clear();
  c.decoded.clear();
}

/** A yard in this scene starts using its FEL textures. Returns the call that ends that use. */
export function retainFelTextures(scene: Scene): () => void {
  const c = cacheFor(scene);
  c.yards += 1;
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    c.yards -= 1;
    // the yard rebuilds by disposing and mounting a new one in the same turn: let the new one keep the textures
    queueMicrotask(() => { if (c.yards === 0) freeCache(scene, c); });
  };
}

function decodedFor(c: FelTextureCache, kind: FelBodyKind): Promise<Map<string, DecodedImage> | null> {
  let p = c.decoded.get(kind);
  if (!p) {
    p = decodeGlbBaseColors(FEL_BODY_BASE[kind]).catch(() => null);
    c.decoded.set(kind, p);
  }
  return p;
}

function joinedFor(scene: Scene, cache: FelTextureCache, c: AssetContainer, kind: FelBodyKind, lod: FelLod): Promise<Joined | null> {
  let p = cache.joins.get(c);
  if (!p) {
    p = decodedFor(cache, kind).then((d) => cache.released || scene.isDisposed ? null : joinBodyParts(scene, c.meshes, AGENT_MESH + 'fel_joined_' + kind + '_l' + lod, d)).then((j) => {
      if (!j) return null;
      // the yard went away while this was packing: nothing will draw it
      if (cache.released || scene.isDisposed) {
        j.mesh.dispose(false, false);
        j.material.dispose(false, false);
        j.atlas.dispose();
        return null;
      }
      // the template is never drawn itself; each agent draws its own clone on its own skeleton
      j.mesh.setEnabled(false);
      // LOD2 and LOD3 of one body pack the same parts in the same order, so the second copy can draw with the first
      // copy's atlas and drop its own. That saves one atlas per body.
      const shared = cache.atlases.get(kind);
      if (shared && shared !== j.atlas && j.mesh.material) {
        (j.mesh.material as unknown as { albedoTexture: unknown }).albedoTexture = shared;
        j.atlas.dispose();
      } else if (!shared) {
        cache.atlases.set(kind, j.atlas);
      }
      return { mesh: j.mesh, material: j.material };
    }).catch((e) => { console.warn('[agent-office] could not join the FEL body parts: ' + ((e as Error)?.message ?? e)); return null; });
    cache.joins.set(c, p);
  }
  return p;
}

interface Copy {
  readonly lod: FelLod;
  readonly root: TransformNode;
  readonly meshes: AbstractMesh[];
  readonly skeleton: Skeleton | null;
  draws: number;
  /** The parts joined into one mesh with one atlas (one draw), once that is done. */
  joined?: Mesh;
}

export interface FelAgentBody {
  readonly root: TransformNode;
  readonly kind: FelBodyKind;
  state: AgentState;
  /** The detail level drawn now. */
  readonly lod: FelLod;
  /** Draws the drawn copy costs. */
  readonly draws: number;
  /** Chooses the copy to draw from the camera distance. */
  updateLod(cameraDistance: number): void;
  dispose(): void;
}

const ARM_DOWN = 1.22;
const ARM_FWD = 1;

const BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm'] as const;
type BoneName = (typeof BONES)[number];

/**
 * The glTF loader links each bone to its joint transform node, and the skin follows the NODE. So a pose turns the
 * linked node, in the node's own parent space; turning the bone alone left every body in its T-pose.
 */
interface Rest { readonly node: TransformNode; readonly q: Quaternion; readonly y: number }

function restOf(sk: Skeleton | null): Map<BoneName, Rest> {
  const out = new Map<BoneName, Rest>();
  if (!sk) return out;
  for (const n of BONES) {
    const b = sk.bones.find((x) => x.name === n);
    const node = b?.getTransformNode() ?? null;
    if (!node) continue;
    if (!node.rotationQuaternion) node.rotationQuaternion = Quaternion.FromEulerVector(node.rotation);
    out.set(n, { node, q: node.rotationQuaternion.clone(), y: node.position.y });
  }
  return out;
}

function turn(rest: Map<BoneName, Rest>, n: BoneName, x: number, y = 0, z = 0): void {
  const r = rest.get(n);
  if (!r) return;
  r.node.rotationQuaternion = r.q.multiply(Quaternion.FromEulerAngles(x, y, z));
}

function drawsOf(meshes: readonly AbstractMesh[]): number {
  let n = 0;
  for (const m of meshes) if (m.getTotalVertices() > 0) n += Math.max(1, m.subMeshes?.length ?? 1);
  return n;
}

/**
 * Puts a FEL body at an agent's station, under `parent` (the agent's root, which already carries its place and facing).
 * Resolves null when neither copy loads, so the caller leaves the simple figure standing.
 */
export async function buildFelAgentBody(scene: Scene, parent: TransformNode, o: { id: string; kind: FelBodyKind; state: AgentState }): Promise<FelAgentBody | null> {
  const cache = cacheFor(scene);
  const [near, far] = await Promise.all([containerFor(scene, o.kind, 2), containerFor(scene, o.kind, 3)]);
  if (scene.isDisposed || parent.isDisposed() || cache.released) return null;
  if (!near && !far) return null;
  const key = o.id.replace(/[^a-z0-9]+/gi, '_');
  const root = new TransformNode(`${AGENT_MESH}fel_${key}`, scene);
  root.parent = parent;

  const copies: Copy[] = [];
  // ONE DRAW PER BODY: join each copy's parts into one mesh with one atlas, shared by every agent of that body and
  // detail level (the join is made once per container).
  const joins = new Map<Copy, Promise<Joined | null>>();
  const make = (c: AssetContainer | null, lod: FelLod): void => {
    if (!c) return;
    const inst = c.instantiateModelsToScene((n) => `${AGENT_MESH}fel_${key}_l${lod}_${n}`, false, { doNotInstantiate: true });
    const holder = new TransformNode(`${AGENT_MESH}fel_${key}_l${lod}`, scene);
    holder.parent = root;
    for (const rn of inst.rootNodes) rn.parent = holder;
    const meshes = holder.getChildMeshes(false);
    for (const m of meshes) {
      m.isPickable = false;
      // the yard's '__' rule: not a shadow caster, not inked
      m.receiveShadows = false;
    }
    copies.push({ lod, root: holder, meshes, skeleton: inst.skeletons[0] ?? null, draws: drawsOf(meshes) });
  };
  make(near ?? far, near ? 2 : 3);
  make(far ?? near, far ? 3 : 2);
  for (const c of copies) {
    const src = c.lod === 2 ? (near ?? far) : (far ?? near);
    joins.set(c, src ? joinedFor(scene, cache, src, o.kind, c.lod) : Promise.resolve(null));
  }
  await Promise.all([...joins.entries()].map(async ([c, jp]) => {
    const j = await jp;
    if (!j || scene.isDisposed || cache.released) return;
    const mesh = j.mesh.clone(AGENT_MESH + 'fel_' + key + '_l' + c.lod + '_joined', j.mesh.parent, false)!;
    mesh.skeleton = c.skeleton;
    mesh.parent = c.meshes.find((m) => m.getTotalVertices() > 0)?.parent ?? c.root;
    mesh.isPickable = false;
    mesh.setEnabled(true);
    // match the parts' winding: the glTF root's mirror makes the loader flip it
    const src0 = c.meshes.find((m) => m.getTotalVertices() > 0);
    if (src0 instanceof Mesh) mesh.sideOrientation = src0.sideOrientation;
    for (const m of c.meshes) if (m.getTotalVertices() > 0) m.setEnabled(false);
    c.joined = mesh;
    c.draws = 1;
  }));

  // stand the body at its real height: measure the near copy and scale to about 1.8 m if the file is in other units
  const rests = copies.map((c) => restOf(c.skeleton));

  let state: AgentState = o.state;
  let lod: FelLod = copies[0].lod;
  let t = 0;
  let posedOnce = false;
  const phase = phaseOf(o.id);

  const show = (want: FelLod): void => {
    const pick = copies.find((c) => c.lod === want) ?? copies[0];
    for (const c of copies) c.root.setEnabled(c === pick);
    lod = pick.lod;
  };
  show(lod);

  const apply = (): void => {
    const p = poseAt(state, t, phase);
    copies.forEach((c, i) => {
      const sk = c.skeleton;
      if (!sk) return;
      const rest = rests[i];
      turn(rest, 'Spine', p.torsoPitch * 0.4);
      turn(rest, 'Spine1', p.torsoPitch * 0.35);
      turn(rest, 'Spine2', p.torsoPitch * 0.25);
      turn(rest, 'Head', p.headPitch, p.headYaw);
      // arms hang down at rest in these files; a negative arm pitch swings the hand forward to the desk
      // these files rest in a T-pose, arms out sideways: swing them down about the forward axis first, then pitch
      // them toward the desk by the pose's arm angle
      // then swing the arm forward toward the desk by the pose's own arm angle (negative swings forward)
      turn(rest, 'LeftArm', ARM_DOWN - p.armIn * 2.2, 0, p.armL * ARM_FWD);
      turn(rest, 'RightArm', ARM_DOWN + p.armIn * 2.2, 0, -p.armR * ARM_FWD);
      if (state === 'working') {
        // working: the pose's own arm angle swung the arms out BEHIND the body; swing them forward toward the desk instead
        turn(rest, 'LeftArm', ARM_DOWN - p.armIn * 2.2, 0, 1.3);
        turn(rest, 'RightArm', ARM_DOWN + p.armIn * 2.2, 0, -1.3);
        turn(rest, 'LeftForeArm', 0, 1.2, 0);
        turn(rest, 'RightForeArm', 0, -1.2, 0);
      } else {
        const fore = state === 'blocked' ? -0.9 : -0.15;
        turn(rest, 'LeftForeArm', fore);
        turn(rest, 'RightForeArm', fore);
      }
      const hips = rest.get('Hips');
      if (hips) hips.node.position.y = hips.y + p.bob;
    });
    posedOnce = true;
  };
  apply();

  const obs = scene.onBeforeRenderObservable.add(() => {
    if (isFrozen(state) && posedOnce) return;
    const raw = scene.getEngine().getDeltaTime();
    t += raw > 0 ? Math.min(0.1, raw / 1000) : 1 / 60;
    apply();
  });

  return {
    root,
    kind: o.kind,
    get state() { return state; },
    set state(s: AgentState) { if (s !== state) { state = s; posedOnce = false; apply(); } },
    get lod() { return lod; },
    get draws() { return copies.find((c) => c.lod === lod)?.draws ?? 0; },
    updateLod(d: number) { const want = felLodForDistance(d, lod); if (want !== lod) show(want); },
    dispose() {
      scene.onBeforeRenderObservable.remove(obs);
      for (const c of copies) { c.joined?.dispose(false, false); for (const m of c.meshes) m.dispose(); c.skeleton?.dispose(); c.root.dispose(); }
      root.dispose();
    },
  };
}

export { Vector3 };
