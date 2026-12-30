/**
 * NATURE SET: the ground. Sand, grass, dirt and paving on one mesh in one draw, blended where they meet.
 *
 *   blend     a control picture says how much of each surface lies at a place; at an edge the surfaces' own HEIGHTS
 *             decide the line, so grass comes up through the joints of the paving first and sand lies in the hollows of
 *             the dirt, instead of one picture fading into the next
 *   relief    the mesh itself rolls gently (flat under paving); on a computer two normal pictures add the grain, ripples,
 *             pebbles and joints; on a phone the late sun is painted into the colour instead
 *   shade     the trees' shade is in the control picture's alpha, thrown along the sun: no shadow map, no extra draw.
 *             On a computer it stirs with the wind
 *   repeats   a slow change of tone over tens of metres hides the 3 m repeat
 */
import { Effect, Mesh, ShaderMaterial, Vector3, Vector4, VertexData } from '@babylonjs/core';
import type { Observer, RawTexture, Scene } from '@babylonjs/core';
import { LATE_SUN, NATURE_BUDGET, natureOneOn, natureTierOf, type NatureLook, type NatureTier } from './natureOne';
import { LIGHT_GLSL, LOOK_UNIFORMS, bindLook, rawTexture } from './natureMaterial';
import { SURFACES, SURFACE_TILE_M, packNormals, paintControl, paintSurface, type Pixels, type ShadeCaster, type Surface, type SurfaceMix } from './naturePixels';
import { smooth } from './natureMath';
import { motionPolicy } from '@/lib/a11y/reducedMotion';

export interface NatureGroundOptions {
  /** The low corner and the size of the rectangle it covers (m). */
  x0: number; z0: number; width: number; depth: number;
  /** How much of each surface lies at a place. */
  surfaceAt: (x: number, z: number) => SurfaceMix;
  /** The ground's height at a place (m). Default: `rollingHeight(surfaceAt)`. */
  heightAt?: (x: number, z: number) => number;
  /** What throws shade on it (`castersOf(placements)`). */
  casters?: readonly ShadeCaster[];
  tier?: NatureTier; look?: NatureLook; force?: boolean;
}
export interface NatureGround {
  mesh: Mesh; tier: NatureTier;
  /** Its control picture and rectangle, for `field.takeShade`. */
  shade: { texture: RawTexture; rect: readonly [number, number, number, number] };
  heightAt(x: number, z: number): number; triangles: number; /** Texture memory it holds, bytes, mip chains included. */ textureBytes: number; dispose(): void }

/** How strongly a surface's own height moves the edge between two surfaces (0 = a plain fade). [TUNE] */
export const HEIGHT_BLEND = 0.75;
/** How deep the blend line is: smaller is crisper. */
export const BLEND_DEPTH = 0.16;

/** Gentle rises and hollows, flat wherever there is paving, dunes where there is sand. Pure. */
export function rollingHeight(surfaceAt: (x: number, z: number) => SurfaceMix): (x: number, z: number) => number {
  return (x, z) => {
    const m = surfaceAt(x, z), s = m.sand ?? 0, g = m.grass ?? 0, d = m.dirt ?? 0, p = m.paving ?? 0, t = s + g + d + p || 1, soft = 1 - smooth(0.02, 0.5, p / t);
    const roll = 0.34 * Math.sin(x * 0.071 + 1.3) * Math.sin(z * 0.053 + 0.4) + 0.12 * Math.sin(x * 0.19 + z * 0.23), dune = 0.2 * Math.sin(x * 0.31 + Math.sin(z * 0.11) * 2) * (s / t);
    return (roll + dune) * soft;
  };
}

/** The pure half of the shader's blend, for the tests: four weights and four heights in, four shares out. */
export function heightBlend(w: readonly number[], h: readonly number[]): number[] {
  const b = w.map((wi, i) => (wi + h[i] * HEIGHT_BLEND) * smooth(0, 0.1, wi)), top = Math.max(...b) - BLEND_DEPTH, k = b.map((v) => Math.max(0, v - top)), sum = k.reduce((a, v) => a + v, 0) || 1;
  return k.map((v) => v / sum);
}

const VERT = `precision highp float;
attribute vec3 position; attribute vec3 normal;
uniform mat4 world; uniform mat4 viewProjection; uniform vec4 gRect;
varying vec3 vPosW; varying vec3 vN; varying vec2 vCtl;
void main(void) {
  vec4 wp = world * vec4(position, 1.0);
  vPosW = wp.xyz; vN = normalize(mat3(world) * normal); vCtl = (wp.xz - gRect.xy) / gRect.zw;
  gl_Position = viewProjection * wp;
}`;

const FRAG = `precision highp float;
uniform sampler2D gSand; uniform sampler2D gGrass; uniform sampler2D gDirt; uniform sampler2D gPaving; uniform sampler2D gControl;
#ifdef NORMALS
uniform sampler2D gNormA; uniform sampler2D gNormB;
#endif
uniform vec4 gWind;
varying vec3 vPosW; varying vec3 vN; varying vec2 vCtl;
${LIGHT_GLSL}
float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x), f.y); }
void main(void) {
  vec2 uv = vPosW.xz / ${SURFACE_TILE_M.toFixed(1)};
  vec4 ctl = texture2D(gControl, vCtl);
  vec4 s = texture2D(gSand, uv), g = texture2D(gGrass, uv), d = texture2D(gDirt, uv), p = texture2D(gPaving, uv);
  vec4 w = vec4(ctl.rgb, max(0.0, 1.0 - ctl.r - ctl.g - ctl.b));
  vec4 b = (w + vec4(s.a, g.a, d.a, p.a) * ${HEIGHT_BLEND.toFixed(2)}) * smoothstep(0.0, 0.1, w);
  b = max(b - (max(max(b.x, b.y), max(b.z, b.w)) - ${BLEND_DEPTH.toFixed(2)}), 0.0); b /= (b.x + b.y + b.z + b.w);
  vec3 alb = s.rgb * b.x + g.rgb * b.y + d.rgb * b.z + p.rgb * b.w; alb *= alb;
  float macro = gNoise(vPosW.xz * 0.055) * 0.6 + gNoise(vPosW.xz * 0.21) * 0.4;
  alb *= 0.8 + 0.4 * macro;
  vec3 N = normalize(vN);
#ifdef NORMALS
  vec4 na = texture2D(gNormA, uv) * 2.0 - 1.0, nb = texture2D(gNormB, uv) * 2.0 - 1.0;
  vec2 nxy = na.xy * b.x + na.zw * b.y + nb.xy * b.z + nb.zw * b.w;
  N = normalize(vec3(N.x + nxy.x, N.y, N.z + nxy.y));
#endif
  float light = ctl.a;
#ifdef MOVING_SHADE
  vec2 stir = gWind.xy * (sin(gWind.w * 1.15 + vPosW.x * 0.31 + vPosW.z * 0.23) * 0.5 + sin(gWind.w * 4.3 + vPosW.x * 1.9) * 0.12) * gWind.z * 0.35;
  light = mix(light, texture2D(gControl, vCtl + stir / gRectSize).a, 0.6);
#endif
  float lit = max(dot(N, nSunTo), 0.0) * light;
  vec3 amb = nSky * (0.55 + 0.45 * N.y) + nBounce * 0.25;
  gl_FragColor = vec4(natureOut(alb * (nSun * lit + amb * (0.6 + 0.25 * light)), vPosW), 1.0);
}`;

const mipBytes = (px: Pixels): number => Math.round(px.w * px.h * 4 * 4 / 3);
const surfaces = new Map<string, { s: Surface[]; normals: Pixels[] | null }>();
/** The four surfaces at a tier's size, painted once for the page. */
export function surfacesOf(tier: NatureTier): { s: Surface[]; normals: Pixels[] | null } {
  let had = surfaces.get(tier); if (had) return had;
  const b = NATURE_BUDGET[tier], s = SURFACES.map((k) => paintSurface(k, b.groundPx, b.groundNormals ? 0.2 : 0.75));
  had = { s, normals: b.groundNormals ? [packNormals(s[0], s[1]), packNormals(s[2], s[3])] : null }; surfaces.set(tier, had); return had;
}
/** The control picture's side for a rectangle: 4 pixels a metre on a computer, 2 on a phone, a power of two, capped. */
export function controlSize(tier: NatureTier, width: number, depth: number): number {
  const want = Math.max(width, depth) * (tier === 'mobile' ? 2 : 4), cap = tier === 'mobile' ? 512 : 1024; let n = 64; while (n < want && n < cap) n *= 2; return n;
}

/** Lay the ground. Null while art.natureOne is 0 (unless forced). */
export function mountNatureGround(scene: Scene, o: NatureGroundOptions): NatureGround | null {
  if (!o.force && !natureOneOn()) return null;
  const tier = o.tier ?? natureTierOf(scene), budget = NATURE_BUDGET[tier], look = o.look ?? LATE_SUN, heightAt = o.heightAt ?? rollingHeight(o.surfaceAt);
  const nx = Math.max(2, Math.round(o.width / budget.groundCellM)), nz = Math.max(2, Math.round(o.depth / budget.groundCellM)), pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = o.x0 + (i / nx) * o.width, z = o.z0 + (j / nz) * o.depth, e = 0.5, dx = heightAt(x - e, z) - heightAt(x + e, z), dz = heightAt(x, z - e) - heightAt(x, z + e), l = Math.hypot(dx, 2 * e, dz);
    pos.push(x, heightAt(x, z), z); nor.push(dx / l, 2 * e / l, dz / l);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; idx.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); }
  const mesh = new Mesh('felNatureGround', scene), vd = new VertexData(); vd.positions = pos; vd.normals = nor; vd.indices = idx; vd.applyToMesh(mesh); mesh.isPickable = false;

  Effect.ShadersStore.felNatureGroundVertexShader = VERT;
  Effect.ShadersStore.felNatureGroundFragmentShader = FRAG.replace('gRectSize', `vec2(${o.width.toFixed(2)}, ${o.depth.toFixed(2)})`);
  const defines = [...(budget.groundNormals ? ['#define NORMALS'] : []), ...(budget.movingShade ? ['#define MOVING_SHADE'] : [])];
  const material = new ShaderMaterial('felNatureGround', scene, { vertex: 'felNatureGround', fragment: 'felNatureGround' }, {
    attributes: ['position', 'normal'], uniforms: ['world', 'viewProjection', 'gRect', 'gWind', ...LOOK_UNIFORMS], samplers: ['gSand', 'gGrass', 'gDirt', 'gPaving', 'gControl', 'gNormA', 'gNormB'], defines,
  });
  const painted = surfacesOf(tier), aniso = tier === 'mobile' ? 2 : 8, textures: RawTexture[] = []; let textureBytes = 0;
  const tex = (name: string, px: Pixels, wrap: boolean): RawTexture => { const t = rawTexture(scene, px, wrap, wrap ? aniso : 1); textures.push(t); material.setTexture(name, t); textureBytes += mipBytes(px); return t; };
  painted.s.forEach((s, i) => tex(['gSand', 'gGrass', 'gDirt', 'gPaving'][i], s.pixels, true));
  if (painted.normals) { tex('gNormA', painted.normals[0], true); tex('gNormB', painted.normals[1], true); }
  const cn = controlSize(tier, o.width, o.depth);
  const control = tex('gControl', paintControl(cn, o.x0, o.z0, o.width, o.depth, o.surfaceAt, o.casters ?? [], look.sunTo), false);
  material.setVector4('gRect', new Vector4(o.x0, o.z0, o.width, o.depth)); bindLook(material, look); mesh.material = material;
  let t = 0; const wind = new Vector4(look.wind[0], look.wind[1], motionPolicy().reduced ? 0 : look.windStrength, 0), eye = new Vector3();
  const tick = (): void => { t += Math.min(0.1, scene.getEngine().getDeltaTime() / 1000); wind.w = t; material.setVector4('gWind', wind); const cam = scene.activeCamera; if (cam) { eye.copyFrom(cam.globalPosition); material.setVector3('nEye', eye); } };
  tick(); const obs: Observer<Scene> | null = scene.onBeforeRenderObservable.add(tick);
  return { mesh, tier, heightAt, shade: { texture: control, rect: [o.x0, o.z0, o.width, o.depth] }, triangles: idx.length / 3, textureBytes, dispose() { scene.onBeforeRenderObservable.remove(obs); mesh.dispose(); material.dispose(); textures.forEach((x) => x.dispose()); } };
}
