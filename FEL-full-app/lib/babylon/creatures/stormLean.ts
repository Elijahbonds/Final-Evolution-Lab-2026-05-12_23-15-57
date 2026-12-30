/**
 * THE STORM-BORN ON A PHONE: ONE PAINTED MAP (lane/monster-bar). Drawing the sculpted Downpour with the computer's material made a phone frame
 * 31 % longer (measured, software graphics); the game's own step was unchanged. So a phone's body wears this instead:
 *
 *   map     one: colour with the sculpt's hollows and edges painted in, and how much a point glows in its alpha (scripts/creatures/storm/phone.mts).
 *   light   the scene's sky and sun, the red court's bounce and the storm's rim are worked out at the corners, not at every pixel.
 *   water   stormWater.ts's own flow, its noise read from one small map made once instead of being summed.
 *   order   it is drawn before the court, so the floor behind it is not painted twice.
 *
 * It gives up the relief moving with the light and shadows falling on the body. A computer keeps stormWater.ts. WebGPU (WGSL): the plain map, unlit.
 */
import { DirectionalLight, HemisphericLight, MaterialPluginBase, RawTexture, RegisterClass, ShaderLanguage, StandardMaterial, Texture } from '@babylonjs/core';
import type { AbstractEngine, AbstractMesh, BaseTexture, Material, Nullable, Scene, SubMesh, UniformBuffer } from '@babylonjs/core';
import { stormLights } from './stormWater';

/** How strongly the sky, the sun, the wet stone's cool sheen (what its reflections gave it), the court's bounce, the wet shine and the storm's rim light it, matched by eye to the computer's material in the same fight. Looks only. [new, this lane] */
export const LEAN = { sky: 1.0, fill: 0.16, wet: 0.25, sun: 0.42, bounce: 0.22, shine: 0.5, rim: 0.55, glow: 1.15 } as const;
/** The water's noise: random numbers on a square this wide, joined softly by the sampler. */
export const NOISE = 64;
export function leanNoise(n: number = NOISE): Uint8Array {
  const d = new Uint8Array(n * n * 4); let h = 1234567;
  for (let i = 0; i < n * n; i++) { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; const v = h >>> 24; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  return d;
}

const PLUGIN = 'FELStormLean', ON = 'defined(FEL_STORM_LEAN) && defined(UV2) && defined(UV3) && defined(NORMAL)', V4 = ['felStorm', 'felStormB', 'felStormC', 'felSky', 'felGround', 'felSun', 'felSunAt', 'felCam'];
const f = (x: number) => x.toFixed(3);
export class StormLeanPlugin extends MaterialPluginBase {
  noise: BaseTexture | null = null;
  /** The painted map: some devices hand it over already in linear light, some do not. */
  map: BaseTexture | null = null;
  constructor(material: Material) { super(material, PLUGIN, 281, { FEL_STORM_LEAN: false, FEL_STORM_LEAN_GAMMA: false }); this.registerForExtraEvents = true; this._enable(true); }
  getClassName(): string { return 'StormLeanPlugin'; }
  isCompatible(): boolean { return true; }
  prepareDefinesBeforeAttributes(defines: Record<string, unknown>): void { defines.FEL_STORM_LEAN = !!this.noise; defines.FEL_STORM_LEAN_GAMMA = !!this.map?.gammaSpace; defines._needNormals = true; defines._needUVs = true; }   // unlit materials leave the normals out
  isReadyForSubMesh(): boolean { return !this.noise || this.noise.isReady(); }
  getActiveTextures(list: BaseTexture[]): void { if (this.noise) list.push(this.noise); }
  hasTexture(t: BaseTexture): boolean { return this.noise === t; }
  getSamplers(samplers: string[]): void { samplers.push('felNoise'); }
  bindForSubMesh(ubo: UniformBuffer): void { if (this.noise) ubo.setTexture('felNoise', this.noise); }
  getUniforms(lang?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; vertex: string; fragment: string } {
    const decl = lang === ShaderLanguage.WGSL ? '' : `#ifdef FEL_STORM_LEAN\n${V4.map((n) => `uniform vec4 ${n};`).join('\n')}\n#endif\n`;
    return { ubo: V4.map((name) => ({ name, size: 4, type: 'vec4' })), vertex: decl, fragment: decl };
  }
  getCustomCode(shaderType: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (lang === ShaderLanguage.WGSL) return null;
    if (shaderType === 'vertex') {
      return {
        CUSTOM_VERTEX_DEFINITIONS: `#if ${ON}\nvarying vec4 vFelFlow;\nvarying vec4 vFelLit;\nvarying vec4 vFelAdd;\n#endif\n`,
        CUSTOM_VERTEX_MAIN_END: `
          #if ${ON}
          float felWho = floor((uv3.y + 0.5) / 4.0), felKind = uv3.y - 4.0 * felWho; vec4 felS = felWho < 0.5 ? felStorm : (felWho < 1.5 ? felStormB : felStormC);   // which body of a pack
          bool felWater = felKind > 0.5 && felKind < 1.5;
          vFelFlow = vec4(uv2, max(uv3.x + felS.w, 0.0), felKind);
          vec3 felN = normalize(vNormalW), felV = normalize(felCam.xyz - vPositionW); float felUp = felN.y * 0.5 + 0.5, felOff = smoothstep(5.0, 14.0, distance(felCam.xyz, vPositionW));
          vec3 felL = mix(felGround.rgb, felSky.rgb, felUp) + felSun.rgb * max(dot(felN, felSunAt.xyz), 0.0);
          if (!felWater) felL += vec3(0.80, 0.90, 1.06) * (felSky.w * ${f(LEAN.wet)}) + vec3(1.0, 0.34, 0.30) * (${f(LEAN.bounce)} * max(-felN.y, 0.0));
          float felShine = pow(max(dot(felN, normalize(felV + felSunAt.xyz)), 0.0), felWater ? 40.0 : 14.0) * (felWater ? 1.0 : 0.35);
          vFelLit = vec4(felL, felKind > 2.5 ? felS.z : (felKind > 1.5 ? felS.y : mix(felS.y, felS.z, clamp(uv3.x, 0.0, 1.0))));   // w: how bright its glow is now
          float felRim = 1.0 - clamp(abs(dot(felN, felV)), 0.0, 1.0);
          vFelAdd = vec4(felSun.rgb * (felShine * ${f(LEAN.shine)}) + vec3(0.42, 0.62, 0.80) * (felKind < 1.5 ? felRim * felRim * felRim * (0.35 + 0.65 * felUp) * mix(0.12, ${f(LEAN.rim)}, felOff) : 0.0), felOff);
          #endif
        `,
      };
    }
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `#if ${ON}\nvarying vec4 vFelFlow;\nvarying vec4 vFelLit;\nvarying vec4 vFelAdd;\nuniform sampler2D felNoise;\n#endif\n`,
      // the last word, after the engine's own colour: the scene is lit in linear light and graded by the post
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: `
        #if ${ON}
        vec3 felC;
        if (vFelFlow.w > 0.5 && vFelFlow.w < 1.5) {
          vec2 felP = vFelFlow.xy; float felT = felStorm.x;
          float felD = 0.52 * texture2D(felNoise, vec2(felP.x * 26.0 + 40.5, felP.y * 2.2 - felT * 5.5 + 0.5) * ${(1 / NOISE).toFixed(6)}).r
            + 0.33 * texture2D(felNoise, vec2(felP.x * 61.0 + 9.5, felP.y * 5.0 - felT * 9.5 + 0.5) * ${(1 / NOISE).toFixed(6)}).r
            + 0.075;   // the finest threads are smaller than a phone's pixel: their average
          float felKeep = felD - (vFelFlow.z * 0.86 - 0.06); if (felKeep < 0.0) discard;
          float felFoam = clamp((felD - 0.5) / 0.22, 0.0, 1.0); if (vFelFlow.z > 0.06) felFoam = max(felFoam, 0.45 * (1.0 - clamp(felKeep / 0.13, 0.0, 1.0)));
          felC = (vec3(0.055, 0.185, 0.270) + felFoam * vec3(0.62, 0.62, 0.57)) * vFelLit.rgb + (vec3(0.010, 0.025, 0.035) + felFoam * vec3(0.03, 0.04, 0.05)) * (1.0 + 4.0 * vFelAdd.w);
        } else {
          vec3 felA = baseColor.rgb;
          #ifdef FEL_STORM_LEAN_GAMMA
          felA = pow(felA, vec3(2.2));
          #endif
          float felG = baseColor.a * baseColor.a;
          felC = felA * vFelLit.rgb + mix(vec3(1.0, 0.42, 0.10), vec3(1.0, 0.64, 0.22), felG) * (felG * vFelLit.w * ${f(LEAN.glow)});   // the hotter the paler
        }
        color.rgb = felC + vFelAdd.rgb;
        #endif
      `,
    };
  }
  hardBindForSubMesh(ubo: UniformBuffer, scene: Scene, _engine: AbstractEngine, subMesh: SubMesh): void {
    const g = stormLights(subMesh.getMesh()); V4.slice(0, 3).forEach((n, i) => ubo.updateFloat4(n, g[i].time, g[i].ball, g[i].eyes, g[i].thin));
    const h = scene.lights.find((l): l is HemisphericLight => l instanceof HemisphericLight && l.isEnabled()), s = scene.lights.find((l): l is DirectionalLight => l instanceof DirectionalLight && l.isEnabled()), c = scene.activeCamera?.globalPosition;
    const hi = (h?.intensity ?? 0.6) * LEAN.sky, si = (s?.intensity ?? 0) * LEAN.sun, fl = LEAN.fill;
    ubo.updateFloat4('felSky', (h?.diffuse.r ?? 1) * hi + fl, (h?.diffuse.g ?? 1) * hi + fl, (h?.diffuse.b ?? 1) * hi + fl, h?.intensity ?? 0.6); ubo.updateFloat4('felGround', (h?.groundColor.r ?? 0.3) * hi + fl, (h?.groundColor.g ?? 0.3) * hi + fl, (h?.groundColor.b ?? 0.3) * hi + fl, 0);
    ubo.updateFloat4('felSun', (s?.diffuse.r ?? 1) * si, (s?.diffuse.g ?? 1) * si, (s?.diffuse.b ?? 1) * si, 0);
    const d = s?.direction, l = d ? d.length() || 1 : 1; ubo.updateFloat4('felSunAt', d ? -d.x / l : 0, d ? -d.y / l : 1, d ? -d.z / l : 0, 0); ubo.updateFloat4('felCam', c?.x ?? 0, c?.y ?? 1, c?.z ?? 0, 0);
  }
}
RegisterClass('BABYLON.StormLeanPlugin', StormLeanPlugin);

/** The phone's material over a file's painted map. Dispose with `dispose(true, false)`: the map stays the file's, the noise goes with the material. */
export function stormLean(scene: Scene, name: string, map: BaseTexture & { updateSamplingMode?(mode: number): void }): StandardMaterial {
  const m = new StandardMaterial(name, scene), p = new StormLeanPlugin(m), noise = RawTexture.CreateRGBATexture(leanNoise(), NOISE, NOISE, scene, true, false, Texture.BILINEAR_SAMPLINGMODE);
  noise.name = `${name}_noise`; noise.wrapU = noise.wrapV = Texture.WRAP_ADDRESSMODE; noise.anisotropicFilteringLevel = 1; map.anisotropicFilteringLevel = 1; map.updateSamplingMode?.(Texture.BILINEAR_SAMPLINGMODE);
  m.diffuseTexture = map; m.disableLighting = true; m.specularColor.set(0, 0, 0); m.backFaceCulling = true; p.noise = noise; p.map = map; m.markDirty(true);
  m.onDisposeObservable.add(() => noise.dispose());
  return m;
}
/** Drawn before what stands behind it: the scene draws its solid meshes in the order it holds them. */
export function drawFirst(scene: Scene, mesh: AbstractMesh): void { const l = scene.meshes, i = l.indexOf(mesh); if (i > 0) { l[i] = l[0]; l[0] = mesh; } }
