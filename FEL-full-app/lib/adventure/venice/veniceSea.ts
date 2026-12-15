/**
 * VENICE'S SEA, ALIVE (lane/env-venice, 2026-12-05; art plan phase 7, "Venice: the hub and its courts at console grade"; knob
 * `art.veniceSea`, group "Art · Venice"; 0 = the flat dark sheet as before).
 *
 * Measured before: the hub's sea was one flat PBR quad (courtsView 'venice_sea', #1E5A86, roughness 0.16) that met the sand in a
 * ruler-straight edge: no swell, no surf, no foam, no wet sand, nothing moving. This replaces it, one mesh for one, with water that
 * reads as a beach at golden hour:
 *   the swell     long crests rolling in from the west on the world's own clock, bending the light (no vertex motion: the plane stays
 *                 flat, so nothing that floats or stands in it moves);
 *   the chop      two octaves of scrolling value noise over the swell (the small water a plane cannot carry);
 *   the surf      the crests break 45 m out and come in as broken white water that trails behind each breaker, torn up by noise;
 *   the shore     each breaker runs up the sand (the swash), drains back and leaves a darker band of wet sand; its lacy front is foam.
 *                 The front's reach changes along the beach, so the waterline is never a straight line;
 *   the sun       a glitter path where the chop mirrors the sun into the eye (desktop and TV: the phone keeps the PBR highlight only).
 * HOW. A MaterialPluginBase on a PBRMaterial (visual/OceanSurface's route): the sea keeps the venue's image light, the sun, the haze and
 * the grade. GLSL only; under WGSL the plugin adds nothing and the material is plain water. ONE mesh, ONE material, NO texture: the
 * deep plane (where the old one was, y −0.4) joined by a short ramp to a thin swash sheet lying 2 cm over the sand's western edge,
 * see-through except where water or wet sand is. The phone draws the same single draw it drew before.
 */

import { Color3, Mesh, MaterialPluginBase, PBRMaterial, ShaderLanguage, Vector3, VertexData } from '@babylonjs/core';
import type { AbstractEngine, Material, Nullable, Scene, SubMesh, TransformNode, UniformBuffer } from '@babylonjs/core';

/** The look (new numbers, judged on the before/after frames; the owner's eye is the judge). Colours are sRGB hex. */
export const SEA_LOOK = Object.freeze({
  deep: '#123F5E', shallow: '#2E8C8E', foam: '#F4F1EA', wet: '#6B5A44',
  roughness: 0.1, environment: 1.0,
  /** The swell: crest spacing (m) and period (s). A Pacific groundswell on a beach break. */
  swellM: 22, swellS: 8.5,
  /** Where the crests start to break and where the surf dies (m from the waterline, seaward is negative). */
  breakFrom: -48, breakTo: -3,
  /** How far up the sand a breaker's swash runs (m), and the wet band past it. */
  swashM: 5.5, wetM: 7.5,
  /** The sun's glitter gain (desktop and TV). */
  glitter: 1.4,
});

/** The swash sheet over the sand: how far east of the waterline it reaches (m) and how high over the sand it lies (m). */
export const SWASH_SHEET = Object.freeze({ reach: 11, lift: 0.02 });

/** Pure: the swash front's reach (m up the sand) at time `t` s, at world z `z`, for a beach whose breakers arrive every `period` s.
 *  The CPU twin of the shader's (used by the test; the shader's `zn` term is its own noise). */
export function swashReach(t: number, phase01: number, maxM: number, period: number): number {
  const w = (((t / period - phase01) % 1) + 1) % 1;
  const k = Math.min(1, w * 1.15);
  return maxM * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.8);
}

const PLUGIN = 'FELVeniceSea';

class VeniceSeaPlugin extends MaterialPluginBase {
  time = 0;
  shoreX = 0;
  glitter = 0;
  sun = new Vector3(0, 1, 0);
  sunColor = new Color3(1, 0.8, 0.6);
  deep = new Color3(); shallow = new Color3(); foam = new Color3(); wet = new Color3();
  private _enabled = false;
  constructor(material: Material) { super(material, PLUGIN, 260, { FEL_VSEA: false, FEL_VSEA_GLITTER: false }); }
  isCompatible(): boolean { return true; }
  get isEnabled(): boolean { return this._enabled; }
  set isEnabled(v: boolean) { if (this._enabled === v) return; this._enabled = v; this.markAllDefinesAsDirty(); this._enable(v); }
  prepareDefines(defines: Record<string, unknown>): void { defines.FEL_VSEA = this._enabled; defines.FEL_VSEA_GLITTER = this._enabled && this.glitter > 0; }
  getClassName(): string { return 'VeniceSeaPlugin'; }
  getUniforms(lang?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; fragment?: string } {
    const ubo = [
      { name: 'felVsTime', size: 4, type: 'vec4' },
      { name: 'felVsShape', size: 4, type: 'vec4' },
      { name: 'felVsSun', size: 4, type: 'vec4' },
      { name: 'felVsSunColor', size: 3, type: 'vec3' },
      { name: 'felVsDeep', size: 3, type: 'vec3' },
      { name: 'felVsShallow', size: 3, type: 'vec3' },
      { name: 'felVsFoam', size: 3, type: 'vec3' },
      { name: 'felVsWet', size: 3, type: 'vec3' },
    ];
    if (lang === ShaderLanguage.WGSL) return { ubo };
    return {
      ubo,
      fragment: `
        #ifdef FEL_VSEA
          uniform vec4 felVsTime; uniform vec4 felVsShape; uniform vec4 felVsSun; uniform vec3 felVsSunColor;
          uniform vec3 felVsDeep; uniform vec3 felVsShallow; uniform vec3 felVsFoam; uniform vec3 felVsWet;
        #endif`,
    };
  }
  bindForSubMesh(ubo: UniformBuffer, _scene: Scene, _engine: AbstractEngine, _subMesh: SubMesh): void {
    if (!this._enabled) return;
    // time, the waterline's x, the swell's spacing and period
    ubo.updateFloat4('felVsTime', this.time, this.shoreX, SEA_LOOK.swellM, SEA_LOOK.swellS);
    ubo.updateFloat4('felVsShape', SEA_LOOK.breakFrom, SEA_LOOK.breakTo, SEA_LOOK.swashM, SEA_LOOK.wetM);
    ubo.updateFloat4('felVsSun', this.sun.x, this.sun.y, this.sun.z, this.glitter);
    ubo.updateColor3('felVsSunColor', this.sunColor);
    ubo.updateColor3('felVsDeep', this.deep);
    ubo.updateColor3('felVsShallow', this.shallow);
    ubo.updateColor3('felVsFoam', this.foam);
    ubo.updateColor3('felVsWet', this.wet);
  }
  getCustomCode(shaderType: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (lang === ShaderLanguage.WGSL || shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        #ifdef FEL_VSEA
          float felVsHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float felVsNoise(vec2 p) {
            vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(felVsHash(i), felVsHash(i + vec2(1.0, 0.0)), f.x), mix(felVsHash(i + vec2(0.0, 1.0)), felVsHash(i + vec2(1.0, 1.0)), f.x), f.y);
          }
          float felVsSwash(float w) { return pow(max(sin(3.14159 * clamp(w * 1.15, 0.0, 1.0)), 0.0), 0.8); }
        #endif`,
      // normalW, surfaceAlbedo and alpha are all in scope here, before the reflectivity, the lights and the reflection read them
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `
        #ifdef FEL_VSEA
        {
          float t = felVsTime.x;
          vec2 q = vPositionW.xz;
          float d = vPositionW.x - felVsTime.y;                  // metres from the waterline: + up the sand, - out to sea
          float eyeD = length(vPositionW.xz - vEyePosition.xz);
          float nearK = 1.0 - smoothstep(50.0, 320.0, eyeD);
          // the beach is never a ruler line: the swell arrives a little earlier or later along it
          float zn = felVsNoise(vec2(q.y * 0.035, 3.1)) * 0.65 + felVsNoise(vec2(q.y * 0.11, 9.7)) * 0.35;
          float u = fract(t / felVsTime.w - (d + zn * 9.0) / felVsTime.z);   // 0 at a crest, growing seaward behind it
          // the chop: two scrolling octaves bend the normal
          float e = 0.35;
          vec2 o1 = vec2(t * 0.09, t * 0.05), o2 = vec2(-t * 0.23, t * 0.17);
          float n1 = felVsNoise(q * 0.19 + o1), n1x = felVsNoise((q + vec2(e, 0.0)) * 0.19 + o1), n1z = felVsNoise((q + vec2(0.0, e)) * 0.19 + o1);
          float n2 = felVsNoise(q * 0.83 + o2), n2x = felVsNoise((q + vec2(e, 0.0)) * 0.83 + o2), n2z = felVsNoise((q + vec2(0.0, e)) * 0.83 + o2);
          vec3 chop = vec3((n1 - n1x) * 1.2 + (n2 - n2x) * 0.55, 0.0, (n1 - n1z) * 1.2 + (n2 - n2z) * 0.55) * nearK;
          // the swell's face: the crest's lee is steep, its back long (a tilt along x, strongest in the surf zone)
          float surfK = smoothstep(felVsShape.x - 40.0, felVsShape.x, d) * (1.0 - smoothstep(felVsShape.y - 1.0, 0.0, d));
          float face = sin(6.28318 * u) * (0.18 + 0.32 * surfK);
          if (d < 0.0) normalW = normalize(normalW + chop + vec3(-face, 0.0, 0.0));
          // the colour: deep offshore, the turquoise of sand under shallow water near the beach
          vec3 water = mix(felVsDeep, felVsShallow, smoothstep(-70.0, -2.0, d));
          // the surf: white water trailing seaward behind each breaking crest, torn by noise; the crest itself a bright line
          float nf = felVsNoise(q * vec2(0.55, 0.9) + vec2(t * 0.35, t * 0.05)) * 0.6 + felVsNoise(q * 1.9 - vec2(t * 0.6, 0.0)) * 0.4;
          float breaking = smoothstep(felVsShape.x, felVsShape.x + 14.0, d) * (1.0 - smoothstep(felVsShape.y - 2.0, felVsShape.y + 1.0, d));
          float white = (exp(-u * 9.0) * 1.1 + exp(-u * 3.0) * 0.35) * breaking;
          white *= smoothstep(0.28, 0.75, nf + 0.25 * (1.0 - u));
          // the foam lace left on the shallows between breakers
          float lace = smoothstep(-14.0, -1.0, d) * (1.0 - step(0.0, d)) * smoothstep(0.55, 0.85, felVsNoise(q * 0.7 + vec2(t * 0.12, 0.0)) * 0.7 + nf * 0.5) * 0.55;
          float foamK = clamp(max(white, lace), 0.0, 1.0) * mix(0.55, 1.0, nearK);
          // the swash: each breaker runs up the sand and drains; the front is foam, the sand it leaves is wet
          float w = fract(t / felVsTime.w - zn * 9.0 / felVsTime.z);
          float reach = felVsShape.z * (0.7 + 0.45 * zn) * felVsSwash(w);
          float inWater = 1.0 - smoothstep(reach - 0.8, reach, d);
          float front = exp(-abs(d - reach) * 2.2) * step(0.05, reach) * smoothstep(0.35, 0.7, nf + 0.2);
          float wetK = 1.0 - smoothstep(felVsShape.w * (0.75 + 0.35 * zn) - 1.5, felVsShape.w * (0.75 + 0.35 * zn), d);
          if (d >= 0.0) {
            vec3 film = mix(felVsShallow, felVsDeep, 0.35);
            surfaceAlbedo = mix(felVsWet, film, inWater * 0.85);
            surfaceAlbedo = mix(surfaceAlbedo, felVsFoam, clamp(front, 0.0, 1.0));
            alpha = clamp(max(max(wetK * 0.5, inWater * (0.82 - 0.5 * clamp(d / max(reach, 0.5), 0.0, 1.0))), front * 0.95), 0.0, 1.0);
            normalW = normalize(normalW + chop * 0.35 * inWater);
          } else {
            surfaceAlbedo = mix(water, felVsFoam, foamK);
            alpha = 1.0;
          }
        }
        #endif`,
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: `
        #ifdef FEL_VSEA_GLITTER
        {
          // the sun on the water: the chop-bent normal mirrors it into the eye, twinkling, thinning with distance
          float gd = length(vPositionW.xz - vEyePosition.xz);
          vec3 gv = normalize(vEyePosition.xyz - vPositionW);
          vec3 gr = reflect(-gv, normalW);
          float g = pow(max(dot(gr, felVsSun.xyz), 0.0), 160.0);
          float tw = felVsNoise(vPositionW.xz * 3.1 + felVsTime.x * vec2(0.8, -0.55));
          finalColor.rgb += felVsSunColor * g * (0.3 + 1.7 * tw) * felVsSun.w * (1.0 - smoothstep(60.0, 380.0, gd)) * step(vPositionW.x, felVsTime.y);
        }
        #endif`,
    };
  }
}

export interface VeniceSea {
  mesh: Mesh;
  /** Advance the water's clock (s). */
  update(dt: number): void;
  /** Aim the glitter at the sun (the direction TOWARD it) in the sun's colour. */
  setSun(towardSun: Vector3, color: Color3): void;
  dispose(): void;
}

/** The sea's geometry (pure, metres): the deep plane at `seaY` out to `westX`, a ramp under the sand's edge at `shoreX`, and the swash
 *  sheet lying `SWASH_SHEET.lift` over the sand (`sandY`) to `shoreX + SWASH_SHEET.reach`, over z `minZ`..`maxZ`. Faces up. */
export function seaGeometry(o: { westX: number; shoreX: number; minZ: number; maxZ: number; seaY: number; sandY: number }): { positions: number[]; indices: number[]; normals: number[] } {
  const xs = [o.westX, o.shoreX - 0.6, o.shoreX, o.shoreX + SWASH_SHEET.reach];
  const ys = [o.seaY, o.seaY, o.sandY + SWASH_SHEET.lift, o.sandY + SWASH_SHEET.lift];
  const positions: number[] = [], indices: number[] = [], normals: number[] = [];
  for (let i = 0; i < xs.length; i++) for (const z of [o.minZ, o.maxZ]) { positions.push(xs[i], ys[i], z); normals.push(0, 1, 0); }
  for (let i = 0; i < xs.length - 1; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;   // a (x_i, minZ), b (x_i, maxZ), c (x_i+1, minZ), d (x_i+1, maxZ)
    indices.push(a, d, b, a, c, d);   // wound as Babylon's own ground (the test holds it)
  }
  return { positions, indices, normals };
}

/** Build the living sea. `glitter`: the desktop's sun path (0 on a phone). The caller hides the old sheet. */
export function mountVeniceSea(scene: Scene, parent: TransformNode | null, o: { westX: number; shoreX: number; minZ: number; maxZ: number; seaY: number; sandY: number; glitter: boolean }): VeniceSea {
  const mesh = new Mesh('venice_art_sea', scene);
  const g = seaGeometry(o);
  const vd = new VertexData();
  vd.positions = g.positions; vd.indices = g.indices; vd.normals = g.normals;
  vd.applyToMesh(mesh, false);
  const mat = new PBRMaterial('venice_art_sea_mat', scene);
  mat.albedoColor = Color3.FromHexString(SEA_LOOK.deep).toLinearSpace();
  mat.metallic = 0; mat.roughness = SEA_LOOK.roughness; mat.environmentIntensity = SEA_LOOK.environment;
  mat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  mat.backFaceCulling = false;
  const p = new VeniceSeaPlugin(mat);
  p.shoreX = o.shoreX;
  p.deep = Color3.FromHexString(SEA_LOOK.deep).toLinearSpace();
  p.shallow = Color3.FromHexString(SEA_LOOK.shallow).toLinearSpace();
  p.foam = Color3.FromHexString(SEA_LOOK.foam).toLinearSpace();
  p.wet = Color3.FromHexString(SEA_LOOK.wet).toLinearSpace();
  p.glitter = o.glitter ? SEA_LOOK.glitter : 0;
  p.isEnabled = true;
  mesh.material = mat; mesh.parent = parent; mesh.isPickable = false; mesh.receiveShadows = true;
  mesh.alphaIndex = 10;   // the water first among the see-through things (the gulls, the glass) that stand over it
  mesh.freezeWorldMatrix();
  return {
    mesh,
    update(dt) { p.time += Math.max(0, Math.min(0.1, dt)); },
    setSun(toward, color) { p.sun.copyFrom(toward).normalize(); p.sunColor.copyFrom(color.toLinearSpace()); },
    dispose() { mesh.dispose(); try { p.dispose(); } catch { /* gone with the material */ } mat.dispose(); },
  };
}
