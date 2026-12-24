// ONE LOOK'S SKY (lane/one-look, 2026-12-24; docs/ONE-LOOK.md) — the sky belongs to the place.
//
// Every backdrop is one of eight 1024-pixel photographs, and eleven venues share the roofed stadium: an indoor truss stood over a tennis
// court in daylight. In a one-look mode an OUTDOOR place whose photograph shows somewhere else gets this drawn sky on the dome it already
// has: the hour's gradient, slow clouds, the sun where the light comes from, and a horizon of the right kind (trees and hills, a coast, a
// town) that fades into the air. A photograph that does show the place stays (ONE_SKY_KEEP), and an INDOOR place keeps its interior.
//
// A material plugin on the dome's own StandardMaterial, as SkyDome's: no mesh, no draw, no pass. Phones run it too: its noise is one small
// generated texture read four to six times, not a noise function. Directions are taken from the EYE, so the horizon is the true one.
import { Color3, MaterialPluginBase, RawTexture, ShaderLanguage, Texture, Vector3 } from '@babylonjs/core';
import type { AbstractEngine, AbstractMesh, BaseTexture, Material, Nullable, Scene, SubMesh, UniformBuffer } from '@babylonjs/core';
import type { VenueMood } from './moods';
import type { QualityTier } from './QualityTier';
import { cells, noise } from '../visual/kitSurfaces';

/** What kind of place a scene stands in. The automatic check (scripts/probes/one-look/check.mts) holds the sky to it. */
export type PlaceKind = 'outdoor' | 'indoor' | 'snow' | 'studio';
export type Horizon = 'park' | 'coast' | 'town' | 'desert' | 'alps';
export interface OnePlace { kind: PlaceKind; horizon: Horizon }

/** By runtime mode id, then `mode@place`. A mode not listed is outdoors by a park, which is what most of the venues are. */
export const ONE_PLACES: Readonly<Record<string, OnePlace>> = {
  tennis: { kind: 'outdoor', horizon: 'park' }, 'tennis@clay': { kind: 'outdoor', horizon: 'desert' },
  football: { kind: 'outdoor', horizon: 'town' }, 'football@beach-bowl': { kind: 'outdoor', horizon: 'coast' }, 'football@dome-night': { kind: 'indoor', horizon: 'town' },
  golf: { kind: 'outdoor', horizon: 'coast' }, 'golf@desert': { kind: 'outdoor', horizon: 'desert' }, 'golf@alpine-dawn': { kind: 'outdoor', horizon: 'alps' },
  tiebreak: { kind: 'outdoor', horizon: 'park' }, tiebreak_v: { kind: 'outdoor', horizon: 'park' },
  soccer: { kind: 'outdoor', horizon: 'town' }, penalty: { kind: 'outdoor', horizon: 'town' },
  onevone: { kind: 'outdoor', horizon: 'coast' }, threevthree: { kind: 'outdoor', horizon: 'coast' }, threepoint: { kind: 'outdoor', horizon: 'coast' },
  baseball: { kind: 'outdoor', horizon: 'park' }, derby: { kind: 'outdoor', horizon: 'park' }, sprint: { kind: 'outdoor', horizon: 'park' },
  volleyball: { kind: 'outdoor', horizon: 'coast' }, 'volleyball@gym': { kind: 'indoor', horizon: 'town' }, surf: { kind: 'outdoor', horizon: 'coast' },
  snowboard_slalom: { kind: 'snow', horizon: 'park' }, bigair: { kind: 'snow', horizon: 'park' },
  dance: { kind: 'studio', horizon: 'town' }, brainbrawl: { kind: 'studio', horizon: 'town' }, who_scene_it: { kind: 'studio', horizon: 'town' },
};
export function onePlace(modeId: string | null | undefined, place?: string | null): OnePlace {
  return (modeId && place && ONE_PLACES[`${modeId}@${place}`]) || (modeId && ONE_PLACES[modeId]) || { kind: 'outdoor', horizon: 'park' };
}

/** What each shipped photograph shows (looked at, 2026-12-24; `neon` is misnamed: it is a skatepark at sunset). */
export const BAKE_SHOWS: Readonly<Record<string, PlaceKind>> = {
  beach: 'outdoor', ocean: 'outdoor', links: 'outdoor', neon: 'outdoor', city: 'outdoor', dojo: 'outdoor', mountains: 'snow', stadium: 'indoor', painted: 'outdoor',
};
/** Pure: does the drawn sky replace this place's photograph? Only outdoors: a roof stays a roof, a peak stays a peak. */
export function oneSkyDrawn(place: OnePlace): boolean { return place.kind === 'outdoor'; }

export interface SkyPalette {
  top: string; mid: string; horizon: string; ground: string; far: string; near: string;
  cloudLit: string; cloudShade: string; sun: string; cover: number; glow: number; stars: number; windows: number;
}
/** The hour's colours. Gamma-space, before the rig's tone mapping. */
export const SKY_PALETTES: Record<VenueMood, SkyPalette> = {
  daylight: { top: '#2f7cc8', mid: '#76b4e4', horizon: '#dcebf0', ground: '#7f9a72', far: '#8fb0bd', near: '#4d7355', cloudLit: '#ffffff', cloudShade: '#a9bccb', sun: '#fff1cf', cover: 0.46, glow: 0.35, stars: 0, windows: 0 },
  goldenHour: { top: '#2f7dbd', mid: '#8fc0dc', horizon: '#ffe3b4', ground: '#7f9148', far: '#9aa8a8', near: '#4c6636', cloudLit: '#fff4dc', cloudShade: '#c7a89a', sun: '#ffcf86', cover: 0.4, glow: 0.6, stars: 0, windows: 0.2 },
  overcast: { top: '#93a6b6', mid: '#bccad4', horizon: '#dde3e4', ground: '#87937c', far: '#a4b3b8', near: '#667a68', cloudLit: '#f1f4f5', cloudShade: '#93a1ad', sun: '#ffffff', cover: 0.72, glow: 0.08, stars: 0, windows: 0 },
  alpine: { top: '#2f74bd', mid: '#83b7e4', horizon: '#e4eef6', ground: '#c9d6e4', far: '#a9c0d8', near: '#6f8ca6', cloudLit: '#ffffff', cloudShade: '#b4c6d8', sun: '#fff4dc', cover: 0.4, glow: 0.3, stars: 0, windows: 0 },
  dusk: { top: '#2c3f66', mid: '#86828f', horizon: '#ffb070', ground: '#5f5148', far: '#9c7a72', near: '#40404a', cloudLit: '#ffc795', cloudShade: '#6d6a80', sun: '#ffb066', cover: 0.5, glow: 0.8, stars: 0.15, windows: 0.7 },
  nightGame: { top: '#0a1228', mid: '#16264a', horizon: '#3e5478', ground: '#101827', far: '#26375a', near: '#0e1628', cloudLit: '#50648c', cloudShade: '#16203a', sun: '#dfe9ff', cover: 0.4, glow: 0.25, stars: 0.8, windows: 1 },
  dojoWarm: { top: '#6a8fa6', mid: '#e2c49c', horizon: '#ffd9a0', ground: '#8f7d5e', far: '#bb9a80', near: '#5d5645', cloudLit: '#fff0d6', cloudShade: '#c4a08a', sun: '#ffd29a', cover: 0.42, glow: 0.5, stars: 0, windows: 0.1 },
  indoorArena: { top: '#20262e', mid: '#2f3842', horizon: '#4a5560', ground: '#2a3038', far: '#3a444e', near: '#262e36', cloudLit: '#4a5560', cloudShade: '#2a323a', sun: '#ffffff', cover: 0, glow: 0, stars: 0, windows: 0 },
};

/** Pure: the hour's colours over this place's land: by day a desert is sand, scrub and red rock, not a green park. */
export function placePalette(mood: VenueMood, horizon: Horizon): SkyPalette {
  const p = SKY_PALETTES[mood];
  return horizon === 'desert' && !/night|dusk|indoor/i.test(mood) ? { ...p, ground: '#b98f5e', near: '#8a744a', far: '#b58c74' } : horizon === 'alps' ? { ...p, far: '#8fa3bd' } : p;
}

/** Per horizon: the far range's and the near line's base height and rise (sine of elevation), how jagged the near line is, how much is sea, blocks (a town). */
export const HORIZONS: Record<Horizon, { far: [number, number]; near: [number, number]; rough: number; sea: number; blocks: number }> = {
  park: { far: [0.02, 0.085], near: [0.006, 0.034], rough: 0.026, sea: 0, blocks: 0 },
  coast: { far: [-0.02, 0.075], near: [-0.012, 0.022], rough: 0.008, sea: 1, blocks: 0 },
  town: { far: [0.015, 0.06], near: [0.012, 0.075], rough: 0.004, sea: 0, blocks: 1 },
  alps: { far: [0.05, 0.3], near: [0.006, 0.034], rough: 0.026, sea: 0, blocks: 0 },
  desert: { far: [0.015, 0.11], near: [0.004, 0.022], rough: 0.01, sea: 0, blocks: 0 },
};

const SIZE = 256;
const made = new WeakMap<Scene, RawTexture>();
/** One tile of cloud: R billows, G finer billows, B a ridge line's rise, A tree tops. Wraps both ways. */
export function cloudPixels(n = SIZE): Uint8Array {
  const d = new Uint8Array(n * n * 4), b = (v: number): number => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, o = (y * n + x) * 4;
    const puff = (k: number, s: number): number => { const [c] = cells(u, v, k, s); return Math.max(0, 1 - c); };
    const billow = noise(u, v, 4, 4, 81) * 0.42 + puff(7, 82) * 0.3 + puff(15, 83) * 0.18 + noise(u, v, 32, 32, 84) * 0.1;
    d[o] = b(billow);
    d[o + 1] = b(puff(10, 85) * 0.45 + noise(u, v, 20, 20, 86) * 0.3 + noise(u, v, 56, 56, 87) * 0.25);
    d[o + 2] = b(noise(u, v, 5, 5, 88) * 0.55 + noise(u, v, 13, 13, 89) * 0.3 + noise(u, v, 40, 40, 90) * 0.15);
    d[o + 3] = b(puff(24, 91) * 0.6 + noise(u, v, 90, 90, 92) * 0.4);
  }
  return d;
}
function cloudTexture(scene: Scene): RawTexture {
  let t = made.get(scene);
  if (!t) {
    t = RawTexture.CreateRGBATexture(cloudPixels(), SIZE, SIZE, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
    t.name = 'fel_one_cloud'; t.wrapU = Texture.WRAP_ADDRESSMODE; t.wrapV = Texture.WRAP_ADDRESSMODE;
    made.set(scene, t); scene.onDisposeObservable.addOnce(() => made.delete(scene));
  }
  return t;
}

const col = (h: string): Color3 => Color3.FromHexString(h);
export const ONE_SKY_PLUGIN = 'FELOneSky';

class OneSkyPlugin extends MaterialPluginBase {
  sun = new Vector3(0, 1, 0); time = 0; texture: BaseTexture | null = null;
  private _enabled = false;
  private readonly c: Record<'top' | 'mid' | 'horizon' | 'ground' | 'far' | 'near' | 'cloudLit' | 'cloudShade' | 'sun', Color3>;
  constructor(material: Material, private readonly p: SkyPalette, private readonly h: Horizon, private readonly phone: boolean) {
    super(material, ONE_SKY_PLUGIN, 310, { FEL_ONE_SKY: false, FEL_ONE_SKY_STARS: false });
    this.c = { top: col(p.top), mid: col(p.mid), horizon: col(p.horizon), ground: col(p.ground), far: col(p.far), near: col(p.near), cloudLit: col(p.cloudLit), cloudShade: col(p.cloudShade), sun: col(p.sun) };
  }
  isCompatible(): boolean { return true; }
  get isEnabled(): boolean { return this._enabled; }
  set isEnabled(v: boolean) { if (this._enabled === v) return; this._enabled = v; this.markAllDefinesAsDirty(); this._enable(v); }
  isReadyForSubMesh(): boolean { return !this._enabled || !this.texture || this.texture.isReady(); }
  prepareDefines(d: Record<string, unknown>): void { d.FEL_ONE_SKY = this._enabled && !!this.texture; d.FEL_ONE_SKY_STARS = this._enabled && !this.phone && this.p.stars > 0; }
  getClassName(): string { return 'FelOneSkyPlugin'; }
  getActiveTextures(list: BaseTexture[]): void { if (this._enabled && this.texture) list.push(this.texture); }
  hasTexture(t: BaseTexture): boolean { return this.texture === t; }
  getSamplers(s: string[]): void { s.push('felOneCloud'); }
  getUniforms(lang?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; fragment?: string } {
    const three = ['Top', 'Mid', 'Hor', 'Gnd', 'Far', 'Near', 'Lit', 'Shade'].map((n) => `felOs${n}`), four = ['felOsSun', 'felOsSunC', 'felOsRidge', 'felOsK'];
    const ubo = [...three.map((name) => ({ name, size: 3, type: 'vec3' })), ...four.map((name) => ({ name, size: 4, type: 'vec4' }))];
    if (lang === ShaderLanguage.WGSL) return { ubo };
    return { ubo, fragment: `#ifdef FEL_ONE_SKY\n${three.map((n) => `uniform vec3 ${n};`).join(' ')} ${four.map((n) => `uniform vec4 ${n};`).join(' ')}\n#endif` };
  }
  bindForSubMesh(u: UniformBuffer, _s: Scene, _e: AbstractEngine, _m: SubMesh): void {
    if (!this._enabled || !this.texture) return;
    const c = this.c, H = HORIZONS[this.h];
    u.updateColor3('felOsTop', c.top); u.updateColor3('felOsMid', c.mid); u.updateColor3('felOsHor', c.horizon); u.updateColor3('felOsGnd', c.ground);
    u.updateColor3('felOsFar', c.far); u.updateColor3('felOsNear', c.near); u.updateColor3('felOsLit', c.cloudLit); u.updateColor3('felOsShade', c.cloudShade);
    u.updateFloat4('felOsSun', this.sun.x, this.sun.y, this.sun.z, this.p.cover);
    u.updateFloat4('felOsSunC', c.sun.r, c.sun.g, c.sun.b, this.p.glow);
    u.updateFloat4('felOsRidge', H.far[0], H.far[1], H.near[0], H.near[1]);
    u.updateFloat4('felOsK', H.rough, H.sea + H.blocks * 2, this.time, this.p.windows + (this.p.stars > 0 ? 2 : 0));
    u.setTexture('felOneCloud', this.texture);
  }
  getCustomCode(shaderType: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (lang === ShaderLanguage.WGSL || shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        #ifdef FEL_ONE_SKY
          uniform sampler2D felOneCloud;
          float felOsHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        #endif`,
      CUSTOM_FRAGMENT_BEFORE_FOG: `
        #ifdef FEL_ONE_SKY
        {
          vec3 oD = normalize(vPositionW - vEyePosition.xyz);
          float oY = oD.y, oUp = clamp(oY, 0.0, 1.0);
          float oMu = max(dot(oD, felOsSun.xyz), 0.0);
          vec3 c = mix(felOsHor, felOsMid, smoothstep(0.0, 0.26, oUp));
          c = mix(c, felOsTop, smoothstep(0.16, 0.8, oUp));
          #ifdef FEL_ONE_SKY_STARS
          {
            vec3 sp = oD * 150.0; vec3 ce = floor(sp); float sh = felOsHash(ce.xy + ce.z * 7.13);
            float sd = length(fract(sp) - 0.5);
            c += vec3(0.75, 0.82, 1.0) * step(0.985, sh) * smoothstep(0.34, 0.0, sd) * smoothstep(0.1, 0.5, oUp) * (0.35 + 0.65 * fract(sh * 917.0));
          }
          #endif
          c += felOsSunC.rgb * felOsSunC.a * (pow(oMu, 6.0) * 0.28 + pow(oMu, 48.0) * 0.7);
          if (felOsSun.w > 0.0 && oY > 0.02) {
            vec2 cp = oD.xz / (oY + 0.16) * 0.155 + felOsK.z * vec2(0.0011, 0.0005);
            float n = texture2D(felOneCloud, cp).r * 0.72 + texture2D(felOneCloud, cp * 2.7 + 0.31).g * 0.28;
            float th = 1.0 - felOsSun.w;
            float a = smoothstep(th - 0.02, th + 0.13, n) * smoothstep(0.02, 0.14, oY);
            float nS = texture2D(felOneCloud, cp + normalize(felOsSun.xz + 0.0001) * 0.028).r;   // how much cloud stands between here and the sun
            float lit = clamp(0.72 + (n - nS) * 1.5 - (n - th) * 0.55 + oMu * 0.25, 0.0, 1.0);
            c = mix(c, mix(felOsShade, felOsLit, lit), a * 0.94);
          }
          // the world's rim: a far range in the air, a nearer line in front of it, the ground (or the sea) under it
          float oAz = atan(oD.x, oD.z) * 0.15915494;
          float sea = step(0.5, mod(felOsK.y, 2.0)), town = step(1.5, felOsK.y);
          float r1 = felOsRidge.x + felOsRidge.y * texture2DLodEXT(felOneCloud, vec2(oAz * 2.0, 0.23), 0.0).b;
          vec4 t2 = texture2DLodEXT(felOneCloud, vec2(oAz * 4.0, 0.67), 0.0);
          float r2 = felOsRidge.z + felOsRidge.w * t2.b + felOsK.x * texture2DLodEXT(felOneCloud, vec2(oAz * 22.0, 0.41), 0.0).a;
          vec3 near = felOsNear;
          if (town > 0.5) {
            float bw = oAz * 150.0, bi = floor(bw), bh = felOsHash(vec2(bi, 3.0));
            r2 = felOsRidge.z + felOsRidge.w * bh * (0.35 + 0.65 * t2.b);
            float wl = mod(felOsK.w, 2.0);
            vec2 wc = vec2(floor(fract(bw) * 5.0), floor(oY * 260.0));
            float on = step(0.62, felOsHash(wc + bi * 1.7)) * step(0.12, fract(fract(bw) * 5.0)) * step(0.3, fract(oY * 260.0));
            near = mix(near * (0.85 + 0.3 * felOsHash(vec2(bi, 9.0))), vec3(1.0, 0.82, 0.52), on * wl * 0.6);
          }
          else if (sea < 0.5) {   // a row of trees, not a cut-out: clumps, lighter where the light falls on their tops
            float lf = texture2DLodEXT(felOneCloud, vec2(oAz * 36.0, oY * 5.5), 1.0).a * 0.4 + texture2DLodEXT(felOneCloud, vec2(oAz * 14.0, oY * 2.2 + 0.3), 1.0).a * 0.6;
            near *= 0.5 + 0.9 * lf + 0.35 * smoothstep(r2 - 0.035, r2, oY);
          }
          float px = max(fwidth(oY), 0.0006) * 1.2;
          vec3 farC = mix(felOsFar, felOsHor, 0.45 + 0.35 * smoothstep(r1, 0.0, oY));
          c = mix(c, farC, smoothstep(r1 + px, r1 - px, oY));
          vec3 g = mix(felOsHor, felOsGnd, 0.3 + 0.7 * smoothstep(0.0, 0.1, -oY));
          if (sea < 0.5 && oY < 0.0) {   // the land past the venue's own edge: patches and scrub laid flat, not a band of one colour
            vec2 gp = oD.xz / max(-oY, 0.02); float gn = texture2D(felOneCloud, gp * 0.05).g * 0.55 + texture2D(felOneCloud, gp * 0.21).r * 0.45, gk = smoothstep(0.015, 0.07, -oY);
            g *= 1.0 + (gn - 0.5) * 0.45 * gk;
            g = mix(g, felOsNear, smoothstep(0.5, 0.66, texture2D(felOneCloud, gp * 0.033 + 0.4).g) * 0.3 * gk);
          }
          if (sea > 0.5) g = mix(mix(felOsHor, felOsTop, 0.45), felOsTop * 0.72, smoothstep(0.0, 0.2, -oY)) + felOsSunC.rgb * pow(max(dot(normalize(oD.xz), normalize(felOsSun.xz + 0.0001)), 0.0), 60.0) * 0.3;
          c = mix(c, g, smoothstep(px, -px, oY));
          c = mix(c, mix(near, felOsHor, 0.22 + 0.2 * smoothstep(r2, 0.0, oY)), smoothstep(r2 + px, r2 - px, oY) * smoothstep(sea > 0.5 ? -0.03 : -0.05, sea > 0.5 ? -0.004 : -0.036, oY));   // on land the near line stands down to where the venue's own ground ends
          float level = 1.0;
          #ifdef EMISSIVE
            level = vEmissiveInfos.y;   // a weather's night still dims the sky
          #endif
          color.rgb = c * level;
        }
        #endif`,
    };
  }
}

export interface OneSkyHandle { readonly meshes: readonly AbstractMesh[]; readonly keys: readonly string[]; dispose(): void }

/** Draw the place's sky on the scene's domes. Null when the place keeps its photograph or there is no dome to draw on. */
export function mountOneSky(scene: Scene, mood: VenueMood, tier: QualityTier, place: OnePlace, toSun: { x: number; y: number; z: number }): OneSkyHandle | null {
  if (!oneSkyDrawn(place)) return null;
  const domes = ['nexus_sky', 'bk_dome'].map((n) => scene.getMeshByName(n)).filter((m): m is AbstractMesh => !!m && !!m.material && m.material.getClassName() === 'StandardMaterial');
  if (!domes.length) return null;
  const tex = cloudTexture(scene);
  const plugins = domes.map((mesh) => {
    const p = new OneSkyPlugin(mesh.material!, placePalette(mood, place.horizon), place.horizon, tier === 'mobile');
    p.sun.set(toSun.x, toSun.y, toSun.z); p.texture = tex; p.isEnabled = true;
    mesh.applyFog = false;
    return { mesh, p };
  });
  const rings = scene.meshes.filter((m) => m.name === 'bk_ring' && m.isVisible);   // the painted ring's own skyline would stand in front of this one
  for (const r of rings) r.isVisible = false;
  let t = 0;
  const obs = scene.onBeforeRenderObservable.add(() => { t += Math.min(0.1, scene.getEngine().getDeltaTime() / 1000); for (const e of plugins) e.p.time = t; });
  console.info(`[FEL-ONE] sky: ${mood}, ${place.kind} by ${place.horizon} on ${domes.map((m) => m.name).join(', ')}`);
  return {
    meshes: domes, keys: domes.map(() => `one:${place.kind}`),
    dispose() { scene.onBeforeRenderObservable.remove(obs); for (const r of rings) if (!r.isDisposed()) r.isVisible = true; for (const e of plugins) { try { e.p.isEnabled = false; } catch { /* the dome went first */ } } },
  };
}
