/**
 * THE RICH CITY: the shaders, each laid over one of the engine's own materials, so the game's lamps, shadows, haze, weather and
 * grade reach everything here as they reach the players. GLSL only (this project does not run WebGPU).
 *
 *   RichGround   stone paving, blacktop, kerbs, crossings, grass beds and tree pits on two flat quads. The streets are read off
 *                the 64 m grid in the shader, so every edge is sharp at any distance and no picture of the plan is held
 *   RichWall     over the city's window tile: shopfronts at the street, glass with the sky in it, curtains, a wall that is
 *                darker at its foot, and by night some of the windows lit. No shape is added
 *   RichSky      the hour's tint over the sky's photograph, its low air, clouds closing in, stars
 *   RichProp     a breath of wind in the leaves and a glow in the lamps' glass
 */
import { MaterialPluginBase, ShaderLanguage, type AbstractEngine, type Material, type Nullable, type RawTexture, type Scene, type SubMesh, type UniformBuffer } from '@babylonjs/core';
import { FOUNTAIN, SQUARE } from './cityLayout';
import { BEDS, BED_IN, BED_OUT, PALM_FIRST, PALM_LINE, PALM_STEP, PLAZA_HALF, RICH_RECT } from './richCityPlan';

/** What every shader here is told each frame (one object, shared). */
export interface RichUniforms {
  /** How much light is left where the sun does not reach (0..1), and its colour. */
  shade: [number, number, number, number];
  /** Lamplight, linear, with its strength; the sky's colour for wet stone, water and glass, with the cloud cover. */
  lamp: [number, number, number, number]; sky: [number, number, number, number];
  tint: [number, number, number, number]; low: [number, number, number, number];
  /** The player: x, z, how near the ground (0..1), how much sun there is; and the way their shade falls, its length. */
  who: [number, number, number, number]; sunDir: [number, number, number, number];
  /** The sun's strength for leaves lit from behind, 0..1. */
  day: number;
  time: number; stars: number; wet: number;
}
export const newUniforms = (): RichUniforms => ({ shade: [1, 1, 1, 0.4], lamp: [1, 0.7, 0.35, 0], sky: [0.5, 0.6, 0.8, 0], tint: [1, 1, 1, 1], low: [1, 1, 1, 0], who: [0, 0, 0, 0], sunDir: [1, 0, 1, 0], day: 1, time: 0, stars: 0, wet: 0 });

const f = (n: number): string => (Number.isInteger(n) ? `${n}.0` : `${n}`);
const NOISE = `float rcHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 17.17); }
float rcNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rcHash(i), rcHash(i + vec2(1.0, 0.0)), f.x), mix(rcHash(i + vec2(0.0, 1.0)), rcHash(i + vec2(1.0, 1.0)), f.x), f.y); }`;
const UBO = [
  { name: 'rcShadeK', size: 4, type: 'vec4' }, { name: 'rcLamp', size: 4, type: 'vec4' }, { name: 'rcSky', size: 4, type: 'vec4' },
  { name: 'rcTint', size: 4, type: 'vec4' }, { name: 'rcLow', size: 4, type: 'vec4' }, { name: 'rcMisc', size: 4, type: 'vec4' },
  { name: 'rcWho', size: 4, type: 'vec4' }, { name: 'rcSunDir', size: 4, type: 'vec4' },
];
const DECL = UBO.map((u) => `uniform vec4 ${u.name};`).join('\n');
function bind(ubo: UniformBuffer, u: RichUniforms): void {
  ubo.updateFloat4('rcShadeK', ...u.shade); ubo.updateFloat4('rcLamp', ...u.lamp); ubo.updateFloat4('rcSky', ...u.sky);
  ubo.updateFloat4('rcTint', ...u.tint); ubo.updateFloat4('rcLow', ...u.low); ubo.updateFloat4('rcMisc', u.time, u.stars, u.wet, u.day);
  ubo.updateFloat4('rcWho', ...u.who); ubo.updateFloat4('rcSunDir', ...u.sunDir);
}

export interface GroundPictures { pave: RawTexture; grass: RawTexture; grit: RawTexture; light: RawTexture }
export class RichGroundPlugin extends MaterialPluginBase {
  constructor(material: Material, private readonly u: RichUniforms, private readonly t: GroundPictures, private readonly fine: boolean) { super(material, 'FELRichGround', 262, { FEL_RCGROUND: false, FEL_RCFINE: false }); this._enable(true); }
  isCompatible(): boolean { return true; }
  getClassName(): string { return 'RichGroundPlugin'; }
  prepareDefines(d: Record<string, unknown>): void { d.FEL_RCGROUND = true; d.FEL_RCFINE = this.fine; }
  getSamplers(s: string[]): void { s.push('rcPave', 'rcGrass', 'rcGrit', 'rcLight'); }
  getActiveTextures(a: unknown[]): void { a.push(this.t.pave, this.t.grass, this.t.grit, this.t.light); }
  hasTexture(x: unknown): boolean { return x === this.t.pave || x === this.t.grass || x === this.t.grit || x === this.t.light; }
  isReadyForSubMesh(): boolean { return this.t.pave.isReady() && this.t.light.isReady(); }
  getUniforms(lang?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; fragment?: string } { return lang === ShaderLanguage.WGSL ? { ubo: UBO } : { ubo: UBO, fragment: DECL }; }
  bindForSubMesh(ubo: UniformBuffer, _s: Scene, _e: AbstractEngine, sub: SubMesh): void {
    bind(ubo, this.u); const e = sub.effect; if (!e) return;
    e.setTexture('rcPave', this.t.pave); e.setTexture('rcGrass', this.t.grass); e.setTexture('rcGrit', this.t.grit); e.setTexture('rcLight', this.t.light);
  }
  getCustomCode(type: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (lang === ShaderLanguage.WGSL || type !== 'fragment') return null;
    const beds = BEDS.map(([a, b]) => `max(${f((a + b) / 2)} - ang, ang - ${f((a + b) / 2)}) - ${f((b - a) / 2)}`).reduce((s, x) => (s ? `min(${s}, ${x})` : x), '');
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `uniform sampler2D rcPave; uniform sampler2D rcGrass; uniform sampler2D rcGrit; uniform sampler2D rcLight;
        ${NOISE}
        vec3 rcGlow = vec3(0.0); float rcOpen = 1.0;
        float rcLine(float d, float w, float fw) { return 1.0 - smoothstep(w - fw * 0.5, w + fw, d); }`,
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `{
        vec2 p = vPositionW.xz, o = p - vec2(${f(RICH_RECT.minX)}, ${f(RICH_RECT.minZ)}), q = p - vec2(${f(FOUNTAIN.x)}, ${f(FOUNTAIN.z)});
        vec2 fv = fwidth(p); float fw = clamp(max(fv.x, fv.y), 0.004, 3.0), far = smoothstep(0.12, 0.9, fw), r = length(q);
        vec2 lt = texture2D(rcLight, o / vec2(${f(RICH_RECT.maxX - RICH_RECT.minX)}, ${f(RICH_RECT.maxZ - RICH_RECT.minZ)})).rg;
        float n1 = rcNoise(p * 0.07), n2 = rcNoise(p * 0.31 + 7.0), wear = 0.6 * n1 + 0.4 * n2;
        vec4 pv = texture2D(rcPave, p / 3.0), gt = texture2D(rcGrit, p / 2.3);
        vec3 stone = pv.rgb * pv.rgb, c; float hgt = pv.a;
        float soak = 1.0; vec2 s = abs(p - vec2(${f(SQUARE.x)}, ${f(SQUARE.z)})); float side = max(s.x, s.y);
        if (vPositionW.y > 0.2) {   // the fountain: its stone rim, and the water in it
          vec2 e = abs(q); float in1 = 1.0 - smoothstep(${f(FOUNTAIN.r - 0.95)}, ${f(FOUNTAIN.r - 0.9)}, max(e.x, e.y));
          c = mix(vec3(0.42, 0.39, 0.34), vec3(0.5, 0.47, 0.42), n2) * (0.72 + 0.5 * gt.a);
          if (in1 > 0.5 && vPositionW.y < 0.6) {
            float t = rcMisc.x; vec2 w = vec2(rcNoise(q * 1.7 + vec2(t * 0.5, t * 0.3)) - 0.5, rcNoise(q * 1.7 + vec2(9.0 - t * 0.4, t * 0.45)) - 0.5) + 0.4 * sin(r * 5.0 - t * 3.2) * q / max(r, 0.4) * exp(-r * 0.35);
            c = mix(vec3(0.01, 0.09, 0.11), vec3(0.03, 0.17, 0.18), n2);
            vec3 V = normalize(vEyePosition.xyz - vPositionW); vec3 wn = normalize(vec3(w.x * 0.35, 1.0, w.y * 0.35));
            float fr = 0.06 + 0.94 * pow(1.0 - max(dot(V, wn), 0.0), 4.0);
            rcGlow = rcSky.rgb * fr * 0.55 + rcSky.rgb * smoothstep(0.72, 0.95, wn.x * 1.6 + w.y + 0.62) * 0.35 + rcLamp.rgb * rcLamp.a * 0.12 * fr;
          }
        } else if (side < ${f(PLAZA_HALF)}) {
          // the plaza: big warm flags in rings round the fountain, dark granite bands, a brass line, spokes
          vec4 fl = texture2D(rcPave, vec2(p.y, p.x) / 3.4); fl.rgb = mix(vec3(0.64, 0.6, 0.545), fl.rgb, 0.62); float ring = r < 13.0 ? 0.0 : r < 26.0 ? 1.0 : r < 38.5 ? 0.0 : 1.0;
          c = mix(fl.rgb * fl.rgb, vec3(dot(fl.rgb * fl.rgb, vec3(0.333))), 0.7) * mix(vec3(1.28, 1.14, 0.95), vec3(1.08, 0.95, 0.8), ring); hgt = fl.a;
          float ang = degrees(atan(q.y, q.x)); if (ang < 0.0) ang += 360.0;
          float sp = abs(fract(ang / 22.5 + 0.5) - 0.5) * 22.5 * 0.01745 * r;
          float band = max(max(rcLine(abs(r - 13.0), 0.32, fw), rcLine(abs(r - 26.0), 0.25, fw)), max(rcLine(abs(r - 38.5), 0.32, fw), rcLine(abs(r - 50.0), 0.25, fw)));
          band = max(band, rcLine(sp, 0.17, fw) * step(13.0, r) * step(r, 26.0));
          band = max(band, rcLine(abs(side - ${f(PLAZA_HALF - 0.4)}), 0.4, fw));
          c = mix(c, vec3(0.105, 0.1, 0.11) * (0.7 + 0.7 * gt.a), band * 0.92);
          c = mix(c, vec3(0.62, 0.4, 0.13), rcLine(abs(r - 18.5), 0.07, fw) * (1.0 - far * 0.5));
          // the beds: grass and bloom behind a stone kerb
          float da = (${beds}) * 0.01745 * r, db = max(max(${f(BED_IN)} - r, r - ${f(BED_OUT)}), da);
          if (db < 0.4) { soak = smoothstep(-0.05, 0.1, db);
            vec4 g = texture2D(rcGrass, p / 3.0), g2 = texture2D(rcGrass, p.yx / 7.7 + 0.3); vec3 gr = mix(g.rgb * g.rgb, g2.rgb * g2.rgb, 0.4) * (0.75 + 0.6 * n2);
            float soil = smoothstep(-0.9, -0.1, db) * 0.8; gr = mix(gr, vec3(0.09, 0.055, 0.035) * (0.6 + gt.a), soil);
            c = mix(vec3(0.46, 0.43, 0.38) * (0.75 + 0.4 * gt.a), gr, 1.0 - smoothstep(-fw, fw * 0.5, db)); lt.g *= mix(1.0, 0.72, rcLine(abs(db - 0.42), 0.05, fw));
          }
          // the palms' pits
          vec2 a = abs(p - vec2(${f(SQUARE.x)}, ${f(SQUARE.z)})); vec2 al = a.x > a.y ? a.yx : a;
          float pit = max(abs(al.y - ${f(PALM_LINE)}), abs(mod(al.x - ${f(PALM_FIRST)} + ${f(PALM_STEP / 2)}, ${f(PALM_STEP)}) - ${f(PALM_STEP / 2)}));
          if (al.x > ${f(PALM_FIRST - 4)} && pit < 1.05) c = pit < 0.85 ? vec3(0.1, 0.06, 0.04) * (0.5 + gt.a) : vec3(0.44, 0.41, 0.36);
        } else {
          vec2 g = abs(mod(o + 32.0, 64.0) - 32.0); float road = min(g.x, g.y), along = g.x < g.y ? p.y : p.x, across = g.x < g.y ? p.x : p.y, cross = max(g.x, g.y);
          if (road < 3.9) {
            c = vec3(0.075, 0.075, 0.082) * (0.55 + 0.95 * gt.a) * (0.78 + 0.5 * wear);
            c *= 1.0 + 0.22 * (1.0 - smoothstep(0.2, 0.75, abs(road - 1.75)));                      // where the wheels go
            float patchy = step(5.0, cross) * step(0.8, rcHash(floor(vec2(across * 0.35, along * 0.12)))); c *= 1.0 - 0.2 * patchy * (1.0 - far);
            float ink = smoothstep(0.12, 0.5, gt.a * 0.8 + wear * 0.5) * 0.8;
            float dash = cross > 8.0 ? rcLine(road, 0.07, fw) * step(fract(along / 5.0), 0.5) : 0.0;
            float zebra = (cross > 4.5 && cross < 7.0 && road < 3.3) ? 1.0 - smoothstep(0.26, 0.26 + min(fw, 0.2), abs(fract(across / 1.1) - 0.5)) : 0.0;
            float stop = (cross > 7.7 && cross < 8.1) ? 1.0 : 0.0;
            c = mix(c, vec3(0.62, 0.6, 0.54), max(max(dash, zebra), stop) * ink);
            c *= 1.0 - 0.45 * smoothstep(3.1, 3.55, road);                                            // the gutter
            c = mix(c, vec3(0.42, 0.4, 0.37) * (0.8 + 0.3 * gt.a), smoothstep(3.6 - fw * 0.5, 3.6 + fw * 0.5, road)); hgt = gt.a;
          } else {
            c = mix(stone, vec3(dot(stone, vec3(0.333))), 0.5) * vec3(0.92, 0.9, 0.88) * (0.8 + 0.35 * wear); c *= 1.0 - 0.35 * rcLine(abs(road - 3.95), 0.05, fw);
          }
        }
        c *= 0.82 + 0.36 * wear;
        rcOpen = lt.g; c *= mix(0.45, 1.0, lt.g);
        c *= mix(rcShadeK.rgb * rcShadeK.a, vec3(1.0), lt.r);
        // you: a soft shade thrown by the sun, and a dark place under the feet
        { vec2 w = p - rcWho.xy, dir = rcSunDir.xy; float t = clamp(dot(w, dir), 0.0, rcSunDir.z), dd = length(w - dir * t), wd = 0.2 + 0.09 * t; float hush = (1.0 - smoothstep(wd * 0.45, wd * 1.5, dd)) * (1.0 - 0.35 * t / max(rcSunDir.z, 0.1)) * lt.r * rcWho.w;
          float foot = 1.0 - smoothstep(0.12, 0.52, length(w)); c *= mix(vec3(1.0), rcShadeK.rgb * rcShadeK.a, hush * 0.85); c *= 1.0 - 0.45 * foot * rcWho.z; }
        // the lamps' pools: the posts stand on the grid, so their light does too
        vec2 l = mod(o + 26.4, 64.0) - 32.0; vec2 d1 = vec2(abs(mod(o.x, 16.0) - 8.0), l.y), d2 = vec2(l.x, abs(mod(o.y, 16.0) - 8.0));
        rcGlow += 2.2 * c * rcLamp.rgb * rcLamp.a * (exp(-dot(d1, d1) / 15.0) + exp(-dot(d2, d2) / 15.0)) / max(mix(rcShadeK.a, 1.0, lt.r), 0.2);
        // rain: the sky lies on the stone, more of it where the ground is low
        float pud = rcMisc.z * smoothstep(0.42, 0.62, rcNoise(p * 0.23 + 3.0) + (0.5 - hgt) * 0.35);
        vec3 V2 = normalize(vEyePosition.xyz - vPositionW); float gl = pow(1.0 - max(V2.y, 0.0), 3.0);
        rcGlow += soak * (rcSky.rgb * (0.3 * rcMisc.z + 0.7 * pud) + rcLamp.rgb * rcLamp.a * 0.3 * pud) * (0.04 + 0.42 * gl) * mix(0.6, 1.0, lt.g);
        c *= 1.0 - 0.3 * pud;
        surfaceAlbedo = c;
        #ifdef FEL_RCFINE
          vec2 gh = vec2(dFdx(hgt), dFdy(hgt)) * (1.0 - far); vec3 px = dFdx(vPositionW), py = dFdy(vPositionW);
          normalW = normalize(normalW - (px * gh.x / max(dot(px, px), 1e-6) + py * gh.y / max(dot(py, py), 1e-6)) * 0.012);
        #endif
      }`,
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: 'finalEmissive += rcGlow;',
    };
  }
}

export class RichWallPlugin extends MaterialPluginBase {
  constructor(material: Material, private readonly u: RichUniforms) { super(material, 'FELRichWall', 262, { FEL_RCWALL: false }); this._enable(true); }
  isCompatible(): boolean { return true; }
  getClassName(): string { return 'RichWallPlugin'; }
  prepareDefines(d: Record<string, unknown>): void { d.FEL_RCWALL = true; }
  getUniforms(lang?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; fragment?: string } { return lang === ShaderLanguage.WGSL ? { ubo: UBO } : { ubo: UBO, fragment: DECL }; }
  bindForSubMesh(ubo: UniformBuffer): void { bind(ubo, this.u); }
  getCustomCode(type: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (lang === ShaderLanguage.WGSL || type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `${NOISE}\nvec3 rcWin = vec3(0.0);`,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
        #if defined(VERTEXCOLOR) && defined(DIFFUSE)
        {
          vec2 t = vDiffuseUV, cell = floor(t), a = fract(t), fv = fwidth(t); float fw = clamp(max(fv.x, fv.y), 0.002, 1.0), k = 1.0 - smoothstep(0.22, 0.7, fw);
          vec2 id = cell + floor(vPositionW.xz / 32.0) * 3.0 + normalW.xz * 7.0; float h1 = rcHash(id + 0.5), h2 = rcHash(id + 19.5);
          vec3 wall = vColor.rgb; float shop = 1.0 - step(1.0, cell.y);
          // a street of houses, not one wall: each lot's plaster is its own, streaked, dark at the foot
          float lot = rcHash(floor(vPositionW.xz / 32.0) + 3.0); wall *= mix(vec3(1.06, 0.98, 0.9), vec3(0.86, 0.9, 0.98), lot);
          wall *= 0.86 + 0.22 * rcNoise(vec2(t.x * 1.6, t.y * 0.5)) + 0.08 * (rcNoise(t * 22.0) - 0.5) * k; wall *= mix(0.7, 1.0, smoothstep(0.0, 2.2, t.y));
          wall *= 1.0 - 0.3 * (1.0 - smoothstep(0.02, 0.02 + fw, abs(a.y - 0.04) - 0.02)) * (1.0 - shop) * k;   // the floor's ledge
          vec2 lo = mix(vec2(0.24, 0.2), vec2(0.07, 0.1), shop), hi = mix(vec2(0.76, 0.82), vec2(0.93, 0.74), shop);
          vec2 e = min(a - lo, hi - a); float d = min(e.x, e.y), glass = smoothstep(-fw * 0.5, fw * 0.5, d), frame = 1.0 - smoothstep(0.022, 0.022 + fw, abs(d + 0.012));
          float bar = 1.0 - smoothstep(0.008, 0.008 + fw, abs(a.x - 0.5)); frame = max(frame, bar * glass * (1.0 - shop));
          vec3 V = normalize(vEyePosition.xyz - vPositionW); float fr = 0.18 + 0.82 * pow(1.0 - max(dot(V, normalW), 0.0), 3.0);
          vec3 pane = mix(vec3(0.07, 0.08, 0.1), rcSky.rgb, clamp(fr * (0.55 + 0.45 * a.y) + 0.12 * rcNoise(vec2(t.x * 0.7, t.y * 1.3)), 0.0, 0.85));
          pane = mix(pane, mix(vec3(0.5, 0.36, 0.24), vec3(0.3, 0.36, 0.38), h2) * (0.45 + 0.6 * rcNoise(t * vec2(6.0, 3.0) + h1 * 20.0)), shop * 0.55);   // what stands in the shop
          float drape = step(0.55, h1) * step(lo.y + (hi.y - lo.y) * h2 * 0.8, a.y) * (1.0 - shop); pane = mix(pane, wall * 0.75, drape * 0.6);
          pane *= mix(0.55, 1.0, smoothstep(0.0, 0.1, hi.y - a.y));                                     // the reveal's shade
          vec3 face = mix(wall, pane, glass * k + (1.0 - k) * 0.34); face = mix(face, vec3(0.88, 0.85, 0.8) * mix(1.0, 0.35, shop), frame * 0.8 * k);
          // an awning over each second shop
          float aw = shop * step(0.76, a.y) * step(a.y, 0.92) * step(0.5, h1); vec3 cloth = mix(mix(vec3(0.62, 0.2, 0.16), vec3(0.14, 0.36, 0.38), step(0.5, h2)), vec3(0.9, 0.86, 0.78), step(0.5, fract(a.x * 8.0)));
          face = mix(face, cloth * (0.8 + 0.2 * smoothstep(0.76, 0.92, a.y)), aw * k);
          float on = max(step(0.58, h2), shop * step(0.25, h1)); rcWin = mix(vec3(1.0, 0.72, 0.4), vec3(1.0, 0.86, 0.66), h1) * glass * on * rcLamp.a * (0.5 + 0.4 * h1) * (0.75 + 0.35 * a.y) * mix(0.55, 1.0, k);
          // the lamps' light on the foot of the wall
          rcWin += wall * vec3(1.0, 0.7, 0.4) * rcLamp.a * 0.3 * (1.0 - smoothstep(0.4, 1.7, t.y)) * (1.0 - glass);
          baseColor.rgb = face;
        }
        #endif`,
      CUSTOM_FRAGMENT_BEFORE_FOG: 'color.rgb += rcWin;',
    };
  }
}

export class RichSkyPlugin extends MaterialPluginBase {
  constructor(material: Material, private readonly u: RichUniforms) { super(material, 'FELRichSky', 262, { FEL_RCSKY: false }); this._enable(true); }
  isCompatible(): boolean { return true; }
  getClassName(): string { return 'RichSkyPlugin'; }
  prepareDefines(d: Record<string, unknown>): void { d.FEL_RCSKY = true; }
  getUniforms(lang?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; fragment?: string } { return lang === ShaderLanguage.WGSL ? { ubo: UBO } : { ubo: UBO, fragment: DECL }; }
  bindForSubMesh(ubo: UniformBuffer): void { bind(ubo, this.u); }
  getCustomCode(type: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (lang === ShaderLanguage.WGSL || type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: NOISE,
      CUSTOM_FRAGMENT_BEFORE_FOG: `
        #ifdef EMISSIVE
        {
          float up = vEmissiveUV.y; vec3 s = mix(vec3(dot(color.rgb, vec3(0.3, 0.55, 0.15))), color.rgb, 1.0 + 0.55 * rcMisc.w) * rcTint.rgb * 1.05;
          s = mix(s, rcLow.rgb * (0.75 + 0.35 * color.b), rcLow.a * (1.0 - smoothstep(0.05, 0.5, up)));
          float lum = dot(s, vec3(0.3, 0.55, 0.15)); s = mix(s, vec3(0.84, 0.92, 1.0) * lum * (0.7 + 0.25 * color.r), rcSky.a * 0.9);
          vec2 st = vEmissiveUV * vec2(420.0, 116.0); float tw = step(0.9965, rcHash(floor(st))) * smoothstep(0.5, 0.1, length(fract(st) - 0.5));
          s += tw * rcMisc.y * (1.0 - rcSky.a) * smoothstep(0.12, 0.4, up);
          color.rgb = s;
        }
        #endif`,
    };
  }
}

/** `rcMove`: x how far the wind moves this point (m), y how much it glows. */
export class RichPropPlugin extends MaterialPluginBase {
  constructor(material: Material, private readonly u: RichUniforms) { super(material, 'FELRichProp', 262, { FEL_RCPROP: false }); this._enable(true); }
  isCompatible(): boolean { return true; }
  getClassName(): string { return 'RichPropPlugin'; }
  prepareDefines(d: Record<string, unknown>): void { d.FEL_RCPROP = true; }
  getAttributes(a: string[]): void { a.push('rcMove'); }
  getUniforms(lang?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; vertex?: string; fragment?: string } { return lang === ShaderLanguage.WGSL ? { ubo: UBO } : { ubo: UBO, vertex: DECL, fragment: DECL }; }
  bindForSubMesh(ubo: UniformBuffer): void { bind(ubo, this.u); }
  getCustomCode(type: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (lang === ShaderLanguage.WGSL) return null;
    if (type === 'vertex') return {
      CUSTOM_VERTEX_DEFINITIONS: 'attribute vec2 rcMove; varying float rcLit;',
      CUSTOM_VERTEX_UPDATE_WORLDPOS: 'rcLit = rcMove.y; { float t = rcMisc.x, a = worldPos.x * 0.31 + worldPos.z * 0.23; worldPos.xz += vec2(0.93, -0.37) * rcMove.x * (0.45 * sin(t * 1.15 + a) + 0.2 * sin(t * 2.7 + a * 1.7)); }',
    };
    return type !== 'fragment' ? null : {
      CUSTOM_FRAGMENT_DEFINITIONS: 'varying float rcLit;',
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: 'if (baseColor.a < 0.4) discard;',   // the engine's own cut-off is not set on this path
      CUSTOM_FRAGMENT_BEFORE_FOG: 'color.rgb += rcLit < 0.0 ? baseColor.rgb * mix(rcSky.rgb * 0.5, vec3(1.0, 0.98, 0.62), rcMisc.w) * 0.55 : baseColor.rgb * vec3(1.0, 0.8, 0.52) * rcLit * (0.1 + 2.6 * rcLamp.a);',
    };
  }
}
