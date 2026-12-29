/**
 * SEE PAST WHAT HIDES YOU (lane/monster-bar, knob story.seeThrough; on since lane/ch2-light, 2026-12-28). The adventure camera comes in short of a wall
 * (camera.ts clearViewEye). A thin post it does not: pulled in and out by every post, the eye would pump. So a hoop, or a run of chain-link
 * fence with its posts, that stands between the eye and the player fades out, all of it together, and comes back when the way is clear. The camera does not move and nothing in the court
 * is moved; its rim is still there to be played on. No draw, no texture, no sorting: the fade is a fine screen for a sixth of a second, and
 * once it is out there is no edge to see.
 *
 * `seeThrough(mesh, mat, things)` puts the term on a merged mesh and names the things in it that may go (a hoop: its middle, its half width
 * and depth); the mode says each frame where the eye and the player are (`aimSeeThrough`). WebGPU (WGSL): nothing is added.
 */
import { MaterialPluginBase, RegisterClass, ShaderLanguage } from '@babylonjs/core';
import type { AbstractEngine, AbstractMesh, Material, Nullable, Scene, SubMesh, UniformBuffer } from '@babylonjs/core';

/** story.seeThrough: 1 = a hoop or a fence between the camera and you fades out; 0 = it hides you (before this lane). */
export const STORY_SEE_THROUGH = 1;
/** How near the line from the eye to the player counts as in the way (m), how much nearer one must be to go than to come back (m), how fast it goes (s). [new, this lane; looks only] */
export const SEE = { near: 0.9, hold: 0.35, sec: 0.16 } as const;
/** A run of fence is long: it goes only when the line to the player crosses it, not when he stands beside it. How thick its box is, half (m): its posts are in it. [new, lane/ch2-light] */
export const FENCE_NEAR = 0, FENCE_HALF = 0.12;

export interface Thing { x: number; z: number; w: number; d: number }
const AIM = { ex: 0, ez: 0, cx: 0, cz: 0, cut: true };
/** A camera that jumps this far in a frame (m) has cut: nothing fades over a cut. */
const CUT_M = 2.5;
export function aimSeeThrough(eye: { x: number; z: number }, feet: { x: number; z: number }): void { AIM.cut = Math.hypot(eye.x - AIM.ex, eye.z - AIM.ez) > CUT_M; AIM.ex = eye.x; AIM.ez = eye.z; AIM.cx = feet.x; AIM.cz = feet.z; }
/** Does `t` stand between the eye and the player (its box, grown by `by` m, crossed by the line)? Seen from above. */
export function between(t: Thing, by: number): boolean {
  const dx = AIM.cx - AIM.ex, dz = AIM.cz - AIM.ez; if (dx * dx + dz * dz < 0.01) return false;
  let a = 0, b = 1; for (const [p, v, c, h] of [[AIM.ex, dx, t.x, t.w + by], [AIM.ez, dz, t.z, t.d + by]]) {
    if (Math.abs(v) < 1e-6) { if (Math.abs(p - c) > h) return false; continue; }
    const q = (c - h - p) / v, r = (c + h - p) / v; a = Math.max(a, Math.min(q, r)); b = Math.min(b, Math.max(q, r));
  }
  return a <= b;
}

const PLUGIN = 'FELSeeThrough';
export class SeeThroughPlugin extends MaterialPluginBase {
  private on = false;
  /** The thing that is going or gone: its box (x, z, half width, half depth), and how far gone (0..1). */
  readonly gone = [0, 0, 0, 0]; much = 0;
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
      if (felSeeB.x > 0.0 && vPositionW.y > 0.1 && abs(vPositionW.x - felSeeA.x) < felSeeA.z && abs(vPositionW.z - felSeeA.y) < felSeeA.w
        && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) < felSeeB.x) discard;
      #endif` };
  }
  hardBindForSubMesh(ubo: UniformBuffer, _scene: Scene, _engine: AbstractEngine, _subMesh: SubMesh): void {
    if (!this.on) return;
    ubo.updateFloat4('felSeeA', this.gone[0], this.gone[1], this.gone[2], this.gone[3]); ubo.updateFloat4('felSeeB', this.much, 0, 0, 0);
  }
}
RegisterClass('BABYLON.SeeThroughPlugin', SeeThroughPlugin);

/** These things of a merged mesh fade when they stand between the camera and the player. `sync` once a frame; `hidden` while one is not whole. */
export function seeThrough(_mesh: AbstractMesh, mat: Material, things: readonly Thing[], near: number = SEE.near): { sync(dt: number): void; hidden(): boolean } {
  const p = (mat.pluginManager?.getPlugin(PLUGIN) as SeeThroughPlugin | null) ?? new SeeThroughPlugin(mat); p.isEnabled = true; let of: Thing | null = null;
  return {
    sync(dt) {
      const stays = !!of && between(of, near + SEE.hold);
      p.much = Math.min(1, Math.max(0, p.much + (AIM.cut ? (stays ? 1 : -1) : (stays ? dt : -dt) / SEE.sec)));
      if (p.much <= 0) { of = things.find((t) => between(t, near)) ?? null; if (of) { p.gone[0] = of.x; p.gone[1] = of.z; p.gone[2] = of.w; p.gone[3] = of.d; if (AIM.cut) p.much = 1; } }
    },
    hidden: () => p.much > 0,
  };
}
