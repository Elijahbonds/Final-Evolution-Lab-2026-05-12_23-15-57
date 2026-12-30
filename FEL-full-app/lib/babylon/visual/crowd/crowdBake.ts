// crowdBake — the five crowd bodies, baked once into vertex-animation textures (w3-crowds, A9.9).
//
// `public/models/crowd/*.glb` are five Meshy spectators on the 22-joint FEL rig, unused until now. They share ONE texture
// set (byte-identical images — the five figures were cut from one sheet), and only the base colour carries anything: the
// emissive map is black and the normal map is flat. So: the first body loads with its material, keeps its base colour and
// drops the other three maps; the other four load with no materials at all and wear the first one's. One material, one
// 1024² texture (5 MB with mips), for the whole crowd.
//
// THE BAKE. For each body, each crowd clip (crowdClips.ts) is built on the live skeleton, sampled at CROWD_FPS by evaluating
// its animations directly (no scene.render(): Babylon's VertexAnimationBaker renders the whole scene once per frame) and
// the bone matrices of every row written into a float texture (crowdVat.layoutClips: each clip behind a pad row). The
// clip is then thrown away. A fan is a thin instance of the body's mesh; the shader reads its pose from that texture.
//
// THE LIVE SKELETON IS FOLDED AWAY after the bake (its hips scaled to zero). The main pass, the depth renderer, the outline
// and the effect layers all draw these meshes through the baked texture; Babylon's geometry-buffer renderer (the SSAO's
// G-buffer) does NOT know baked animation and skins with the live bones instead — a crowd frozen in its T-pose bind, darkening
// the stands with ambient occlusion from arms nobody can see. With the bones folded to a point that pass draws nothing.
//
// Cached per scene (`scene.metadata.felCrowdBake`): every crowd in a scene shares the bake, and it dies with the scene.

import { BakedVertexAnimationManager, Constants, LoadAssetContainerAsync, Matrix, RawTexture, Texture, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, AnimationGroup, AssetContainer, Material, Mesh, PBRMaterial, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { gateContainerRig } from '../../anim/rigNormalize';
import { boneNode } from '../../anim/boneLookup';
import { buildCrowdClip, seatDropFor, seatTuningFor, type SeatTuning } from './crowdClips';
import { CROWD_FRONT_KEYS, CROWD_FRONT_URLS, crowdBackBodyUrls, forgeFrontOn } from './crowdFront';
import { phoneFullBodiesOn } from '../../core/clothingFabricSwitch';
import { anatomicalSculptLoadUrl, anatomicalSculptOn } from '../../core/anatomicalSculptSwitch';
import { createMuscleDeformationDriver } from '../../core/muscleDeformation';
import { movesLocked } from '../../core/cleanRiggingSwitch';
import { muscleDeformationOn } from '../../core/muscleDeformationSwitch';
import { FRONT_CHEER_SLOT, FRONT_CHEER_URLS, frontClipSpecs, frontLayout, loadFrontCheer, type FrontCheer } from './crowdFrontClips';
import { frontSetLayout, frontSetSpecs, loadFrontSet } from './crowdFrontSet';
import { CLOCK_T0, CROWD_CLIPS, CROWD_FPS, layoutClips, type ClipRange, type CrowdClipName, type CrowdClipSpec } from './crowdVat';

/** The five bodies, in the order a seat's `body` index picks them. */
export const CROWD_BODY_URLS = ['scout', 'marlow', 'dodge', 'pike', 'bramble'].map((n) => `/models/crowd/${n}.glb`);

export interface CrowdBody {
  /** The skinned mesh (disabled): every block of fans is a clone of it, sharing its geometry. */
  mesh: Mesh;
  manager: BakedVertexAnimationManager;
  /** The mesh's world matrix as loaded (the glTF root's handedness flip included) and its inverse. */
  w0: Matrix;
  w0inv: Matrix;
  /** VENUE-SMOOTH-1: a forge part keeps its own material (the Meshy bodies all share the bake's one). */
  material?: Material | null;
}

/** VENUE-SMOOTH-1: a forge rival on the front row — every skinned part of it, each its own block, all on its one skeleton's VAT. */
export interface CrowdFrontBody {
  parts: CrowdBody[];
  /** CROWD-FORGE-IDLE-1 v4: this body's own ranges when its v4 cheer is baked in (its `stand_cheer` is the 4 s loop, so every range after it
   *  moves). Absent: the bake's shared `ranges`, exactly as before. */
  ranges?: Record<CrowdClipName, ClipRange>;
}

export interface CrowdBake {
  bodies: CrowdBody[];
  /** VENUE-SMOOTH-1: the front row's forge bodies (empty when they would not load: the Meshy bodies then fill every row). */
  front: CrowdFrontBody[];
  material: PBRMaterial;
  ranges: Record<CrowdClipName, ClipRange>;
  rows: number;
  /** Set every body's VAT clock (seconds since the crowd started; CLOCK_T0 is added here). */
  setClock(t: number): void;
  dispose(): void;
}

interface Md { felCrowdBake?: Promise<CrowdBake | null> }

/** The scene's bake, built on first ask. Null when the device cannot (no float textures) or a body would not load.
 *  lane/watchers: `maxBodies` bakes only the first that many bodies (the court watchers wear no more than there are watchers);
 *  absent, all five as before. The first ask sets it: the bake is the scene's. */
export function crowdBake(scene: Scene, maxBodies?: number): Promise<CrowdBake | null> {
  const md = (scene.metadata ??= {}) as Md;
  if (!md.felCrowdBake) {
    md.felCrowdBake = buildBake(scene, maxBodies).catch((e) => { console.warn('[FEL-CROWD] bake failed', (e as Error)?.message ?? e); return null; });
    scene.onDisposeObservable.addOnce(() => { void md.felCrowdBake?.then((b) => b?.dispose()); delete md.felCrowdBake; });
  }
  return md.felCrowdBake;
}

/** A float texture is the bake's only hard requirement (WebGL2 always has it). */
export function canBake(scene: Scene): boolean {
  const caps = scene.getEngine().getCaps() as { textureFloat?: boolean };
  return !!caps.textureFloat;
}

async function buildBake(scene: Scene, maxBodies?: number): Promise<CrowdBake | null> {
  if (!canBake(scene)) return null;
  const containers: AssetContainer[] = [];
  // lane/art-on (ui.phoneFullBodies 0): the sculpted figures are about 1 MB more each to download, and nobody sees it from a phone's stands
  const sculpt = !movesLocked(scene) && (phoneFullBodiesOn() || (scene.metadata as { felTier?: string } | null)?.felTier !== 'mobile');
  try {
    const backUrls = crowdBackBodyUrls(CROWD_BODY_URLS);   // DEMO-MODELS-1: the back-row hook (the Meshy five until forge ones land)
    const limit = maxBodies !== undefined && Number.isFinite(maxBodies) ? Math.max(1, Math.floor(maxBodies)) : Infinity;   // lane/watchers
    for (let i = 0; i < backUrls.length; i++) {
      const url = backUrls[i];
      if (i >= limit) break;   // lane/watchers: only the bodies the watchers wear
      // eslint-disable-next-line no-await-in-loop
      const c = await LoadAssetContainerAsync(sculpt ? anatomicalSculptLoadUrl(url) : url, scene, { pluginOptions: { gltf: { skipMaterials: i > 0 } } });
      gateContainerRig(c, url);
      // '__' before the meshes reach the scene: never registered as shadow casters (crowdStands.CROWD_MESH)
      for (const m of c.meshes) m.name = `__crowd_body_${i}_${m.name}`;
      containers.push(c);
      if (scene.isDisposed) throw new Error('scene disposed during the crowd load');
    }
  } catch (e) {
    for (const c of containers) c.dispose();
    throw e;
  }
  const { ranges, rows } = layoutClips();
  let material: PBRMaterial | null = null;
  const bodies: CrowdBody[] = [];
  for (const c of containers) {
    // one body a frame: the bake is a few thousand skeleton evaluations, spread so no single frame carries it
    // eslint-disable-next-line no-await-in-loop
    if (bodies.length) await new Promise<void>((r) => { const o = scene.onAfterRenderObservable.addOnce(() => r()); scene.onDisposeObservable.addOnce(() => { scene.onAfterRenderObservable.remove(o); r(); }); });
    if (scene.isDisposed) break;
    c.addAllToScene();
    const mesh = c.meshes.find((m) => !!m.skeleton) as Mesh | undefined;
    const sk = c.skeletons[0];
    if (!mesh || !sk) continue;
    if (!material) material = adoptMaterial(mesh.material as PBRMaterial | null, sculpt);
    const data = bakeBody(scene, sk, mesh, ranges, rows);
    const tex = RawTexture.CreateRGBATexture(data, (sk.bones.length + 1) * 4, rows, scene, false, false, Texture.NEAREST_NEAREST, Constants.TEXTURETYPE_FLOAT);
    tex.name = `crowd_vat_${bodies.length}`;
    const manager = new BakedVertexAnimationManager(scene);
    manager.texture = tex;
    manager.time = CLOCK_T0;
    mesh.bakedVertexAnimationManager = manager;
    foldSkeleton(sk);
    const w0 = mesh.computeWorldMatrix(true).clone();
    mesh.setEnabled(false);
    mesh.isPickable = false;
    bodies.push({ mesh, manager, w0, w0inv: w0.clone().invert() });
  }
  if (!material || bodies.length === 0) {
    for (const c of containers) c.dispose();
    return null;
  }
  for (const b of bodies) b.mesh.material = material;
  const frontBake = !forgeFrontOn() ? null : await bakeFront(scene, ranges, rows).catch((e) => { console.warn('[FEL-CROWD] front row bake failed', (e as Error)?.message ?? e); return null; });
  const front = frontBake?.front ?? [];
  // the four material-less bodies came in with no material, the first one's other maps are gone: nothing else to drop
  return {
    bodies, front, material, ranges, rows,
    setClock(t: number) { for (const b of bodies) b.manager.time = CLOCK_T0 + t; for (const m of frontBake?.managers ?? []) m.time = CLOCK_T0 + t; },
    dispose() {
      for (const b of bodies) { b.manager.texture?.dispose(); b.manager.dispose(); }
      frontBake?.dispose();
      material?.dispose(true, true);
      for (const c of containers) c.dispose();
    },
  };
}

/** VENUE-SMOOTH-1: bake the forge front-row bodies. A forge rival is several skinned parts on one skeleton; parts with the same
 *  load transform share one VAT (the bake reads the mesh only for that transform). Materials load: each part keeps its own. */
async function bakeFront(scene: Scene, ranges: Record<CrowdClipName, ClipRange>, rows: number): Promise<{ front: CrowdFrontBody[]; managers: BakedVertexAnimationManager[]; dispose(): void }> {
  const containers: AssetContainer[] = [], managers: BakedVertexAnimationManager[] = [], front: CrowdFrontBody[] = [], cheers: FrontCheer[] = [];
  const dispose = (): void => { for (const m of managers) { m.texture?.dispose(); m.dispose(); } for (const c of containers) c.dispose(); for (const h of cheers) h.dispose(); };
  try {
    for (let i = 0; i < CROWD_FRONT_URLS.length; i++) {
      // eslint-disable-next-line no-await-in-loop
      await new Promise<void>((r) => { const o = scene.onAfterRenderObservable.addOnce(() => r()); scene.onDisposeObservable.addOnce(() => { scene.onAfterRenderObservable.remove(o); r(); }); });
      if (scene.isDisposed) break;
      const url = CROWD_FRONT_URLS[i];
      // eslint-disable-next-line no-await-in-loop
      const c = await LoadAssetContainerAsync(url, scene);
      gateContainerRig(c, url);
      for (const m of c.meshes) m.name = `__crowd_front_${i}_${m.name}`;
      containers.push(c);
      if (scene.isDisposed) throw new Error('scene disposed during the crowd load');
      c.addAllToScene();
      const sk = c.skeletons[0];
      // CROWD-FORGE-IDLE-1 v4: this body's own cheer, when one is delivered; a failed load leaves the body on the shared clips
      let cheer: FrontCheer | null = null;
      const cheerUrl = FRONT_CHEER_URLS[i];
      if (cheerUrl) {
        // eslint-disable-next-line no-await-in-loop
        cheer = await loadFrontCheer(scene, cheerUrl, sk).catch((e) => { console.warn('[FEL-CROWD] front cheer clip failed', cheerUrl, (e as Error)?.message ?? e); return null; });
        if (cheer) cheers.push(cheer);
        if (scene.isDisposed) throw new Error('scene disposed during the crowd load');
      }
      // CROWD-FORGE-IDLE-1 v4 set: its idle, clap, seated idle and seated clap (a clip that fails to load leaves that slot on the shared clip)
      const set = await loadFrontSet(scene, CROWD_FRONT_KEYS[i], sk);
      const slots = [...(cheer ? [FRONT_CHEER_SLOT] : []), ...set.slots];
      const own = set.slots.length ? frontSetLayout(slots) : cheer ? frontLayout() : null;
      const seatDrop = seatDropFor(CROWD_FRONT_KEYS[i]);   // this body's own hips drop (the shared seated clips are baked with it)
      const seatTune = seatTuningFor(CROWD_FRONT_KEYS[i]);   // …and with its leg and foot keys (SEATDROP-SPEC): the shared clips meet v4's seated clips with no foot step
      const skinned = c.meshes.filter((m) => !!m.skeleton && m.getTotalVertices() > 0) as Mesh[];
      skinned.sort((a, b) => b.getTotalVertices() - a.getTotalVertices());
      const baked: { w0: Matrix; manager: BakedVertexAnimationManager }[] = [];
      const parts: CrowdBody[] = [];
      for (const mesh of skinned) {
        const w0 = mesh.computeWorldMatrix(true).clone();
        let manager = baked.find((b) => b.w0.equalsWithEpsilon(w0, 1e-6))?.manager;
        if (!manager) {
          const data = own
            ? bakeBody(scene, sk, mesh, own.ranges, own.rows, { clip: cheer ? FRONT_CHEER_SLOT : undefined, specs: set.slots.length ? frontSetSpecs(slots) : frontClipSpecs(), pose: cheer ? (t) => cheer!.pose(t) : undefined, also: set.poses, seatDrop, seatTune })
            : bakeBody(scene, sk, mesh, ranges, rows, { specs: CROWD_CLIPS, seatDrop, seatTune });
          const tex = RawTexture.CreateRGBATexture(data, (sk.bones.length + 1) * 4, own ? own.rows : rows, scene, false, false, Texture.NEAREST_NEAREST, Constants.TEXTURETYPE_FLOAT);
          tex.name = `crowd_front_vat_${i}_${baked.length}`;
          manager = new BakedVertexAnimationManager(scene);
          manager.texture = tex; manager.time = CLOCK_T0;
          baked.push({ w0, manager }); managers.push(manager);
        }
        mesh.bakedVertexAnimationManager = manager;
        parts.push({ mesh, manager, w0, w0inv: w0.clone().invert(), material: mesh.material });
      }
      set.dispose();   // its poses were sampled into the VAT above
      foldSkeleton(sk);
      for (const m of c.meshes) { m.setEnabled(false); m.isPickable = false; }
      if (parts.length) front.push(own ? { parts, ranges: own.ranges } : { parts });
    }
  } catch (e) { dispose(); throw e; }
  return { front, managers, dispose };
}

/** The shared look: the base colour only (the emissive map is black, the normal map flat, the metal-rough map unused). */
function adoptMaterial(mat: PBRMaterial | null, sculpted: boolean): PBRMaterial | null {
  if (!mat) return null;
  mat.name = 'crowd_body_mat';
  // (the plain figures' normal map is flat: a phone and a locked mode kept it for nothing, 2 MB and a look-up a pixel, while the sculpt was on for computers)
  const dropKeys = sculpted && anatomicalSculptOn()
    ? (['emissiveTexture', 'metallicTexture'] as const)
    : (['emissiveTexture', 'bumpTexture', 'metallicTexture'] as const);
  for (const k of dropKeys) {
    const t = (mat as unknown as Record<string, Texture | null>)[k];
    if (t) { t.dispose(); (mat as unknown as Record<string, Texture | null>)[k] = null; }
  }
  mat.emissiveColor.set(0, 0, 0);
  mat.metallic = 0;
  mat.roughness = 0.85;
  return mat;
}

/** CROWD-FORGE-IDLE-1 v4: one clip of a body baked from an authored pose function (a per-body GLB clip) instead of crowdClips'. */
export interface BakeOverride {
  clip?: CrowdClipName;
  /** The clip list `ranges` was laid out from (an overridden clip's length differs from CROWD_CLIPS'). */
  specs: readonly CrowdClipSpec[];
  /** Pose the live skeleton at `t` seconds into `clip`. */
  pose?(t: number): void;
  /** More overridden clips (the v4 set's idle, clap, seated idle and seated clap), each a pose function by slot. */
  also?: Partial<Record<CrowdClipName, (t: number) => void>>;
  /** How far the shared seated clips drop the hips (m); absent: SEAT_DROP. A forge front-row body passes its own (crowdClips.seatDropFor). */
  seatDrop?: number;
  /** A forge front-row body's seat tuning (crowdClips.seatTuningFor): its drop, and its leg and foot keys for the seated and perch keys. Absent: the old legs. */
  seatTune?: SeatTuning;
}

/** Sample every crowd clip on this skeleton into a (bones + 1) × 16 floats-per-row buffer. */
export function bakeBody(scene: Scene, sk: Skeleton, mesh: AbstractMesh, ranges: Record<CrowdClipName, ClipRange>, rows: number, over?: BakeOverride): Float32Array {
  const stride = (sk.bones.length + 1) * 16;
  const data = new Float32Array(stride * rows);
  const deform = muscleDeformationOn() ? createMuscleDeformationDriver(sk, [mesh]) : null;
  const nodes = sk.bones.map((b) => b.getTransformNode()).filter((n): n is TransformNode => !!n);
  const bind = nodes.map((n) => ({ n, p: n.position.clone(), q: n.rotationQuaternion?.clone() ?? null, r: n.rotation.clone(), s: over || deform ? n.scaling.clone() : null }));
  const restore = (): void => { for (const b of bind) { b.n.position.copyFrom(b.p); if (b.q) b.n.rotationQuaternion = b.q.clone(); else b.n.rotation.copyFrom(b.r); if (b.s) b.n.scaling.copyFrom(b.s); } };
  for (const spec of over?.specs ?? CROWD_CLIPS) {
    const r = ranges[spec.name];
    restore();
    const own = over && over.clip === spec.name && over.pose ? over.pose : over?.also?.[spec.name] ?? null;
    const group = own ? null : buildCrowdClip(scene, sk, spec.name, spec.seconds, over?.seatDrop, over?.seatTune);
    for (let i = 0; i < r.frames; i++) {
      if (own) own(i / CROWD_FPS);
      else if (group) poseAt(group, i / CROWD_FPS);
      deform?.step();
      const m = sk.getTransformMatrices(markDirty(sk, mesh));
      data.set(m.subarray(0, stride), (r.start + 1 + i) * stride);
      if (i === 0) data.set(m.subarray(0, stride), r.start * stride);   // the pad row: a copy of the first pose
    }
    group?.dispose();
  }
  restore();
  return data;
}

/** Write a clip's pose at `t` seconds onto its targets, the way the animation would at that frame. */
function poseAt(group: AnimationGroup, t: number): void {
  for (const ta of group.targetedAnimations) {
    const a = ta.animation;
    const v = a.evaluate(t * a.framePerSecond);
    const target = ta.target as Record<string, unknown>;
    target[a.targetProperty] = (v as { clone?: () => unknown })?.clone ? (v as { clone: () => unknown }).clone() : v;
  }
}

function markDirty(sk: Skeleton, mesh: AbstractMesh): AbstractMesh {
  // prepare(true) copies each linked node's TRS onto its bone and recomputes the matrices now (not at the next render)
  (sk as unknown as { _markAsDirty(): void })._markAsDirty();
  sk.prepare(true);
  return mesh;
}

/** After the bake: the live bones collapse to a point, so a pass that skins with them (the SSAO's G-buffer) draws nothing. */
function foldSkeleton(sk: Skeleton): void {
  const hips = boneNode(sk, 'Hips');   // the prefix-tolerant lookup (GATE 0: no exact-match bone finds)
  if (hips) hips.scaling = new Vector3(0, 0, 0);
  (sk as unknown as { _markAsDirty(): void })._markAsDirty();
}
