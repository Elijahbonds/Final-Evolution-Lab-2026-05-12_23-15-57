// The working muscles lit on the MOVING athlete (LIBRARY slice 1, 2026-12-26) — the Babylon half of lib/library/musclesLit.ts.
//
// The library stage's body keeps everything it has: its skin, its clothes, its loop. This module, on that same body:
//   · measures the body once (anatomyLook.measureBody: the paint chart, cached by geometry) and gives the skin, and every
//     garment over a lit muscle, ONE small vertex buffer (`felLit`, two floats: main, also);
//   · puts a material plugin on the materials those meshes ALREADY wear, which mixes the one highlight hue into the surface
//     colour before it is lit (so the zone is shaded by the same lights as the body) and adds a small glow;
//   · takes all of it off on restore(): the buffers are removed and the plugin is switched off, so the shader each material
//     compiles is the one it had.
// No mesh, no material, no texture and no draw is added. No bone, clip or skeleton is read or written beyond the REST pose the
// paint chart already reads. Nothing here is loaded or run while `library.musclesLit` is 0.
//
// WebGL only: the library stage makes a WebGL Engine (exercise-stage.tsx), so the plugin emits GLSL.
import { Color3, MaterialPluginBase, MultiMaterial } from '@babylonjs/core';
import type { AbstractEngine, AbstractMesh, Material, Mesh, Nullable, Scene, SubMesh, TransformNode, UniformBuffer } from '@babylonjs/core';
import { classify, type Classified } from '../creator/paint/bodyChart';
import { bodyMeshOf } from '../creator/shape/renderShape';
import { geometryKey, restSkin } from '../creator/paint/surfaceMap';
import { muscleWeights } from '@/lib/library/anatomy';
import { LIT_CLOTHES, LIT_LOOK, LIT_REGIONS, litAny, litWeights } from '@/lib/library/musclesLit';
import { measureBody } from './anatomyLook';

export const LIT_KIND = 'felLit';
export const LIT_PLUGIN_NAME = 'FELMusclesLit';

type MuscleMap = { primary: readonly string[]; secondary: readonly string[] };

export class MusclesLitPlugin extends MaterialPluginBase {
  /** 0..1: the fade (the stage eases it; 1 at rest) */
  amount = 1;
  color = Color3.FromHexString(LIT_LOOK.color);
  private _enabled = false;

  constructor(material: Material) {
    super(material, LIT_PLUGIN_NAME, 270, { FEL_LIT: false });
  }

  // (read off the material each time: Babylon asks a plugin for its code from inside the base constructor, before a field
  // set here would exist — measured: the skin got the StandardMaterial hooks and drew nothing)
  private get _pbr(): boolean { return this._material.getClassName().startsWith('PBR'); }

  get isEnabled(): boolean { return this._enabled; }
  set isEnabled(value: boolean) {
    if (this._enabled === value) return;
    this._enabled = value;
    this.markAllDefinesAsDirty();
    this._enable(value);
  }

  // per mesh: a mesh that wears this material and lights nothing (no buffer) compiles the shader it always had
  prepareDefines(defines: Record<string, unknown>, _scene: Scene, mesh: AbstractMesh): void {
    defines.FEL_LIT = this._enabled && mesh.isVerticesDataPresent(LIT_KIND);
  }

  getClassName(): string { return 'MusclesLitPlugin'; }

  getAttributes(attributes: string[], _scene: Scene, mesh: AbstractMesh): void {
    if (this._enabled && mesh.isVerticesDataPresent(LIT_KIND)) attributes.push(LIT_KIND);
  }

  getUniforms(): { ubo: { name: string; size: number; type: string }[]; fragment: string } {
    return {
      ubo: [{ name: 'felLitColor', size: 3, type: 'vec3' }, { name: 'felLitAmt', size: 4, type: 'vec4' }],
      fragment: `
        #ifdef FEL_LIT
          uniform vec3 felLitColor;
          uniform vec4 felLitAmt;
        #endif
      `,
    };
  }

  bindForSubMesh(uniformBuffer: UniformBuffer, _scene: Scene, _engine: AbstractEngine, _subMesh: SubMesh): void {
    if (!this._enabled) return;
    // a PBR surface colour is linear; a StandardMaterial's is not
    const c = this._pbr ? this.color.toLinearSpace() : this.color;
    uniformBuffer.updateColor3('felLitColor', c);
    uniformBuffer.updateFloat4('felLitAmt', LIT_LOOK.primaryMix * this.amount, LIT_LOOK.secondaryMix * this.amount, LIT_LOOK.glow * this.amount, LIT_LOOK.rim * this.amount);
  }

  getCustomCode(shaderType: string): Nullable<Record<string, string>> {
    const f = (n: number): string => n.toFixed(4);
    const [e0, e1] = LIT_LOOK.edge;
    if (shaderType === 'vertex') {
      return {
        CUSTOM_VERTEX_DEFINITIONS: `
          #ifdef FEL_LIT
            attribute vec2 ${LIT_KIND};
            varying vec2 vFelLit;
          #endif
        `,
        CUSTOM_VERTEX_MAIN_END: `
          #ifdef FEL_LIT
            vFelLit = ${LIT_KIND};
          #endif
        `,
      };
    }
    if (shaderType !== 'fragment') return null;
    // the two zone weights, eased per pixel; an "also" zone never shows over a main one
    const zones = `
            float felLitP = smoothstep(${f(e0)}, ${f(e1)}, vFelLit.x);
            float felLitS = smoothstep(${f(e0)}, ${f(e1)}, vFelLit.y) * (1.0 - felLitP);
            float felLitK = felLitP * felLitAmt.x + felLitS * felLitAmt.y;`;
    const code: Record<string, string> = {
      CUSTOM_FRAGMENT_DEFINITIONS: `
          #ifdef FEL_LIT
            varying vec2 vFelLit;
          #endif
        `,
    };
    if (this._pbr) {
      // the surface colour, before it is lit: the zone is shaded by the stage's lights like the skin round it
      code.CUSTOM_FRAGMENT_UPDATE_ALBEDO = `
          #ifdef FEL_LIT
          {${zones}
            surfaceAlbedo = mix(surfaceAlbedo, felLitColor, felLitK);
          }
          #endif
        `;
      // the main zones' own light, a little more toward the silhouette
      code.CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION = `
          #if defined(FEL_LIT) && !defined(UNLIT)
          {
            float felLitG = smoothstep(${f(e0)}, ${f(e1)}, vFelLit.x);
            float felLitNV = clamp(dot(normalize(normalW), viewDirectionW), 0.0, 1.0);
            finalDiffuse += felLitColor * felLitG * (felLitAmt.z + felLitAmt.w * pow(1.0 - felLitNV, 3.0));
          }
          #endif
        `;
    } else {
      code.CUSTOM_FRAGMENT_UPDATE_DIFFUSE = `
          #ifdef FEL_LIT
          {${zones}
            baseColor.rgb = mix(baseColor.rgb, felLitColor, felLitK);
          }
          #endif
        `;
      code.CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR = `
          #ifdef FEL_LIT
          {
            float felLitG = smoothstep(${f(e0)}, ${f(e1)}, vFelLit.x);
            color.rgb += felLitColor * felLitG * felLitAmt.z;
          }
          #endif
        `;
    }
    return code;
  }
}

// ── the weights, per mesh (cached by geometry: the kit bodies and their garments are loaded once a page) ──
const classified = new Map<string, Classified | null>();
const zoneWeights = new Map<string, Float32Array>();

function classOf(bodyKey: string, body: Mesh, mesh: Mesh): { key: string; cls: Classified; extent: ArrayLike<number> } | null {
  const m = measureBody(body);
  if (!m) return null;
  if (mesh === body) return { key: bodyKey, cls: m.cls, extent: m.chart.extent };
  // a garment is read with the BODY's chart (bodyChart.ts: the same axes), so its zone lies over the skin's
  const key = `${bodyKey}>${geometryKey(mesh)}`;
  if (!classified.has(key)) { const skin = mesh.skeleton ? restSkin(mesh) : null; classified.set(key, skin ? classify(m.chart, skin) : null); }
  const cls = classified.get(key);
  return cls ? { key, cls, extent: m.chart.extent } : null;
}

const pluginOf = (mat: Material): MusclesLitPlugin => (mat.pluginManager?.getPlugin(LIT_PLUGIN_NAME) as MusclesLitPlugin | null) ?? new MusclesLitPlugin(mat);

export interface MusclesLitHandle {
  /** light another exercise's muscles */
  show(map: MuscleMap): void;
  /** the fade, 0..1 */
  setAmount(a: number): void;
  /** what is lit right now (probes and tests): mesh name → the plugin's material */
  lit(): { mesh: string; material: string }[];
  /** take it all off */
  restore(): void;
}

/**
 * Light the muscles on a spawned body. null when the body cannot be measured (no skinned body mesh).
 * `clothes`: 'through' lights the cloth over a muscle too; 'skin' only the skin that shows.
 */
export function applyMusclesLit(scene: Scene, spawned: { root: TransformNode; meshes: AbstractMesh[] }, map: MuscleMap, opts: { clothes?: 'through' | 'skin' } = {}): MusclesLitHandle | null {
  const meshesNow = (): AbstractMesh[] => [...new Set([...spawned.meshes, ...spawned.root.getChildMeshes(false)])];
  const body = bodyMeshOf(meshesNow());
  if (!body || !measureBody(body)) return null;
  const bodyKey = geometryKey(body);
  const clothes = opts.clothes ?? LIT_CLOTHES;
  // every mesh looked at, with the material it wore then (no plugins: it lights nothing)
  const done = new Map<Mesh, { plugins: MusclesLitPlugin[]; mat: Material | null }>();
  let current = map;
  let amount = 1;

  const light = (mesh: Mesh): MusclesLitPlugin[] => {
    const mat = mesh.material;
    const c = mat && !mesh.isDisposed() ? classOf(bodyKey, body, mesh) : null;
    if (!mat || !c) return [];
    const w = litWeights(c.cls.n, current, (k) => {
      const key = `${c.key}#${k}`;
      let z = zoneWeights.get(key);
      if (!z) { z = muscleWeights(k, c.cls, c.extent, LIT_LOOK.soft, LIT_REGIONS); zoneWeights.set(key, z); }
      return z;
    });
    if (!litAny(w)) { if (mesh.isVerticesDataPresent(LIT_KIND)) mesh.removeVerticesData(LIT_KIND); return []; }
    mesh.setVerticesData(LIT_KIND, w, true, 2);
    // a phone's body is drawn by a few merged meshes (core/bodyMerge.ts), each with one sub-mesh per part on the part's own
    // material: the merged mesh is read like any other skinned mesh, and the plugin goes on the materials under it
    const mats = mat instanceof MultiMaterial ? mat.subMaterials.filter((m): m is Material => !!m) : [mat];
    return mats.map((m) => {
      const plugin = pluginOf(m);
      plugin.amount = amount;
      plugin.isEnabled = true;
      m.markAsDirty(1 << 4 /* Material.AttributesDirtyFlag */);
      return plugin;
    });
  };
  const scan = (all: boolean) => {
    for (const mesh of meshesNow()) {
      // (a part the kit loaded but is not wearing is left alone until it is shown)
      if (!mesh.skeleton || mesh.getTotalVertices() === 0 || !mesh.isEnabled() || !mesh.isVisible) continue;
      if (clothes === 'skin' && mesh !== body) continue;
      // (a mesh whose material was swapped since, e.g. the skin re-tinted, is lit again on the new one)
      if (!all && done.get(mesh as Mesh)?.mat === mesh.material) continue;
      done.set(mesh as Mesh, { plugins: light(mesh as Mesh), mat: mesh.material });
    }
  };
  scan(true);
  // the identity layer puts garments on a few frames after the body is drawn (anatomyLook.ts watches for the same)
  let frame = 0;
  const watch = scene.onAfterRenderObservable.add(() => { if (++frame % 30 === 0) scan(false); });

  return {
    show(mp) { current = mp; scan(true); },
    setAmount(a) { amount = a; for (const d of done.values()) for (const p of d.plugins) p.amount = a; },
    lit: () => [...done].filter(([, d]) => d.plugins.length > 0).map(([m]) => ({ mesh: m.name, material: m.material?.name ?? '' })),
    restore() {
      scene.onAfterRenderObservable.remove(watch);
      for (const [mesh, { plugins }] of done) {
        if (!mesh.isDisposed() && mesh.isVerticesDataPresent(LIT_KIND)) mesh.removeVerticesData(LIT_KIND);
        for (const p of plugins) p.isEnabled = false;
      }
      done.clear();
    },
  };
}

/** Tests and probes: forget every measured garment and zone. */
export function clearLitCache(): void { classified.clear(); zoneWeights.clear(); }
