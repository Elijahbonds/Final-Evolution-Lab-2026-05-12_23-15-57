// skinForm — ui.skinForm: a deep face keeps its shape in the dark (lane/skin-true, 2026-12-30; the owner: "lift the deepest faces a little at night").
//
// On the deepest tones an evening lamp left cheek, brow, nose and jaw at one and the same dark: the tone was right and the face was gone at the distance of play. A photographer
// puts a soft light up and to one side and lets the skin's own sheen draw the bones. This is that light, on skin only and only on a deep one:
//   fill   a broad light in the skin's OWN colour, so the skin is no paler, on what turns up and toward it
//   sheen  a thin one along the ridges that face it: brow, bridge of the nose, cheekbone, jaw
// It goes with the camera, and steps back where the place itself lights the skin (FORM_ENOUGH), so a day court is as it was. No map, no pass, no draw.
import { MaterialPluginBase, RegisterClass } from '@babylonjs/core';
import type { AbstractEngine, Color3, Material, Nullable, PBRMaterial, Scene, SubMesh, UniformBuffer } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';
import { light } from '../../closet/skinColour';
import { skinTrueOn } from './skinTrue';

export const SKIN_FORM = 1;   // the owner, 2026-12-30, "Yes to both"
export const SKIN_FORM_PLUGIN = 'FELSkinForm';
/** None from here up (#8D5524, 0.123 of the light); more of it the deeper the tone: 0.38 on #6F4321, then 0.60, 0.77, 0.85 and 0.93 on the four deepest. Measured at night: with none on
 *  #6F4321 and most of it on #5A351A the deeper one was seen lighter than the other. */
export const FORM_NONE = 0.12;
/** assumption, by eye: the fill (times the skin's colour), the sheen (its light), how narrow the sheen is, and the share of light at which the place needs no help. */
export const FORM_FILL = 0.65, FORM_SHEEN = 0.023, FORM_NARROW = 7, FORM_ENOUGH = [0.5, 1.6] as const;

/** With the picked skin only (ui.skinTrue), and so not in the Physics Arena or Karate Endless. */
export function skinFormAsked(scene: { metadata?: unknown }): number {
  if (!skinTrueOn(scene)) return 0; try { return Math.min(3, Math.max(0, feel('ui.skinForm', SKIN_FORM))); } catch { return SKIN_FORM; }
}
/** Pure: how much of it a tone gets (its own light, 0 to 1). */
export const formShare = (lum: number): number => Math.min(1, Math.max(0, (FORM_NONE - lum) / FORM_NONE));

const f = (v: number): string => v.toFixed(3);
const CODE = `
        #ifndef UNLIT
        if (felForm.x > 0.0) {
          vec3 felFr = cross(vec3(0.0, 1.0, 0.0), viewDirectionW);
          felFr = felFr / max(length(felFr), 0.001);
          vec3 felFd = normalize(viewDirectionW * 0.62 + vec3(0.0, 0.62, 0.0) + felFr * 0.48);
          vec3 felFn = normalize(normalW);
          float felFl = max(dot(felFn, felFd), 0.0);
          vec3 felFt = finalDiffuse;
          #ifdef REFLECTION
          felFt += finalIrradiance;
          #endif
          float felFe = dot(felFt, vec3(0.2126, 0.7152, 0.0722)) / max(dot(surfaceAlbedo, vec3(0.2126, 0.7152, 0.0722)), 0.004);
          float felFw = felForm.x * (1.0 - smoothstep(${f(FORM_ENOUGH[0])}, ${f(FORM_ENOUGH[1])}, felFe));
          finalDiffuse += felFw * (surfaceAlbedo * ${f(FORM_FILL)} * felFl * felFl + vec3(1.0, 0.86, 0.74) * ${f(FORM_SHEEN)} * pow(max(dot(felFn, normalize(felFd + viewDirectionW)), 0.0), ${f(FORM_NARROW)}) * felFl);
        }
        #endif
`;
export class SkinFormPlugin extends MaterialPluginBase {
  /** How much of the light this skin gets. */
  share = 0;
  constructor(m: Material) { super(m, SKIN_FORM_PLUGIN, 322, { FEL_SKIN_FORM: false }); this._enable(true); }
  /** Its own mark on the shader. The engine marks a material with the plugin added LAST only, so a deep skin and a light one that both got a stage plugin afterwards were handed one shader,
   *  this one's `felForm` in it, and the light skin's buffer was too small for it: it was not drawn at all (3v3, 2026-12-30). */
  prepareDefines(d: Record<string, unknown>): void { d.FEL_SKIN_FORM = true; }
  isCompatible(): boolean { return true; }   // (on WebGPU nothing is added: the skin as it was)
  getClassName(): string { return 'SkinFormPlugin'; }
  getUniforms(shaderLanguage?: number): { ubo: { name: string; size: number; type: string }[]; fragment: string } { return { ubo: [{ name: 'felForm', size: 4, type: 'vec4' }], fragment: shaderLanguage === 1 ? '' : 'uniform vec4 felForm;' }; }
  bindForSubMesh(ubo: UniformBuffer, _s: Scene, _e: AbstractEngine, _m: SubMesh): void { ubo.updateFloat4('felForm', this.share, 0, 0, 0); }
  getCustomCode(type: string, shaderLanguage?: number): Nullable<Record<string, string>> { if (shaderLanguage === 1) return null; return type === 'fragment' ? { CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: CODE } : null; }
}
RegisterClass('BABYLON.SkinFormPlugin', SkinFormPlugin);   // Material.clone builds plugins by name

/** Give a skin its share of the light for the tone it wears (a screen colour). A skin that never was deep gets no plugin at all. */
export function applySkinForm(mat: PBRMaterial, tone: Pick<Color3, 'r' | 'g' | 'b'>, scene: { metadata?: unknown }): void {
  applySkinFormAt(mat, 0.2126 * light(tone.r) + 0.7152 * light(tone.g) + 0.0722 * light(tone.b), scene);
}
/** The same by the skin's own light (0 to 1), for a body that wears its own photograph (skinOthers.ts). */
export function applySkinFormAt(mat: PBRMaterial, lum: number, scene: { metadata?: unknown }): void {
  const share = formShare(lum) * skinFormAsked(scene), has = mat.pluginManager?.getPlugin<SkinFormPlugin>(SKIN_FORM_PLUGIN) ?? null;
  if (has) has.share = share; else if (share > 0) new SkinFormPlugin(mat).share = share;
}
