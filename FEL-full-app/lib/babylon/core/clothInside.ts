// clothInside — the inside of a gi's sleeve, and the cloth folded under its arm, in the gi's own colour (lane/cloth-bar, 2026-12-29; with `art.clothGi`, on no other garment).
//
// WHY. A pale grey patch lay under a folded arm, on the red gi most of all. The bones stretch the cloth there and its stored normals end up pointing away from the camera, as they do on
// the inside of any cloth. The edge light and the sheen (felCyanRim.ts, the material's own) read a normal turned away as an edge, and painted it white.
// WHAT. The triangle itself knows which way it faces. Where it faces the camera and the stored normal does not, that normal is turned back toward the camera, and the cloth is drawn a
// little darker: an inside, or a fold. The stored normal is turned and not replaced, because the triangle's own shows every facet of a phone's net (tried). At a real edge neither faces
// the camera, and the edge light stays. No picture, no uniform, no extra draw.
import { MaterialPluginBase, RegisterClass, ShaderLanguage } from '@babylonjs/core';
import type { Material, Nullable } from '@babylonjs/core';

/** How much darker an inside is than the outside. assumption: by eye. */
export const INSIDE_SHADE = 0.74;
/** As cosines to the camera (1 square on, 0 edge on, below 0 turned away). A stored normal is turned away: not at all from the first, wholly at the second. */
export const INSIDE_NORMAL = [0.35, 0] as const;
/** A triangle faces the camera: not at all up to the first, wholly from the second. */
export const INSIDE_FACE = [0.25, 0.6] as const;
/** A stored normal this far turned away is an inside whatever its triangle does (nearly edge on, a dark gi still showed a pale sliver): not at all from the first, wholly at the second. */
export const INSIDE_SURE = [-0.02, -0.25] as const;
/** How squarely a turned normal faces the camera in the end. assumption: by eye. */
export const INSIDE_TURN = 0.6;
const ease = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Pure: the shader's own rule. How much of an inside a point is. */
export const insideShare = (stored: number, triangle: number): number => Math.max(1 - ease(INSIDE_SURE[1], INSIDE_SURE[0], stored), (1 - ease(INSIDE_NORMAL[1], INSIDE_NORMAL[0], stored)) * ease(INSIDE_FACE[0], INSIDE_FACE[1], Math.abs(triangle)));

const PLUGIN = 'FELClothInside';
export class ClothInsidePlugin extends MaterialPluginBase {
  private on = false;
  // before the ramp and the edge light, which read the normal it leaves
  constructor(material: Material) { super(material, PLUGIN, 90, { FEL_CLOTH_INSIDE: false }); }
  get isEnabled(): boolean { return this.on; }
  set isEnabled(v: boolean) { if (this.on === v) return; this.on = v; this.markAllDefinesAsDirty(); this._enable(v); }
  getClassName(): string { return 'ClothInsidePlugin'; }
  isCompatible(lang: ShaderLanguage): boolean { return lang === ShaderLanguage.GLSL; }
  /** A tint clones the material: the clone is the same cloth. */
  copyTo(other: MaterialPluginBase): void { (other as ClothInsidePlugin).isEnabled = this.on; }
  prepareDefines(d: Record<string, unknown>): void { d.FEL_CLOTH_INSIDE = this.on; }
  getCustomCode(type: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (type !== 'fragment' || lang === ShaderLanguage.WGSL) return null;
    return { CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        #ifdef FEL_CLOTH_INSIDE
        {
          vec3 felT = cross(dFdx(vPositionW), dFdy(vPositionW)); float felQ = abs(dot(felT, viewDirectionW)) / max(length(felT), 1e-12), felD = dot(normalW, viewDirectionW);
          float felK = (1.0 - smoothstep(${INSIDE_NORMAL[1].toFixed(3)}, ${INSIDE_NORMAL[0].toFixed(3)}, felD)) * smoothstep(${INSIDE_FACE[0].toFixed(3)}, ${INSIDE_FACE[1].toFixed(3)}, felQ);
          felK = max(felK, 1.0 - smoothstep(${INSIDE_SURE[1].toFixed(3)}, ${INSIDE_SURE[0].toFixed(3)}, felD));
          normalW = normalize(normalW + viewDirectionW * (${INSIDE_TURN.toFixed(3)} - felD) * felK); surfaceAlbedo *= mix(1.0, ${INSIDE_SHADE.toFixed(3)}, felK);
        }
        #endif
      ` };
  }
}
// a cloned material builds its plugins again by class name
RegisterClass('BABYLON.ClothInsidePlugin', ClothInsidePlugin);
export function insideOn(mat: Material): ClothInsidePlugin { const p = (mat.pluginManager?.getPlugin(PLUGIN) as ClothInsidePlugin | null) ?? new ClothInsidePlugin(mat); p.isEnabled = true; return p; }
