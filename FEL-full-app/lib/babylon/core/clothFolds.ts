// clothFolds — the tailor's cloth close up, on computers (lane/cloth-bar, 2026-12-28; on with `art.clothTailored`, never on a phone).
//
// TWO THINGS, one material plugin, no extra draw and one extra picture a garment:
//   THE FOLDS ANSWER THE BODY. The simulation gives the cloth's folds standing, with the arms up, in a crouch and in a stride. The garment's
//     normal map holds the standing ones; one RGBA picture holds how two other states DIFFER from it (x and y of the normal, each around
//     0.5): for a top the arms up and the crouch, for shorts the thigh drawn up and the thigh trailing. How much of each shows is read off
//     the skeleton's own joints (arm against trunk, thigh against trunk), left and right apart by the side of the body a point lies on.
//   THE KNIT AT ITS TRUE SIZE. The garment's chart is its flat pattern, so its side is known in metres, and the weave is drawn from metres:
//     an eyelet every 2.6 mm on a jersey, a 1.1 mm rib on a T-shirt, a 1.7 mm twill on shorts. It fades out as a repeat nears a pixel and
//     leaves its average darkness behind, so nothing shimmers and the colour does not jump. (An older weave tiled on a made-up chart had
//     threads as wide as a finger and read as a crumpled towel.)
import { MaterialPluginBase, RegisterClass, ShaderLanguage } from '@babylonjs/core';
import type { AbstractEngine, AbstractMesh, BaseTexture, Material, Nullable, Scene, Skeleton, SubMesh, TransformNode, UniformBuffer } from '@babylonjs/core';
import { findBone } from '../anim/boneLookup';

export type ClothKind = 'jersey' | 'tee' | 'shorts' | 'joggers' | 'sweat';
/** Cloth on the legs folds with the thighs, cloth on the trunk with the arms and the crouch. */
const onLegs = (c: ClothKind): boolean => c === 'shorts' || c === 'joggers';
/** metres between two repeats of the weave, how deep it bites, how dark its holes are. assumption: sizes of real athletic cloth, depth by eye. */
export const KNIT: Readonly<Record<ClothKind, { pitch: number; bite: number; dark: number }>> = {
  jersey: { pitch: 0.0026, bite: 0.55, dark: 0.34 }, tee: { pitch: 0.0011, bite: 0.30, dark: 0.10 }, shorts: { pitch: 0.0017, bite: 0.30, dark: 0.12 },
  joggers: { pitch: 0.0012, bite: 0.22, dark: 0.08 }, sweat: { pitch: 0.0012, bite: 0.22, dark: 0.08 },
};
const ease = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const deg = 180 / Math.PI;
export interface FoldWeights { armL: number; armR: number; crouch: number; liftL: number; liftR: number; trailL: number; trailR: number }
type V3 = { x: number; y: number; z: number };
const sub = (a: V3, b: V3): V3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: V3, b: V3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const angle = (a: V3, b: V3): number => Math.acos(Math.min(1, Math.max(-1, dot(a, b) / (Math.hypot(a.x, a.y, a.z) * Math.hypot(b.x, b.y, b.z) || 1)))) * deg;
/** Pure: how much of each fold state shows, from where the joints are. An arm hanging is 0, straight up is 1; a thigh in line with the trunk is
 *  0, at a right angle to it 1; a thigh that trails behind the trunk by 35 degrees shows all of the stride's back folds. */
export function foldWeights(j: { hips: V3; chest: V3; armL: V3; elbowL: V3; armR: V3; elbowR: V3; thighL: V3; kneeL: V3; thighR: V3; kneeR: V3; foot: V3; toe: V3 }): FoldWeights {
  const down = sub(j.hips, j.chest), side = sub(j.thighL, j.thighR);
  // forward: square to the trunk and the hips' line, on the side the toes are (the game draws bodies mirrored, so the hands cannot say)
  const c: V3 = { x: down.y * side.z - down.z * side.y, y: down.z * side.x - down.x * side.z, z: down.x * side.y - down.y * side.x }, k = dot(sub(j.toe, j.foot), c) < 0 ? -1 : 1, fw: V3 = { x: c.x * k, y: c.y * k, z: c.z * k };
  const arm = (a: V3, b: V3) => ease(70, 155, angle(sub(b, a), down));
  const thigh = (a: V3, b: V3) => { const t = sub(b, a), up = angle(t, down); return { up, front: dot(t, fw) }; };
  const L = thigh(j.thighL, j.kneeL), R = thigh(j.thighR, j.kneeR), lift = (q: { up: number; front: number }) => (q.front >= 0 ? ease(18, 88, q.up) : 0), trail = (q: { up: number; front: number }) => (q.front < 0 ? ease(6, 35, q.up) : 0);
  return { armL: arm(j.armL, j.elbowL), armR: arm(j.armR, j.elbowR), crouch: Math.min(lift(L), lift(R)), liftL: lift(L), liftR: lift(R), trailL: trail(L), trailR: trail(R) };
}

const JOINTS = { hips: 'Hips', chest: 'Spine2', armL: 'LeftArm', elbowL: 'LeftForeArm', armR: 'RightArm', elbowR: 'RightForeArm', thighL: 'LeftUpLeg', kneeL: 'LeftLeg', thighR: 'RightUpLeg', kneeR: 'RightLeg', foot: 'LeftFoot', toe: 'LeftToeBase' } as const;
interface Read { nodes: Record<keyof typeof JOINTS, TransformNode> | null; frame: number; w: FoldWeights }
const NONE: FoldWeights = { armL: 0, armR: 0, crouch: 0, liftL: 0, liftR: 0, trailL: 0, trailR: 0 };
const reads = new WeakMap<Skeleton, Read>();
/** The weights of a body this frame: read once a frame whatever asks. */
function weightsOf(sk: Skeleton, scene: Scene): FoldWeights {
  let r = reads.get(sk);
  if (!r) {
    const nodes = Object.fromEntries(Object.entries(JOINTS).map(([k, b]) => [k, findBone(sk, b)?.getTransformNode() ?? null]));
    r = { nodes: Object.values(nodes).every(Boolean) ? nodes as Read['nodes'] : null, frame: -1, w: NONE }; reads.set(sk, r);
  }
  if (!r.nodes || r.frame === scene.getFrameId()) return r.w;
  r.frame = scene.getFrameId();
  r.w = foldWeights(Object.fromEntries(Object.entries(r.nodes).map(([k, n]) => [k, n.getAbsolutePosition()])) as unknown as Parameters<typeof foldWeights>[0]);
  return r.w;
}

const PLUGIN = 'FELClothFolds';
export class ClothFoldsPlugin extends MaterialPluginBase {
  cloth: ClothKind = 'jersey';
  /** the chart's side in metres, and one over the bind space's half width in which left turns into right */
  side = 1; middle = 25;
  private foldTex: Nullable<BaseTexture> = null; private on = false;
  constructor(material: Material) { super(material, PLUGIN, 262, { FEL_CLOTH_KNIT: false, FEL_CLOTH_FOLDS: false }); this.registerForExtraEvents = true; }   // lane/cloth-bar (2026-12-29): Babylon calls hardBindForSubMesh only on a plugin that asks for it. Without this the numbers below never reached the shader (a weave of pitch 0)
  get isEnabled(): boolean { return this.on; }
  set isEnabled(v: boolean) { if (this.on === v) return; this.on = v; this.markAllDefinesAsDirty(); this._enable(v); }
  get folds(): Nullable<BaseTexture> { return this.foldTex; }
  set folds(t: Nullable<BaseTexture>) { this.foldTex = t; this.markAllDefinesAsDirty(); }
  getClassName(): string { return 'ClothFoldsPlugin'; }
  isCompatible(lang: ShaderLanguage): boolean { return lang === ShaderLanguage.GLSL; }
  /** A tint clones the material (playerIdentity.cloneForTint): the clone is the same cloth, sharing the picture. */
  copyTo(other: MaterialPluginBase): void { const o = other as ClothFoldsPlugin; o.cloth = this.cloth; o.side = this.side; o.middle = this.middle; o.folds = this.foldTex; o.isEnabled = this.on; }
  prepareDefines(d: Record<string, unknown>): void { d.FEL_CLOTH_KNIT = this.on; d.FEL_CLOTH_FOLDS = this.on && !!this.foldTex; }
  getSamplers(s: string[]): void { s.push('felFoldTex'); }
  getActiveTextures(a: BaseTexture[]): void { if (this.foldTex) a.push(this.foldTex); }
  hasTexture(t: BaseTexture): boolean { return this.foldTex === t; }
  isReadyForSubMesh(): boolean { return !this.on || !this.foldTex || this.foldTex.isReady(); }
  getUniforms(): { ubo: { name: string; size: number; type: string }[]; vertex: string; fragment: string } {
    const ubo = [{ name: 'felFoldA', size: 4, type: 'vec4' }, { name: 'felKnit', size: 4, type: 'vec4' }, { name: 'felKnitB', size: 4, type: 'vec4' }], g = `\n#ifdef FEL_CLOTH_KNIT\n${ubo.map((u) => `uniform vec4 ${u.name};`).join('\n')}\n#endif\n`;
    return { ubo, vertex: g, fragment: g };
  }
  getCustomCode(type: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (lang === ShaderLanguage.WGSL) return null;
    if (type === 'vertex') return {
      CUSTOM_VERTEX_DEFINITIONS: `#ifdef FEL_CLOTH_KNIT\nvarying float vFelSide;\n#endif`,
      CUSTOM_VERTEX_MAIN_END: `#ifdef FEL_CLOTH_KNIT\nvFelSide = position.x * felKnitB.y;\n#endif`,
    };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        #ifdef FEL_CLOTH_KNIT
        varying float vFelSide;
        #endif
        #ifdef FEL_CLOTH_FOLDS
        uniform sampler2D felFoldTex;
        #endif
      `,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        #if defined(FEL_CLOTH_KNIT) && defined(ALBEDO)
        {
          vec2 q = vAlbedoUV, m = q * felKnit.x;                       // the flat pattern, in metres
          vec3 dpx = dFdx(vPositionW), dpy = dFdy(vPositionW); vec2 dux = dFdx(q), duy = dFdy(q);
          vec3 c1 = cross(dpy, normalW), c2 = cross(normalW, dpx), T = c1 * dux.x + c2 * duy.x, B = c1 * dux.y + c2 * duy.y;
          float inv = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); T *= inv; B *= inv;
          vec2 bend = vec2(0.0);
          #ifdef FEL_CLOTH_FOLDS
            vec4 f = texture2D(felFoldTex, q) * 2.0 - 1.0; float s = smoothstep(-1.0, 1.0, vFelSide);
            bend += f.xy * mix(felFoldA.y, felFoldA.x, s) + f.zw * mix(felFoldA.w, felFoldA.z, s);
          #endif
          vec2 r = m / max(felKnit.y, 1e-4), fw = max(abs(dFdx(r)), abs(dFdy(r))); float seen = 1.0 - smoothstep(0.22, 0.5, max(fw.x, fw.y)), hole, gx, gy;
          if (felKnitB.x < 0.5) {                                      // eyelets, every other row half a step on
            vec2 g = r; g.x += 0.5 * mod(floor(g.y), 2.0); vec2 e = fract(g) - 0.5; float d2 = dot(e, e); hole = exp(-d2 * 16.0); gx = 2.0 * e.x * hole * 4.0; gy = 2.0 * e.y * hole * 4.0;
          } else if (felKnitB.x < 1.5) {                               // a fine rib of small Vs
            float a = r.x * 6.2832, v = (r.y * 1.4 + abs(fract(r.x) - 0.5)) * 6.2832; hole = 0.5 - 0.25 * cos(a) - 0.25 * cos(v); gx = -0.6 * sin(a); gy = -0.4 * sin(v);
          } else {                                                     // twill: fine slanting lines
            float a = (r.x + r.y) * 6.2832; hole = 0.5 - 0.5 * cos(a); gx = gy = -0.45 * sin(a);
          }
          bend += vec2(gx, gy) * felKnit.z * seen;
          surfaceAlbedo *= 1.0 - felKnit.w * mix(felKnitB.x < 0.5 ? 0.19 : 0.5, hole, seen);
          normalW = normalize(normalW + (T * bend.x - B * bend.y) * felKnitB.z);
        }
        #endif
      `,
    };
  }
  hardBindForSubMesh(ubo: UniformBuffer, scene: Scene, _engine: AbstractEngine, subMesh: SubMesh): void {
    if (!this.on) return;
    const sk = (subMesh.getMesh() as AbstractMesh).skeleton, w = sk ? weightsOf(sk, scene) : NONE, k = KNIT[this.cloth];
    if (onLegs(this.cloth)) ubo.updateFloat4('felFoldA', w.liftL, w.liftR, w.trailL, w.trailR); else ubo.updateFloat4('felFoldA', w.armL, w.armR, w.crouch, w.crouch);
    ubo.updateFloat4('felKnit', this.side, k.pitch, k.bite, k.dark); ubo.updateFloat4('felKnitB', this.cloth === 'jersey' ? 0 : this.cloth === 'shorts' ? 2 : 1, this.middle, 1, 0);
    if (this.foldTex) ubo.setTexture('felFoldTex', this.foldTex);
  }
}
// a cloned material builds its plugins again by class name; unregistered, 1v1 does not load
RegisterClass('BABYLON.ClothFoldsPlugin', ClothFoldsPlugin);
export function foldsOn(mat: Material, cloth: ClothKind, side: number, picture: Nullable<BaseTexture>): ClothFoldsPlugin {
  const p = (mat.pluginManager?.getPlugin(PLUGIN) as ClothFoldsPlugin | null) ?? new ClothFoldsPlugin(mat);
  p.cloth = cloth; p.side = side; p.folds = picture; p.isEnabled = true; return p;
}
