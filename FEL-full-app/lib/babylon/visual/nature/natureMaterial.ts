/**
 * NATURE SET: one material for every plant and stone. One picture (the sheet), one shader, so a kind at a distance is a
 * single draw however many of it stand there (thin instances).
 *
 *   wind    in the vertex shader: the whole plant leans with the gusts by its `colour.a`, each leaf flutters by its
 *           `uv2`; every plant starts at its own moment (from where it stands), so a row never moves as one
 *   light   the late sun, wrapped round the leaves; sky from above and warm ground light from below; where the sun is
 *           behind a leaf it glows through
 *   haze    its own, in the look's colour: the scene's fog is not read
 *
 * GLSL only, as every shader here (this project does not run WebGPU). No shadow map is read or written: the crown's own
 * shade is painted into the vertex tints, and the shade on the ground is the ground's (natureGround.ts).
 */
import { Effect, RawTexture, ShaderMaterial, Texture, Vector2, Vector3, Vector4 } from '@babylonjs/core';
import type { Observer, Scene } from '@babylonjs/core';
import { motionPolicy, onMotionChange } from '@/lib/a11y/reducedMotion';
import { paintAtlas, type Pixels } from './naturePixels';
import { LATE_SUN, NATURE_BUDGET, type NatureLook, type NatureTier } from './natureOne';

/** How far the top of a plant with `colour.a` = 1 moves in a full wind (m), and a leaf with `uv2.x` = 1. [TUNE] */
export const SWAY_M = 0.85;
export const FLUTTER_M = 0.07;
/** With reduced motion asked for, the wind is this share of itself: a breath, not a sway. */
export const CALM_WIND = 0.12;

const VERT = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec2 uv; attribute vec2 uv2; attribute vec4 color;
#include<instancesDeclaration>
uniform mat4 viewProjection; uniform vec4 nWind;
varying vec2 vUV; varying vec3 vN; varying vec3 vTint; varying vec3 vPosW; varying vec2 vLeaf;
void main(void) {
#include<instancesVertex>
  vec4 wp = finalWorld * vec4(position, 1.0);
  vec3 origin = vec3(finalWorld[3][0], finalWorld[3][1], finalWorld[3][2]);
  float ph = origin.x * 0.31 + origin.z * 0.23, t = nWind.w;
  float gust = 0.6 + 0.4 * sin(t * 0.55 + ph * 0.35);
  float bend = 0.55 + 0.5 * sin(t * 1.15 + ph) + 0.2 * sin(t * 2.4 + ph * 1.7);
  float amt = color.a * nWind.z * gust;
  wp.xz += nWind.xy * (bend * amt * ${SWAY_M.toFixed(3)});
  wp.y -= bend * amt * amt * 0.12;
  float fl = uv2.x * nWind.z * gust, f = sin(t * 4.3 + uv2.y * 6.2832 + wp.x * 0.9 + wp.z * 0.7);
  wp.y += f * fl * ${FLUTTER_M.toFixed(3)}; wp.xz += nWind.xy * (f * fl * ${(FLUTTER_M * 0.7).toFixed(3)});
  float id = fract(sin(dot(origin.xz, vec2(12.9898, 78.233))) * 43758.5453);
  vTint = color.rgb * vec3(0.9 + 0.16 * id, 0.92 + 0.12 * fract(id * 7.0), 0.9 + 0.1 * fract(id * 13.0));
  vN = normalize(mat3(finalWorld) * normal); vUV = uv; vPosW = wp.xyz; vLeaf = vec2(step(0.001, uv2.x), wp.y - origin.y);
  gl_Position = viewProjection * wp;
}`;

/** The light shared by the plants and the ground: late sun, sky, bounce, haze, then to the screen. */
export const LIGHT_GLSL = `
uniform vec3 nSunTo; uniform vec3 nSun; uniform vec3 nSky; uniform vec3 nBounce; uniform vec3 nHaze; uniform vec2 nHazeRange; uniform vec3 nEye;
vec3 natureOut(vec3 lit, vec3 posW) {
  float d = length(nEye - posW), hz = clamp((d - nHazeRange.x) / (nHazeRange.y - nHazeRange.x), 0.0, 1.0);
  lit = mix(lit, nHaze, hz * hz * (3.0 - 2.0 * hz) * 0.9);
  vec3 x = lit * 0.72; x = clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  return pow(x, vec3(0.4545));
}`;

const FRAG = `precision highp float;
uniform sampler2D nAtlas; uniform sampler2D nShade; uniform vec4 nShadeRect;
varying vec2 vUV; varying vec3 vN; varying vec3 vTint; varying vec3 vPosW; varying vec2 vLeaf;
${LIGHT_GLSL}
void main(void) {
  vec4 tx = texture2D(nAtlas, vUV);
  if (tx.a < 0.4) discard;
  vec3 alb = tx.rgb * tx.rgb * vTint * vTint;
  vec3 N = normalize(vN), V = normalize(nEye - vPosW);
  float leaf = vLeaf.x, ndl = dot(N, nSunTo), lit = mix(max(ndl, 0.0), pow(ndl * 0.5 + 0.5, 1.6), leaf * 0.75);
  lit *= 1.0 - 0.42 * leaf * step(dot(N, V), 0.0);
  // what stands low takes the shade that lies on the ground there (the ground's own picture); a crown does not
  float shade = mix(texture2D(nShade, (vPosW.xz - nShadeRect.xy) / nShadeRect.zw).a, 1.0, smoothstep(0.6, 2.6, vLeaf.y));
  lit *= shade;
  float through = pow(max(dot(-V, nSunTo), 0.0), 3.0) * leaf * (0.35 + 0.65 * max(-ndl, 0.0)) * shade;
  vec3 amb = mix(nBounce, nSky, N.y * 0.5 + 0.5) * (0.6 + 0.25 * shade);
  vec3 c = alb * (nSun * lit + amb) + alb * nSun * vec3(1.25, 1.1, 0.35) * through;
  gl_FragColor = vec4(natureOut(c, vPosW), 1.0);
}`;

export function rawTexture(scene: Scene, px: Pixels, wrap: boolean, aniso: number): RawTexture {
  const t = RawTexture.CreateRGBATexture(px.data, px.w, px.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  t.wrapU = t.wrapV = wrap ? Texture.WRAP_ADDRESSMODE : Texture.CLAMP_ADDRESSMODE; t.anisotropicFilteringLevel = aniso; return t;
}

/** Hand the look's light to a nature shader. */
export function bindLook(m: ShaderMaterial, look: NatureLook): void {
  m.setVector3('nSunTo', new Vector3(...look.sunTo)); m.setVector3('nSun', new Vector3(...look.sun)); m.setVector3('nSky', new Vector3(...look.sky));
  m.setVector3('nBounce', new Vector3(...look.bounce)); m.setVector3('nHaze', new Vector3(...look.haze)); m.setVector2('nHazeRange', new Vector2(look.hazeFrom, look.hazeTo));
}
export const LOOK_UNIFORMS = ['nSunTo', 'nSun', 'nSky', 'nBounce', 'nHaze', 'nHazeRange', 'nEye'];

export interface NatureMaterial {
  material: ShaderMaterial; atlas: RawTexture; look: NatureLook;
  /** Seconds of wind so far. */ time(): number;
  /** The shade that lies on the ground (the ground's control picture and the rectangle it covers), for what stands low. Null: open sun. */
  setShade(shade: { texture: RawTexture; rect: readonly [number, number, number, number] } | null): void;
  release(): void;
}
interface Kept extends NatureMaterial { users: number; obs: Observer<Scene> | null }
const kept = new WeakMap<Scene, Kept>();
const atlasPixels = new Map<number, Pixels>();
/** The sheet's pixels at a size, painted once for the page. */
export function atlasOf(size: number): Pixels { let p = atlasPixels.get(size); if (!p) { p = paintAtlas(size); atlasPixels.set(size, p); } return p; }

/** The scene's one nature material. Every field in the scene shares it; `release()` it when a field goes, and the last one frees it. */
export function natureMaterialFor(scene: Scene, tier: NatureTier, look: NatureLook = LATE_SUN): NatureMaterial {
  const had = kept.get(scene); if (had) { had.users++; return had; }
  Effect.ShadersStore.felNatureVertexShader = VERT; Effect.ShadersStore.felNatureFragmentShader = FRAG;
  const material = new ShaderMaterial('felNature', scene, { vertex: 'felNature', fragment: 'felNature' }, {
    attributes: ['position', 'normal', 'uv', 'uv2', 'color'], uniforms: ['world', 'viewProjection', 'nWind', 'nShadeRect', ...LOOK_UNIFORMS], samplers: ['nAtlas', 'nShade'], needAlphaBlending: false,
  });
  material.backFaceCulling = false;
  const atlas = rawTexture(scene, atlasOf(NATURE_BUDGET[tier].atlasPx), false, tier === 'mobile' ? 1 : 4);
  material.setTexture('nAtlas', atlas); bindLook(material, look);
  const open = rawTexture(scene, { w: 1, h: 1, data: new Uint8Array([255, 255, 255, 255]) }, false, 1);
  material.setTexture('nShade', open); material.setVector4('nShadeRect', new Vector4(0, 0, 1, 1));
  let t = 0, calm = motionPolicy().reduced; const offMotion = onMotionChange(() => { calm = motionPolicy().reduced; });
  const wind = new Vector4(look.wind[0], look.wind[1], look.windStrength, 0), eye = new Vector3();
  const tick = (): void => {
    t += Math.min(0.1, scene.getEngine().getDeltaTime() / 1000); wind.z = look.windStrength * (calm ? CALM_WIND : 1); wind.w = t;
    material.setVector4('nWind', wind); const cam = scene.activeCamera; if (cam) { eye.copyFrom(cam.globalPosition); material.setVector3('nEye', eye); }
  };
  tick();
  const k: Kept = {
    material, atlas, look, users: 1, obs: scene.onBeforeRenderObservable.add(tick), time: () => t,
    setShade(sh) { material.setTexture('nShade', sh ? sh.texture : open); material.setVector4('nShadeRect', sh ? new Vector4(...sh.rect) : new Vector4(0, 0, 1, 1)); },
    release() { if (--k.users > 0) return; offMotion(); scene.onBeforeRenderObservable.remove(k.obs); material.dispose(); atlas.dispose(); open.dispose(); kept.delete(scene); },
  };
  kept.set(scene, k); return k;
}
