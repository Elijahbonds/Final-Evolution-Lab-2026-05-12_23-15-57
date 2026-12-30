/**
 * STREET SET: one material for every piece. The nature set's light (late sun, sky, ground bounce, haze, the same curve
 * to the screen), so furniture and trees sit in one picture; plus what plants do not have: a shine on metal, enamel and
 * glass (`uv2.x`), and glass that glows by itself (`uv2.y`, a lamp). Nothing moves: no wind is read.
 * What stands low takes the shade lying on the ground there, as the plants do. GLSL only. No shadow map.
 */
import { Effect, ShaderMaterial, Vector3, Vector4 } from '@babylonjs/core';
import type { Observer, RawTexture, Scene } from '@babylonjs/core';
import { LIGHT_GLSL, LOOK_UNIFORMS, bindLook, rawTexture } from '../nature/natureMaterial';
import { LATE_SUN, type NatureLook, type NatureTier } from '../nature/natureOne';
import type { Pixels } from '../nature/naturePixels';
import { LAMP_GLOW_LATE, STREET_BUDGET } from './streetOne';
import { paintStreetAtlas } from './streetPixels';

const VERT = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec2 uv; attribute vec2 uv2; attribute vec4 color;
#include<instancesDeclaration>
uniform mat4 viewProjection;
varying vec2 vUV; varying vec3 vN; varying vec3 vTint; varying vec3 vPosW; varying vec3 vMat;
void main(void) {
#include<instancesVertex>
  vec4 wp = finalWorld * vec4(position, 1.0);
  vN = normalize(mat3(finalWorld) * normal); vUV = uv; vPosW = wp.xyz; vTint = color.rgb; vMat = vec3(uv2, wp.y - finalWorld[3][1]);
  gl_Position = viewProjection * wp;
}`;
const FRAG = `precision highp float;
uniform sampler2D sAtlas; uniform sampler2D nShade; uniform vec4 nShadeRect; uniform float sGlow;
varying vec2 vUV; varying vec3 vN; varying vec3 vTint; varying vec3 vPosW; varying vec3 vMat;
${LIGHT_GLSL}
void main(void) {
  vec4 tx = texture2D(sAtlas, vUV);
  if (tx.a < 0.4) discard;
  vec3 alb = tx.rgb * tx.rgb * vTint * vTint;
  vec3 N = normalize(vN), V = normalize(nEye - vPosW); if (dot(N, V) < 0.0) N = -N;
  float shade = mix(texture2D(nShade, (vPosW.xz - nShadeRect.xy) / nShadeRect.zw).a, 1.0, smoothstep(1.2, 3.2, vMat.z));
  float ndl = max(dot(N, nSunTo), 0.0) * shade, gloss = vMat.x;
  vec3 amb = mix(nBounce, nSky, N.y * 0.5 + 0.5) * (0.6 + 0.25 * shade);
  vec3 H = normalize(nSunTo + V); float nh = max(dot(N, H), 0.0), fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);
  vec3 spec = nSun * (pow(nh, mix(12.0, 90.0, gloss)) * gloss * 1.4 * ndl) + mix(nBounce, nSky, clamp(reflect(-V, N).y * 0.5 + 0.5, 0.0, 1.0)) * gloss * (0.12 + 0.5 * fres);
  vec3 c = alb * (nSun * ndl + amb) * (1.0 - 0.35 * gloss) + spec + tx.rgb * tx.rgb * vMat.y * sGlow * 5.0;
  gl_FragColor = vec4(natureOut(c, vPosW), 1.0);
}`;

export interface StreetMaterial {
  material: ShaderMaterial; atlas: RawTexture;
  /** How bright the lamps' glass is: 0 unlit, 1 night. */
  setGlow(k: number): void;
  setShade(shade: { texture: RawTexture; rect: readonly [number, number, number, number] } | null): void;
  release(): void;
}
interface Kept extends StreetMaterial { users: number; obs: Observer<Scene> | null }
const kept = new WeakMap<Scene, Kept>();
const pixels = new Map<number, Pixels>();
/** The street sheet's pixels at a size, painted once for the page. */
export function streetAtlasOf(size: number): Pixels { let p = pixels.get(size); if (!p) { p = paintStreetAtlas(size); pixels.set(size, p); } return p; }

/** The scene's one street material, shared and counted as the nature one is. */
export function streetMaterialFor(scene: Scene, tier: NatureTier, look: NatureLook = LATE_SUN): StreetMaterial {
  const had = kept.get(scene); if (had) { had.users++; return had; }
  Effect.ShadersStore.felStreetVertexShader = VERT; Effect.ShadersStore.felStreetFragmentShader = FRAG;
  const material = new ShaderMaterial('felStreet', scene, { vertex: 'felStreet', fragment: 'felStreet' }, {
    attributes: ['position', 'normal', 'uv', 'uv2', 'color'], uniforms: ['world', 'viewProjection', 'nShadeRect', 'sGlow', ...LOOK_UNIFORMS], samplers: ['sAtlas', 'nShade'], needAlphaBlending: false,
  });
  material.backFaceCulling = false;
  const atlas = rawTexture(scene, streetAtlasOf(STREET_BUDGET[tier].atlasPx), false, tier === 'mobile' ? 1 : 4);
  const open = rawTexture(scene, { w: 1, h: 1, data: new Uint8Array([255, 255, 255, 255]) }, false, 1);
  material.setTexture('sAtlas', atlas); material.setTexture('nShade', open); material.setVector4('nShadeRect', new Vector4(0, 0, 1, 1)); material.setFloat('sGlow', LAMP_GLOW_LATE); bindLook(material, look);
  const eye = new Vector3(), tick = (): void => { const cam = scene.activeCamera; if (cam) { eye.copyFrom(cam.globalPosition); material.setVector3('nEye', eye); } };
  tick();
  const k: Kept = {
    material, atlas, users: 1, obs: scene.onBeforeRenderObservable.add(tick),
    setGlow(g) { material.setFloat('sGlow', Math.max(0, Math.min(1, g))); },
    setShade(sh) { material.setTexture('nShade', sh ? sh.texture : open); material.setVector4('nShadeRect', sh ? new Vector4(...sh.rect) : new Vector4(0, 0, 1, 1)); },
    release() { if (--k.users > 0) return; scene.onBeforeRenderObservable.remove(k.obs); material.dispose(); atlas.dispose(); open.dispose(); kept.delete(scene); },
  };
  kept.set(scene, k); return k;
}
