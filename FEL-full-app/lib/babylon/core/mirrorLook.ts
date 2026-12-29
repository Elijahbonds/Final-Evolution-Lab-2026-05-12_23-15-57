// mirrorLook — the player's own body, standing in a scene a second time (lane/models-q, 2026-12-23; docs/STORY-PROPOSALS-2026-12.md
// §3.1 beat 13: Chapter 2's shadow rival "wears your look, drained of colour").
//
// A second spawn of the player's file SHARES its materials with the first (AssetContainer.instantiateModelsToScene clones meshes, not
// materials), and a spawn writes on them: the skin shading darkens the shoes (`albedoColor.scale(0.82)`, once per spawn), the identity
// clones what it tints but not the rest. So a mirror spawn (CharacterLibrary `SpawnOpts.playerLook`) gets its own copy of every material
// before anything touches one (`ownMaterials`), and nothing it does can reach the player's.
//
// DRAINED (`drainLook`): the body's drawn colour taken to its own grey in the shader, last thing in the fragment. A colour multiplied
// down (what the tinted roster body had) cannot do it here: the kit's skin, eyes and hair carry their colour in their MAPS. No draw, no
// pass, no texture is added; the materials stay the body's own, so the body merge keeps its groups. What a scene shares between bodies
// (the code-built hair's one material) is copied for this body first. Parts that land later (the eyes and the face mount on the first
// frame) are drained as they arrive.
import { Color3, MaterialPluginBase, MultiMaterial, RegisterClass, ShaderLanguage } from '@babylonjs/core';
import type { AbstractEngine, AbstractMesh, BaseTexture, Material, Nullable, Observer, Scene, SubMesh, TransformNode, UniformBuffer } from '@babylonjs/core';

/** The drained grey's brightness against the colour's own (the tinted rival's number, AdventureMode's drainColour before this). */
export const DRAIN_DIM = 0.8;
/** Frames between looks for a part that landed after the drain (a loop over the body's own meshes; no allocation past the list). */
export const DRAIN_CHECK_EVERY = 10;

/** The texture slots a copy shares with its source (a deep copy of a map made in memory comes out blank: playerIdentity.cloneForTint). */
const SLOTS = ['albedoTexture', 'diffuseTexture', 'bumpTexture', 'metallicTexture', 'ambientTexture', 'emissiveTexture', 'opacityTexture',
  'reflectivityTexture', 'reflectionTexture', 'lightmapTexture', 'microSurfaceTexture', 'specularTexture'] as const;

/** A copy of a material that shares its maps. Null when it cannot be cloned. */
function copyOf(src: Material): Material | null {
  const c = src.clone(src.name); if (!c) return null;
  const s = src as unknown as Record<string, Nullable<BaseTexture>>, d = c as unknown as Record<string, Nullable<BaseTexture>>;
  for (const k of SLOTS) { const t = s[k]; if (!t || d[k] === t) continue; d[k]?.dispose(); d[k] = t; }
  c.metadata = src.metadata ? { ...src.metadata } : src.metadata;   // a flag set on the copy (felShaded, felSkin) is the copy's
  return c;
}
/** Dispose what a copy made for this body, and nothing it shares. */
function dropWith(root: TransformNode, made: Material[]): void {
  root.onDisposeObservable.addOnce(() => { for (const m of made) { try { m.dispose(false, false); } catch { /* gone with the scene */ } } });
}

/** Give a freshly instantiated body its own copy of every material it wears. Call before anything writes on one. Returns the copies. */
export function ownMaterials(root: TransformNode, meshes: readonly AbstractMesh[]): Material[] {
  const bySource = new Map<Material, Material>(); const made: Material[] = [];
  for (const m of meshes) {
    const src = m.material; if (!src || src instanceof MultiMaterial) continue;   // a GLB part never wears one
    let c = bySource.get(src);
    if (!c) { const k = copyOf(src); if (!k) continue; c = k; bySource.set(src, c); made.push(c); }
    m.material = c;
  }
  dropWith(root, made);
  return made;
}

const PLUGIN = 'FELDrainedLook';
export class DrainedLookPlugin extends MaterialPluginBase {
  dim = DRAIN_DIM;
  private on = false;
  /** Priority 900: after every other plugin that writes the final colour. */
  constructor(material: Material) { super(material, PLUGIN, 900, { FEL_DRAINED: false }); }
  get isEnabled(): boolean { return this.on; }
  set isEnabled(v: boolean) { if (this.on === v) return; this.on = v; this.markAllDefinesAsDirty(); this._enable(v); }
  getClassName(): string { return 'DrainedLookPlugin'; }
  isCompatible(): boolean { return true; }
  prepareDefines(defines: Record<string, unknown>): void { defines.FEL_DRAINED = this.on; }
  getUniforms(shaderLanguage?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; fragment: string } {
    const ubo = [{ name: 'felDrainDim', size: 1, type: 'float' }];
    return { ubo, fragment: shaderLanguage === ShaderLanguage.WGSL ? '' : '\n#ifdef FEL_DRAINED\nuniform float felDrainDim;\n#endif\n' };
  }
  getCustomCode(shaderType: string, shaderLanguage?: ShaderLanguage): Nullable<Record<string, string>> {
    if (shaderType !== 'fragment' || shaderLanguage === ShaderLanguage.WGSL) return null;
    const out = this._material.getClassName() === 'StandardMaterial' ? 'color' : 'finalColor';
    return { CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: `\n#ifdef FEL_DRAINED\n${out}.rgb = vec3(dot(${out}.rgb, vec3(0.2126, 0.7152, 0.0722)) * felDrainDim);\n#endif\n` };
  }
  bindForSubMesh(ubo: UniformBuffer, _scene: Scene, _engine: AbstractEngine, _subMesh: SubMesh): void {
    if (this.on) ubo.updateFloat('felDrainDim', this.dim);
  }
}
// a material carrying the plugin may be cloned later (the eyes' own clone): Babylon rebuilds a clone's plugins by class name
RegisterClass('BABYLON.DrainedLookPlugin', DrainedLookPlugin);

type Tinted = Material & { albedoColor?: Color3; diffuseColor?: Color3 };
/** WebGPU (WGSL) has no code here: the colour multiplying the maps goes to grey instead (the maps keep theirs). */
function greyColour(m: Tinted): void {
  const c = m.albedoColor ?? m.diffuseColor; if (!c) return;
  const g = (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) * DRAIN_DIM; c.set(g, g, g);
}
/** Is this material drained? (The rig and the tests.) */
export function isDrained(m: Material | null | undefined): boolean {
  return !!(m?.pluginManager?.getPlugin(PLUGIN) as DrainedLookPlugin | null | undefined)?.isEnabled;
}

export interface DrainHandle { /** materials drained so far, and how many of them were copied from a shared one */ readonly stats: { drained: number; copied: number }; dispose(): void }
interface ShadowGen { getShadowMap(): { renderList: Nullable<AbstractMesh[]> } | null; removeShadowCaster(m: AbstractMesh, includeDescendants?: boolean): unknown }
export interface DrainOpts {
  /** The sun's shadow generator: the body is held out of its map (a shadow casts no shadow, and costs a phone's map nothing). Held, not
   *  taken out once: the light rig judges a new mesh on the frame AFTER it lands, and the body merge adds the joined mesh later. */
  shadows?: () => ShadowGen | null;
}

/** Drain a body to its own grey, for as long as it stands. A material anything outside `root` wears, or that the scene keeps one of for
 *  every body (the code-built hair's), is copied for this body first; the body's own are drained where they are (no swap, so the body
 *  merge has nothing to undo). */
export function drainLook(scene: Scene, root: TransformNode, opts: DrainOpts = {}): DrainHandle {
  const mine = new WeakSet<Material>(); const copies = new Map<Material, Material>(); const made: Material[] = [];
  const stats = { drained: 0, copied: 0 };
  const shared = (mat: Material): boolean => (mat.metadata as { felHair?: boolean } | null)?.felHair === true
    || scene.meshes.some((o) => !o.isDescendantOf(root) && (o.material === mat || (o.material instanceof MultiMaterial && o.material.subMaterials.includes(mat))));
  const pass = (): void => {
    const gen = opts.shadows?.() ?? null; const casters = gen?.getShadowMap()?.renderList ?? null;
    for (const m of root.getChildMeshes(false)) {
      if (gen && casters && casters.indexOf(m) >= 0) gen.removeShadowCaster(m, false);
      // the light rig reads "court" in a pair of shorts' name and makes them catch shadows like a floor; that one difference kept them out
      // of the body's joined mesh (bodyMerge groupKeyOf), a ninth skinned mesh on a phone where the row allows eight
      if (gen && m.receiveShadows) m.receiveShadows = false;
      const cur = m.material; if (!cur || cur instanceof MultiMaterial || mine.has(cur)) continue;   // a merged body's MultiMaterial holds the parts' own
      let mat = copies.get(cur) ?? cur;
      if (mat === cur && shared(cur)) { const c = copyOf(cur); if (!c) continue; copies.set(cur, c); made.push(c); stats.copied++; mat = c; }
      if (!mine.has(mat)) {
        mine.add(mat); stats.drained++;
        if (mat.shaderLanguage === ShaderLanguage.WGSL) greyColour(mat);
        else { const pl = (mat.pluginManager?.getPlugin(PLUGIN) as DrainedLookPlugin | null) ?? new DrainedLookPlugin(mat); pl.isEnabled = true; }
      }
      if (mat !== cur) m.material = mat;
    }
  };
  pass();
  let n = 0;
  const obs: Nullable<Observer<Scene>> = scene.onBeforeRenderObservable.add(() => { if (n++ < 3 || n % DRAIN_CHECK_EVERY === 0) pass(); });
  let gone = false;
  const dispose = (): void => { if (gone) return; gone = true; scene.onBeforeRenderObservable.remove(obs); };
  root.onDisposeObservable.addOnce(dispose);
  dropWith(root, made);
  return { stats, dispose };
}
