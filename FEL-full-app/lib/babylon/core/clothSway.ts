// clothSway — the jersey's tail and the shorts' legs move with the body (lane/art-pipeline, art plan phase 2; owner 2026-11-13: "Cloth
// motion: a sway in the renderer, no rig change", docs/KIT-FIT-PLAN.md phase 4; knob `art.clothSway`, OFF as shipped).
//
// WHAT. No bones, no simulation: a vertex-shader term on the garment materials (`jersey.*`, `shorts.*`). Per body, a damped spring
// follows the hips' horizontal velocity and gives a LAG, a small world-space offset opposite the body's motion (the cloth trailing
// it), which swings past and settles when the body stops or cuts. In the vertex shader each garment vertex is pushed by that lag
// times a SWAY MASK made from the garment itself: 0 above the sway band, rising to 1 at the hem (the band is the bottom
// CLOTH_SWAY_BAND of the garment's own height, measured from its bind-pose bounds, so it fits whatever garment a body wears).
//
// NEVER INTO THE SKIN. The push is OUTWARD only: along the vertex's own horizontal normal, by the part of the lag that points that
// way (max(0, lag · n)). The side of the hem the lag points at flares out; the other side stays where the fitted garment puts it.
// A garment that sits outside the skin at rest therefore stays outside it (no skin-through by construction; the kit-fit rig is the
// judge the plan names, not yet run).
//
// COST. One spring per body per frame (CPU, a few multiplies) and ~12 ALU in the garment's vertex shader. The shadow map and the ink
// hull draw the garment at rest (their own shaders): at the largest sway (CLOTH_SWAY_MAX_M) the hem's ink line can sit up to that far
// inside the flared side.
//
// FEEL NUMBERS (new, flagged; how much the cloth moves is the owner's call, PLAN-ART-10PHASE phase 2): the gain, the cap, the spring.
import { MaterialPluginBase, RegisterClass, ShaderLanguage, Vector3, VertexBuffer } from '@babylonjs/core';
import type { AbstractEngine, AbstractMesh, Material, Mesh, Nullable, Observer, Scene, Skeleton, SubMesh, TransformNode, UniformBuffer } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { findBone } from '../anim/boneLookup';

/** art.clothSway: 1 = the garments sway (every tier); 0 = as before (shipped: off until the owner has seen it). */
export const CLOTH_SWAY_ON = 0;
/** Metres of lag per m/s of the hips' speed (a 7 m/s sprint → ~3 cm before the cap). */
export const CLOTH_SWAY_GAIN_S = 0.0045;
/** The largest lag, metres. */
export const CLOTH_SWAY_MAX_M = 0.04;
/** The spring: natural frequency (rad/s) and damping ratio. Settles (to 2 %) in about 4 / (ζω) ≈ 0.53 s; one small swing past rest. */
export const CLOTH_SWAY_OMEGA = 12;
export const CLOTH_SWAY_ZETA = 0.62;
/** The share of a garment's own height, from its hem up, that sways (0 at the band's top, 1 at the hem). */
export const CLOTH_SWAY_BAND = 0.35;

export interface SwayState { x: number; z: number; vx: number; vz: number }
export function swayState(): SwayState { return { x: 0, z: 0, vx: 0, vz: 0 }; }

/** Pure: one step of the lag spring toward the target set by the hips' velocity (m/s, world x/z), dt in seconds. */
export function stepSway(s: SwayState, velX: number, velZ: number, dt: number, gain = CLOTH_SWAY_GAIN_S, max = CLOTH_SWAY_MAX_M,
  omega = CLOTH_SWAY_OMEGA, zeta = CLOTH_SWAY_ZETA): SwayState {
  let tx = -velX * gain, tz = -velZ * gain;
  const tl = Math.hypot(tx, tz); if (tl > max) { tx *= max / tl; tz *= max / tl; }
  // semi-implicit Euler in substeps of at most 1/120 s (stable for the frame times a phone hitches to)
  let t = Math.min(dt, 0.1);
  while (t > 1e-6) {
    const h = Math.min(t, 1 / 120); t -= h;
    s.vx += (omega * omega * (tx - s.x) - 2 * zeta * omega * s.vx) * h;
    s.vz += (omega * omega * (tz - s.z) - 2 * zeta * omega * s.vz) * h;
    s.x += s.vx * h; s.z += s.vz * h;
  }
  const l = Math.hypot(s.x, s.z); if (l > max * 1.5) { s.x *= (max * 1.5) / l; s.z *= (max * 1.5) / l; }
  return s;
}

/** Pure: the sway mask at a bind-pose height y, for a garment spanning [minY, maxY]: 0 above the band, 1 at the hem, eased. */
export function swayMask(y: number, minY: number, maxY: number, band = CLOTH_SWAY_BAND): number {
  const h = Math.max(1e-4, (maxY - minY) * band); const w = Math.min(1, Math.max(0, (minY + h - y) / h));
  return w * w;
}

/** A garment material, by the material-name contract (kit.ts, ART-BRIEF §1.6). */
export function isSwayGarment(materialName: string): boolean { return /^(jersey|shorts)\./i.test(materialName); }

/** The lag of every body, by skeleton (a merged body draws its parts through one mesh on the same skeleton: bodyMerge.ts). */
const LAG = new WeakMap<Skeleton, SwayState>();

const PLUGIN = 'FELClothSway';
export class ClothSwayPlugin extends MaterialPluginBase {
  /** x: the band's top (bind-pose y), y: the band's height. */
  bandTop = 0; bandHeight = 1;
  private on = false;
  constructor(material: Material) { super(material, PLUGIN, 270, { FEL_CLOTH_SWAY: false }); this.registerForExtraEvents = true; }   // Babylon calls hardBindForSubMesh only on a plugin that asks for it (pluginHardBind.test.ts); art.clothSway is 0
  get isEnabled(): boolean { return this.on; }
  set isEnabled(v: boolean) { if (this.on === v) return; this.on = v; this.markAllDefinesAsDirty(); this._enable(v); }
  getClassName(): string { return 'ClothSwayPlugin'; }
  // WebGPU (WGSL) materials: nothing is added, the garment stays at rest (as the other plugins do under the WebGPU trial)
  isCompatible(): boolean { return true; }
  prepareDefines(defines: Record<string, unknown>): void { defines.FEL_CLOTH_SWAY = this.on; }
  getUniforms(shaderLanguage?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; vertex: string } {
    const ubo = [{ name: 'felSwayLag', size: 2, type: 'vec2' }, { name: 'felSwayBand', size: 2, type: 'vec2' }];
    if (shaderLanguage === ShaderLanguage.WGSL) return { ubo, vertex: '' };
    return { ubo, vertex: `
      #ifdef FEL_CLOTH_SWAY
        uniform vec2 felSwayLag;
        uniform vec2 felSwayBand;
      #endif
    ` };
  }
  getCustomCode(shaderType: string, shaderLanguage?: ShaderLanguage): Nullable<Record<string, string>> {
    if (shaderType !== 'vertex' || shaderLanguage === ShaderLanguage.WGSL) return null;
    return {
      CUSTOM_VERTEX_UPDATE_WORLDPOS: `
        #if defined(FEL_CLOTH_SWAY) && defined(NORMAL)
        {
          float felW = clamp((felSwayBand.x - positionUpdated.y) / max(felSwayBand.y, 0.0001), 0.0, 1.0); felW *= felW;
          vec3 felN = mat3(finalWorld) * normalUpdated; vec2 felH = felN.xz; float felL = length(felH);
          felH = felL > 0.0001 ? felH / felL : vec2(0.0);
          worldPos.xz += felH * max(0.0, dot(felSwayLag, felH)) * felW;
          vPositionW = vec3(worldPos);
        }
        #endif
      `,
    };
  }
  hardBindForSubMesh(ubo: UniformBuffer, _scene: Scene, _engine: AbstractEngine, subMesh: SubMesh): void {
    if (!this.on) return;
    const sk = subMesh.getMesh().skeleton; const s = sk ? LAG.get(sk) : undefined;
    ubo.updateFloat2('felSwayLag', s ? s.x : 0, s ? s.z : 0);
    ubo.updateFloat2('felSwayBand', this.bandTop, this.bandHeight);
  }
}

// models-p (2026-12-22): a material carrying the plugin is CLONED later (the identity pass, the Closet): Babylon's clone serializes the
// plugins and builds them again by class name (Material._ParsePlugins -> Tools.Instantiate('BABYLON.ClothSwayPlugin')). Unregistered,
// that threw, the identity was not applied (a white kit) and on 1v1 the mode failed to load. Registered as faceRig and eyeLife are; the
// clone's plugin is built off and the next dress() turns it on with the garment's own band.
RegisterClass('BABYLON.ClothSwayPlugin', ClothSwayPlugin);

function pluginOf(mat: Material): ClothSwayPlugin {
  return (mat.pluginManager?.getPlugin(PLUGIN) as ClothSwayPlugin | null) ?? new ClothSwayPlugin(mat);
}

export interface ClothSwayHandle { readonly lag: SwayState; dispose(): void }

/** Mount the sway on one spawned body: its garment materials get the plugin (once per material; a material re-dressed later by the
 *  Closet is picked up on the next check), and its spring follows the hips. Null with the knob off or a body with no hips. */
export function mountClothSway(scene: Scene, skeleton: Skeleton, meshes: AbstractMesh[]): ClothSwayHandle | null {
  if (feel('art.clothSway', CLOTH_SWAY_ON) < 0.5) return null;
  const hips = findBone(skeleton, 'Hips')?.getTransformNode() as TransformNode | null | undefined;
  if (!hips) return null;
  const lag = swayState(); LAG.set(skeleton, lag);
  for (const m of meshes) if (m.skeleton && m.skeleton !== skeleton) LAG.set(m.skeleton, lag);   // a kit body's parts: copies of one rig
  const dressed = new WeakSet<Material>();
  const dress = () => {
    for (const m of meshes) {
      const mat = m.material; if (!mat || dressed.has(mat) || !isSwayGarment(mat.name) || !(m as Mesh).geometry) continue;
      // the garment's height from its own vertices: the bind pose, in the space the shader's positionUpdated is in
      const pos = (m as Mesh).getVerticesData(VertexBuffer.PositionKind); if (!pos || pos.length < 3) continue;
      let lo = Infinity, hi = -Infinity; for (let i = 1; i < pos.length; i += 3) { if (pos[i] < lo) lo = pos[i]; if (pos[i] > hi) hi = pos[i]; }
      const pl = pluginOf(mat); pl.bandHeight = Math.max(1e-4, (hi - lo) * CLOTH_SWAY_BAND); pl.bandTop = lo + pl.bandHeight;
      pl.isEnabled = true; dressed.add(mat);
    }
  };
  dress();
  const last = hips.getAbsolutePosition().clone(); const now = new Vector3(); let vx = 0, vz = 0, k = 0;
  const obs: Nullable<Observer<Scene>> = scene.onBeforeRenderObservable.add(() => {
    const dt = scene.getEngine().getDeltaTime() / 1000; if (dt <= 0) return;
    now.copyFrom(hips.getAbsolutePosition());
    // the hips' velocity, lightly smoothed (a frame's step is noisy at 30 Hz)
    const a = Math.min(1, dt * 20); vx += ((now.x - last.x) / dt - vx) * a; vz += ((now.z - last.z) / dt - vz) * a; last.copyFrom(now);
    stepSway(lag, vx, vz, dt);
    if (++k % 30 === 0) dress();
  });
  // the rig reads the live lags here (scripts/probes/art-pipeline/shots.mts JOB=cloth); no game code does
  const list = (((scene.metadata ??= {}) as { felClothSway?: SwayState[] }).felClothSway ??= []); list.push(lag);
  return { lag, dispose() { scene.onBeforeRenderObservable.remove(obs); const i = list.indexOf(lag); if (i >= 0) list.splice(i, 1); } };
}
