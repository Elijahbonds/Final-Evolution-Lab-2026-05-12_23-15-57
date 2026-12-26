/**
 * SEE THROUGH WHAT HIDES YOU (lane/monster-bar, knob story.seeThrough, ships 0). The adventure camera comes in short of a wall
 * (camera.ts clearViewEye). A thin post it does not: pulled in and out by every post, the eye would pump. So a post between the eye and the
 * player is drawn with holes instead: every pixel of it that lies inside a cone from the eye to the player is left out, but for one in
 * twelve, softly at the cone's edge. The camera does not move and nothing in the court is moved. No draw, no texture, no sorting.
 *
 * `seeThrough(mesh, mat)` puts the term on a material; the cone's numbers are written once a frame by the mode (`aimSeeThrough`), how strongly
 * a mesh gives way by whoever owns it. WebGPU (WGSL): nothing is added, the post stays whole.
 */
import { MaterialPluginBase, RegisterClass, ShaderLanguage } from '@babylonjs/core';
import type { AbstractEngine, AbstractMesh, Material, Nullable, Scene, SubMesh, UniformBuffer } from '@babylonjs/core';

/** story.seeThrough: 1 = what stands between the camera and you is drawn with holes; 0 = it hides you (before this lane). */
export const STORY_SEE_THROUGH = 0;
/** The cone's half width at the player and at the eye (m), and how much of it is left standing. [new, this lane; looks only] */
export const SEE = { atPlayer: 1.7, atEye: 0.3, left: 0.08 } as const;

/** Where the eye is and where the player's chest is, this frame (one player, one camera). */
const AIM = { ex: 0, ey: 0, ez: 0, cx: 0, cy: 1.2, cz: 0 };
export function aimSeeThrough(eye: { x: number; y: number; z: number }, feet: { x: number; y: number; z: number }): void {
  AIM.ex = eye.x; AIM.ey = eye.y; AIM.ez = eye.z; AIM.cx = feet.x; AIM.cy = feet.y + 1.2; AIM.cz = feet.z;
}
/** How much of a point is left out (0 none, 1 all but `left`), seen from above: the shader's own sum, for the tests. */
export function givesWay(p: { x: number; y: number; z: number }): number {
  const dx = AIM.cx - AIM.ex, dz = AIM.cz - AIM.ez, l2 = dx * dx + dz * dz; if (l2 < 0.01 || p.y < AIM.cy - 1) return 0;   // the floor stays
  const u = ((p.x - AIM.ex) * dx + (p.z - AIM.ez) * dz) / l2; if (u <= 0 || u >= 1) return 0;
  const d = Math.hypot(p.x - AIM.ex - dx * u, p.z - AIM.ez - dz * u), r = SEE.atEye + (SEE.atPlayer - SEE.atEye) * u, s = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  return (1 - s(r * 0.7, r, d)) * (1 - s(0.88, 1, u));
}

const HOW = new WeakMap<AbstractMesh, { way: number }>(), PLUGIN = 'FELSeeThrough';
export class SeeThroughPlugin extends MaterialPluginBase {
  private on = false;
  constructor(material: Material) { super(material, PLUGIN, 285, { FEL_SEE: false }); this.registerForExtraEvents = true; }
  get isEnabled(): boolean { return this.on; }
  set isEnabled(v: boolean) { if (this.on === v) return; this.on = v; this.markAllDefinesAsDirty(); this._enable(v); }
  getClassName(): string { return 'SeeThroughPlugin'; }
  isCompatible(): boolean { return true; }
  prepareDefines(defines: Record<string, unknown>): void { defines.FEL_SEE = this.on; }
  getUniforms(lang?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; fragment: string } {
    return { ubo: [{ name: 'felSeeA', size: 4, type: 'vec4' }, { name: 'felSeeB', size: 4, type: 'vec4' }], fragment: lang === ShaderLanguage.WGSL ? '' : '#ifdef FEL_SEE\nuniform vec4 felSeeA;\nuniform vec4 felSeeB;\n#endif\n' };
  }
  getCustomCode(shaderType: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (lang === ShaderLanguage.WGSL || shaderType !== 'fragment') return null;
    return { CUSTOM_FRAGMENT_MAIN_BEGIN: `
      #ifdef FEL_SEE
      if (felSeeA.w > 0.0 && vPositionW.y > felSeeB.y - 1.0) {
        vec2 felSd = felSeeB.xz - felSeeA.xz; vec2 felSp = vPositionW.xz - felSeeA.xz; float felSu = dot(felSp, felSd) / max(dot(felSd, felSd), 0.01);
        if (felSu > 0.0 && felSu < 1.0) {
          float felSr = mix(${SEE.atEye.toFixed(2)}, ${SEE.atPlayer.toFixed(2)}, felSu);
          float felSg = (1.0 - smoothstep(felSr * 0.7, felSr, length(felSp - felSd * felSu))) * (1.0 - smoothstep(0.88, 1.0, felSu)) * felSeeA.w;
          if (fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) < felSg * ${(1 - SEE.left).toFixed(2)}) discard;
        }
      }
      #endif` };
  }
  hardBindForSubMesh(ubo: UniformBuffer, _scene: Scene, _engine: AbstractEngine, subMesh: SubMesh): void {
    if (!this.on) return;
    ubo.updateFloat4('felSeeA', AIM.ex, AIM.ey, AIM.ez, HOW.get(subMesh.getMesh())?.way ?? 0); ubo.updateFloat4('felSeeB', AIM.cx, AIM.cy, AIM.cz, 0);
  }
}
RegisterClass('BABYLON.SeeThroughPlugin', SeeThroughPlugin);

/** This mesh gives way when it stands between the camera and the player: `way` 1 = fully, 0 = not (to be written by its owner). */
export function seeThrough(mesh: AbstractMesh, mat: Material, way = 1): { way: number } {
  const p = (mat.pluginManager?.getPlugin(PLUGIN) as SeeThroughPlugin | null) ?? new SeeThroughPlugin(mat); p.isEnabled = true;
  const h = HOW.get(mesh) ?? { way }; h.way = way; HOW.set(mesh, h); return h;
}
