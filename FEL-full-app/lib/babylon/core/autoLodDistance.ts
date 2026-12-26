// autoLodDistance — a far body on the phone wears its LOD3's triangles (lane/art-pipeline, art plan phase 2, `perf.autoLod`;
// PLAN-ART-10PHASE "The design" 2 and 3: switch by size on screen, a visibility-level swap with no reload and no pop in the pose).
//
// HOW. Every 0.25 s, the body's height on screen (its standing height projected through the active camera, as a share of the render
// height). Below FAR_ENTER the body is far; it comes back above FAR_EXIT (autoLod.ts). The first time a body goes far, its LOD3 file
// is loaded once per scene (`<id>.lod3.glb`, beside the body) and its maps are released at once: only its GEOMETRY is used. Each part
// of the body whose name matches a LOD3 part takes the LOD3 geometry (and, where it has morph targets, the LOD3 morph targets with
// the part's own weights); everything else about the part stays: its skeleton (the LOD3 skin is the same joints in the same order,
// which scripts/art-lod-tests.ts holds), its material (so a tint, a fit or the skin shading is the same colour at the switch), its
// lists and observers. Coming back, the part's own geometry and morph targets go back. A part LOD3 has no match for (the eyes) keeps
// its own.
//
// bodyMerge sees a part's geometry change and puts the parts back that frame, then merges the new geometry once it holds still
// (its own rule), so the two compose without either knowing the other.
//
// Only opponents on the phone tier with the knob on and a built set; null otherwise (CharacterLibrary.spawn). In the hoops modes no
// body gets that small (the farthest rival on a 3v3 phone frame stands at ~8 % of the screen's height), so this costs them one
// projection per body every 0.25 s and nothing else.
import { Matrix, SceneLoader, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, AssetContainer, Geometry, Mesh, MorphTargetManager, Nullable, Observer, Scene, TransformNode } from '@babylonjs/core';
import { FAR_ENTER, autoLodOn, hasLodSet, isFar } from './autoLod';
import { lodUrl } from './lodSpec';
import { faceFarLodUrl, faceLodSetOf } from './faceMorphSwitch';
import { withoutFabric } from './clothingFabricSwitch';
import { withoutAnatomicalSculpt } from './anatomicalSculptSwitch';

/** A standing body's height, metres, for the size-on-screen measure (the kit body's Head top is ~1.8 m at scale 1). */
export const BODY_HEIGHT_M = 1.8;
/** How often a body's size on screen is measured, ms. */
export const LOD_CHECK_MS = 250;

export interface AutoLodFarHandle {
  /** Whether the body wears its LOD3 geometry now. */
  readonly far: boolean;
  /** How many times it switched (for the rig). */
  readonly switches: number;
  /** The rig's hook (scripts/probes/art-pipeline/shots.mts): wear LOD3 (true) or the body's own geometry (false) whatever the size
   *  on screen, or go back to measuring (null). Resolves once the geometry is on. */
  force(far: boolean | null): Promise<void>;
  dispose(): void;
}

/** The suffix instantiateModelsToScene adds to every name (CharacterLibrary: `${n}_c${counter}`). */
const SPAWN_SUFFIX = /_c\d+$/;
export function partKey(name: string): string { return name.replace(SPAWN_SUFFIX, ''); }

/** Pure: the body's height on screen as a share of the render height, from its feet and head projected (y down, pixels). */
export function heightShare(feetY: number, headY: number, renderHeight: number): number {
  return renderHeight > 0 ? Math.abs(feetY - headY) / renderHeight : 1;
}

const lod3Containers = new WeakMap<Scene, Map<string, Promise<AssetContainer>>>();
function lod3For(scene: Scene, url: string): Promise<AssetContainer> {
  let m = lod3Containers.get(scene);
  if (!m) { m = new Map(); lod3Containers.set(scene, m); scene.onDisposeObservable.addOnce(() => { for (const p of m!.values()) void p.then((c) => c.dispose(), () => undefined); m!.clear(); }); }
  let p = m.get(url);
  if (!p) {
    const i = url.lastIndexOf('/');
    p = SceneLoader.LoadAssetContainerAsync(url.slice(0, i + 1), url.slice(i + 1), scene).then((c) => {
      for (const t of c.textures.slice()) t.dispose();   // geometry only: the body keeps its own materials and maps
      return c;
    });
    p.catch(() => m!.delete(url));
    m.set(url, p);
  }
  return p;
}

interface PartSwap { part: Mesh; own: Geometry; ownMorph: Nullable<MorphTargetManager>; lod: Geometry; lodMorph: Nullable<MorphTargetManager> }

function swapsFor(meshes: AbstractMesh[], container: AssetContainer): PartSwap[] {
  const byKey = new Map<string, Mesh>();
  for (const m of container.meshes) { const g = (m as Mesh).geometry; if (g) byKey.set(m.name, m as Mesh); }
  const out: PartSwap[] = [];
  for (const am of meshes) {
    const part = am as Mesh; const own = part.geometry; if (!own) continue;
    const lodMesh = byKey.get(partKey(part.name)); const lod = lodMesh?.geometry; if (!lodMesh || !lod) continue;
    const ownMorph = part.morphTargetManager ?? null; const lodMorph = lodMesh.morphTargetManager ?? null;
    // a part whose morph targets do not line up keeps its own geometry (the guard holds them by name; this is the belt)
    if ((ownMorph?.numTargets ?? 0) !== (lodMorph?.numTargets ?? 0)) continue;
    out.push({ part, own, ownMorph, lod, lodMorph });
  }
  return out;
}

function wear(swaps: PartSwap[], far: boolean): void {
  for (const s of swaps) {
    if (s.part.isDisposed()) continue;
    const want = far ? s.lod : s.own;
    if (s.part.geometry !== want) want.applyToMesh(s.part);
    const morph = far ? s.lodMorph : s.ownMorph;
    if (morph && s.part.morphTargetManager !== morph) {
      const from = s.part.morphTargetManager;
      if (from) for (let k = 0; k < Math.min(from.numTargets, morph.numTargets); k++) morph.getTarget(k).influence = from.getTarget(k).influence;
      s.part.morphTargetManager = morph;
    }
  }
}

/** Every live handle of a scene, on `scene.metadata.felAutoLod` for the rig (no game code reads it). */
function rigList(scene: Scene): AutoLodFarHandle[] {
  const md = (scene.metadata ??= {}) as { felAutoLod?: AutoLodFarHandle[] };
  return (md.felAutoLod ??= []);
}

export function mountAutoLodDistance(scene: Scene, root: TransformNode, meshes: AbstractMesh[], sourceUrl: string, tier: string): AutoLodFarHandle | null {
  // Quality Phase 2 face morphs r2: a kit face-morph copy keeps its kit's LOD set, and its far LOD is that set's LOD3 face copy.
  const withoutSculpt = withoutAnatomicalSculpt(sourceUrl);
  const plainSource = withoutFabric(withoutSculpt);
  const fabric = plainSource !== withoutSculpt;
  const faceSet = faceLodSetOf(sourceUrl);
  const setUrl = faceSet ?? plainSource;
  if (!autoLodOn(tier, (scene.metadata as { felModeId?: string } | null)?.felModeId ?? null) || !hasLodSet(setUrl)) return null;   // models-p: + the mode (perf.autoLodRows)
  const farUrl = faceSet ? faceFarLodUrl(sourceUrl)! : lodUrl(plainSource, 3);
  const url = fabric && !faceSet ? farUrl.replace(/\.glb$/, '.fabric.glb') : farUrl;
  let far = false, switches = 0, acc = 0, disposed = false;
  let swaps: PartSwap[] | null = null; let loading: Promise<void> | null = null;
  const vp = Matrix.Identity(); const a = new Vector3(), b = new Vector3(), pa = new Vector3(), pb = new Vector3();
  const measure = (): number => {
    const cam = scene.activeCamera; if (!cam) return 1;
    const eng = scene.getEngine(); const w = eng.getRenderWidth(), h = eng.getRenderHeight();
    root.computeWorldMatrix(true);
    a.copyFrom(root.getAbsolutePosition()); b.copyFrom(a); b.y += BODY_HEIGHT_M * Math.abs(root.scaling.y || 1);
    cam.getViewMatrix().multiplyToRef(cam.getProjectionMatrix(), vp);
    const viewport = cam.viewport.toGlobal(w, h);
    Vector3.ProjectToRef(a, Matrix.IdentityReadOnly, vp, viewport, pa); Vector3.ProjectToRef(b, Matrix.IdentityReadOnly, vp, viewport, pb);
    return heightShare(pa.y, pb.y, h);
  };
  let forced: boolean | null = null;
  const set = (now: boolean): Promise<void> => {
    if (now !== far) { far = now; switches++; }
    if (swaps) { wear(swaps, far); return Promise.resolve(); }
    if (far && !loading) {
      loading = lod3For(scene, url).then((c) => { if (disposed) return; swaps = swapsFor(meshes, c); wear(swaps, far); },
        (e) => { console.warn(`[FEL-LOD] ${url} did not load; the body keeps its own geometry: ${String((e as Error)?.message ?? e).slice(0, 120)}`); });
    }
    return loading ?? Promise.resolve();
  };
  const obs: Nullable<Observer<Scene>> = scene.onBeforeRenderObservable.add(() => {
    acc += scene.getEngine().getDeltaTime(); if (acc < LOD_CHECK_MS) return; acc = 0;
    if (forced !== null || !root.isEnabled()) return;
    const now = isFar(measure(), far);
    if (now !== far) void set(now);
  });
  const handle: AutoLodFarHandle = {
    get far() { return far; },
    get switches() { return switches; },
    force(v) { forced = v; return set(v ?? isFar(measure(), far)); },
    dispose() {
      disposed = true; scene.onBeforeRenderObservable.remove(obs);
      if (swaps && far) wear(swaps, false);
      const list = rigList(scene); const i = list.indexOf(handle); if (i >= 0) list.splice(i, 1);
    },
  };
  rigList(scene).push(handle);
  return handle;
}

/** For the tests: the share below which a body is far (re-exported so a test reads one number). */
export const FAR_SHARE = FAR_ENTER;
