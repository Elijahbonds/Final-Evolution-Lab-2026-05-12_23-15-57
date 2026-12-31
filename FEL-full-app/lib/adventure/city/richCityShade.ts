/**
 * THE RICH CITY: the shaders, each laid over one of the engine's own materials, so the game's lamps, shadows, haze, weather and
 * grade reach everything here as they reach the players. GLSL only (this project does not run WebGPU).
 *
 *   RichGround   stone paving, blacktop, kerbs, crossings, grass beds and tree pits on two flat quads. The streets are read off
 *                the 64 m grid in the shader, so every edge is sharp at any distance and no picture of the plan is held
 *   RichWall     over the city's window tile: shopfronts at the street, glass with the sky in it, curtains, a wall that is
 *                darker at its foot, and by night some of the windows lit. No shape is added
 *
 * The sky and all that stands on the ground are drawn by RichGround too, so the whole place is ONE draw, and it takes the slot of
 * the backdrop's dome: from anywhere in the city there is no more to draw than before. A vertex says what it is (`rcWhat`): ground,
 * a thing (street furniture, plants) or sky. Things and sky are lit here in a few lines and leave the shader early.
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
  /** Toward the sun (by night the moon); its light; the light from above and from below, linear; the air's colour on the screen. */
  to: [number, number, number, number]; sunC: [number, number, number, number]; ambS: [number, number, number, number]; ambG: [number, number, number, number]; haze: [number, number, number, number];
  /** The sun's strength for leaves lit from behind, 0..1. */
  day: number;
  time: number; stars: number; wet: number;
}
export const newUniforms = (): RichUniforms => ({ shade: [1, 1, 1, 0.4], lamp: [1, 0.7, 0.35, 0], sky: [0.5, 0.6, 0.8, 0], tint: [1, 1, 1, 1], low: [1, 1, 1, 0], who: [0, 0, 0, 0], sunDir: [1, 0, 1, 0], to: [0, 1, 0, 0], sunC: [1, 1, 1, 0], ambS: [0.2, 0.2, 0.2, 0], ambG: [0.1, 0.1, 0.1, 0], haze: [0.8, 0.8, 0.8, 0], day: 1, time: 0, stars: 0, wet: 0 });

const f = (n: number): string => (Number.isInteger(n) ? `${n}.0` : `${n}`);
const NOISE = `float rcHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 17.17); }
float rcNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rcHash(i), rcHash(i + vec2(1.0, 0.0)), f.x), mix(rcHash(i + vec2(0.0, 1.0)), rcHash(i + vec2(1.0, 1.0)), f.x), f.y); }`;
const UBO = [
  { name: 'rcShadeK', size: 4, type: 'vec4' }, { name: 'rcLamp', size: 4, type: 'vec4' }, { name: 'rcSky', size: 4, type: 'vec4' },
  { name: 'rcTint', size: 4, type: 'vec4' }, { name: 'rcLow', size: 4, type: 'vec4' }, { name: 'rcMisc', size: 4, type: 'vec4' },
  { name: 'rcWho', size: 4, type: 'vec4' }, { name: 'rcSunDir', size: 4, type: 'vec4' },
  { name: 'rcTo', size: 4, type: 'vec4' }, { name: 'rcSunC', size: 4, type: 'vec4' }, { name: 'rcAmbS', size: 4, type: 'vec4' }, { name: 'rcAmbG', size: 4, type: 'vec4' }, { name: 'rcHaze', size: 4, type: 'vec4' },
];
const DECL = UBO.map((u) => `uniform vec4 ${u.name};`).join('\n');
function bind(ubo: UniformBuffer, u: RichUniforms): void {
  ubo.updateFloat4('rcShadeK', ...u.shade); ubo.updateFloat4('rcLamp', ...u.lamp); ubo.updateFloat4('rcSky', ...u.sky);
  ubo.updateFloat4('rcTint', ...u.tint); ubo.updateFloat4('rcLow', ...u.low); ubo.updateFloat4('rcMisc', u.time, u.stars, u.wet, u.day);
  ubo.updateFloat4('rcWho', ...u.who); ubo.updateFloat4('rcSunDir', ...u.sunDir);
  ubo.updateFloat4('rcTo', ...u.to); ubo.updateFloat4('rcSunC', ...u.sunC); ubo.updateFloat4('rcAmbS', ...u.ambS); ubo.updateFloat4('rcAmbG', ...u.ambG); ubo.updateFloat4('rcHaze', ...u.haze);
}

/** The lamps stand on the 16 m grid beside the streets, so their light does too. `p` on the ground, `w` how wide a pool (m2). */
const LAMPS = `float rcPools(vec2 p, float w) { vec2 o = p - vec2(${f(RICH_RECT.minX)}, ${f(RICH_RECT.minZ)}), l = mod(o + 26.4, 64.0) - 32.0, d1 = vec2(abs(mod(o.x, 16.0) - 8.0), l.y), d2 = vec2(l.x, abs(mod(o.y, 16.0) - 8.0));
  return exp(-dot(d1, d1) / w) + exp(-dot(d2, d2) / w); }`;
/** The sky, drawn: rcTint overhead, rcLow above the roofs, the air's own colour at the horizon (so the end of a street meets it), light round the sun, thin high cloud, stars. */
const SKY = `vec3 rcHeaven(vec3 d) {
  float up = max(d.y, 0.0), s = max(dot(d, rcTo.xyz), 0.0), day = 1.0 - rcMisc.y;
  vec3 c = mix(rcLow.rgb, rcTint.rgb, pow(smoothstep(0.0, 0.85, up), 0.62)); c = mix(rcHaze.rgb, c, smoothstep(-0.02, 0.16, up));
  vec3 warm = sqrt(rcSunC.rgb / max(max(rcSunC.r, rcSunC.g), 0.01));
  c = mix(c, warm, day * (0.34 * pow(s, 7.0) + 0.4 * pow(s, 60.0)) * (1.0 - rcSky.a)); c += mix(warm, vec3(0.8, 0.82, 0.84), rcMisc.y) * smoothstep(mix(0.9990, 0.99965, rcMisc.y), mix(0.9996, 0.99978, rcMisc.y), s) * (1.0 - rcSky.a);
  float n = 0.5; if (up > 0.03) { vec2 q = d.xz / (up + 0.22) * vec2(1.5, 3.4) + rcMisc.x * 0.004; n = rcNoise(q) * 0.5 + rcNoise(q * 2.3 + 5.0) * 0.3;
  #ifdef FEL_RCFINE
    n += rcNoise(q * 5.1 + 11.0) * 0.2;
  #else
    n += 0.1;
  #endif
  }
  float wisp = smoothstep(0.5, 0.86, n) * smoothstep(0.03, 0.3, up); c = mix(c, mix(rcLow.rgb, vec3(1.0, 0.98, 0.95) * mix(vec3(1.0), warm, 0.6), 0.75), wisp * 0.5 * day);
  float lum = dot(c, vec3(0.3, 0.55, 0.15)); c = mix(c, vec3(0.86, 0.93, 1.0) * lum * (0.62 + 0.4 * n), rcSky.a * 0.92);
  if (rcMisc.y > 0.01) { vec2 st = d.xz / (1.0 + up) * 190.0; c += step(0.996, rcHash(floor(st))) * smoothstep(0.42, 0.08, length(fract(st) - 0.5)) * rcMisc.y * (1.0 - rcSky.a) * smoothstep(0.08, 0.35, up) * 0.8; }
  return c + (rcHash(gl_FragCoord.xy) - 0.5) / 160.0;   // no steps in the blue
}`;
/** A thing's light: the sun, the sky, the ground, lamps by night, and for a leaf the light that comes through it and a moon edge. */
const THING = `vec3 rcThing(vec3 tex, vec3 tone, vec3 N, float shine) {
  float leaf = step(shine, -0.5), night = rcMisc.y, lum = 0.0; vec3 a = tex * tone; a *= a; vec3 V = normalize(vEyePosition.xyz - vPositionW), p = vPositionW;
  if (leaf < 0.5 && dot(N, V) < 0.0) N = -N;
  float nl = dot(N, rcTo.xyz), sun = mix(max(nl, 0.0), max(nl * 0.72 + 0.28, 0.0), leaf);
  float lit = leaf > 0.5 ? 1.0 : mix(0.25, 1.0, max(smoothstep(2.0, 5.0, p.y), texture2D(rcLight, (p.xz - vec2(${f(RICH_RECT.minX)}, ${f(RICH_RECT.minZ)})) / vec2(${f(RICH_RECT.maxX - RICH_RECT.minX)}, ${f(RICH_RECT.maxZ - RICH_RECT.minZ)})).r));
  vec3 amb = mix(rcAmbG.rgb, rcAmbS.rgb, N.y * 0.5 + 0.5); lum = dot(amb, vec3(0.3, 0.55, 0.15)); amb = mix(amb, vec3(lum) * vec3(1.12, 1.0, 1.08), 0.72 * night) * (1.0 + (0.5 + 0.7 * leaf) * night);   // by night a colour stays that colour
  vec3 c = a * (amb + rcSunC.rgb * 0.318 * sun * lit);
  c += leaf * a * rcSunC.rgb * vec3(1.15, 1.1, 0.5) * 0.12 * (1.0 - max(nl, 0.0)) * (1.0 - night);
  if (rcLamp.a > 0.01) {
  float near = rcPools(p.xz, 90.0), under = mix(1.0, 0.35 + 0.65 * smoothstep(0.7, -0.6, N.y), leaf) * exp(-max(p.y - 3.5, 0.0) * 0.2);
  c += a * rcLamp.rgb * vec3(1.0, 1.1, 1.35) * rcLamp.a * under * (0.55 * leaf + 0.12 + 1.5 * near);
  }
  if (leaf * night > 0.0) c += night * vec3(0.09, 0.11, 0.15) * pow(1.0 - abs(dot(N, V)), 1.6) * smoothstep(-0.1, 0.7, nl) * (0.4 + tex.g);   // the moon's edge
  c += tex * tex * vec3(1.0, 0.72, 0.4) * max(shine, 0.0) * (0.06 + 3.4 * rcLamp.a);
  return c;
}`;
/** Out of the shader, as the engine's own last lines do it. */
const LEAVE = (c: string): string => `#if defined(IMAGEPROCESSINGPOSTPROCESS) || defined(SS_SCATTERING) || !defined(IMAGEPROCESSING)
    gl_FragColor = vec4(${c}, 1.0);
  #else
    gl_FragColor = applyImageProcessing(vec4(${c}, 1.0));
  #endif
  return;`;

export interface GroundPictures { pave: RawTexture; grass: RawTexture; grit: RawTexture; light: RawTexture; plants: RawTexture; street: RawTexture }
export class RichGroundPlugin extends MaterialPluginBase {
  constructor(material: Material, private readonly u: RichUniforms, private readonly t: GroundPictures, private readonly fine: boolean) { super(material, 'FELRichGround', 262, { FEL_RCGROUND: false, FEL_RCFINE: false }); this._enable(true); }
  isCompatible(): boolean { return true; }
  getClassName(): string { return 'RichGroundPlugin'; }
  prepareDefines(d: Record<string, unknown>): void { d.FEL_RCGROUND = true; d.FEL_RCFINE = this.fine; }
  getSamplers(s: string[]): void { s.push('rcPave', 'rcGrass', 'rcGrit', 'rcLight', 'rcPlants', 'rcStreet'); }
  getActiveTextures(a: unknown[]): void { a.push(...Object.values(this.t)); }
  hasTexture(x: unknown): boolean { return Object.values(this.t).includes(x as RawTexture); }
  isReadyForSubMesh(): boolean { return this.t.pave.isReady() && this.t.light.isReady(); }
  getAttributes(a: string[]): void { a.push('rcUv', 'rcTone', 'rcMove', 'rcWhat'); }
  getUniforms(lang?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; vertex?: string; fragment?: string } { return lang === ShaderLanguage.WGSL ? { ubo: UBO } : { ubo: UBO, vertex: DECL, fragment: DECL }; }
  bindForSubMesh(ubo: UniformBuffer, _s: Scene, _e: AbstractEngine, sub: SubMesh): void {
    bind(ubo, this.u); const e = sub.effect; if (!e) return;
    e.setTexture('rcPave', this.t.pave); e.setTexture('rcGrass', this.t.grass); e.setTexture('rcGrit', this.t.grit); e.setTexture('rcLight', this.t.light); e.setTexture('rcPlants', this.t.plants); e.setTexture('rcStreet', this.t.street);
  }
  getCustomCode(type: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (lang === ShaderLanguage.WGSL) return null;
    if (type === 'vertex') return {
      // rcWhat: 0 ground, 1 a plant, 2 street furniture, 3 sky (its normal is the way it lies; it hangs round the eye, at the far end of the depth)
      CUSTOM_VERTEX_DEFINITIONS: 'attribute vec2 rcUv; attribute vec3 rcTone; attribute vec2 rcMove; attribute float rcWhat; varying vec4 rcV; varying vec3 rcT; varying vec3 rcN;',
      CUSTOM_VERTEX_UPDATE_WORLDPOS: '{ float t = rcMisc.x, a = worldPos.x * 0.31 + worldPos.z * 0.23; worldPos.xz += vec2(0.93, -0.37) * rcMove.x * (0.45 * sin(t * 1.15 + a) + 0.2 * sin(t * 2.7 + a * 1.7)); }',
      CUSTOM_VERTEX_MAIN_END: 'rcV = vec4(rcUv, rcMove.y, rcWhat); rcT = rcTone; rcN = normal; if (rcWhat > 2.5) { gl_Position = viewProjection * vec4(vEyePosition.xyz + normal * 100.0, 1.0); gl_Position.z = gl_Position.w * 0.99999; }',
    };
    if (type !== 'fragment') return null;
    const beds = BEDS.map(([a, b]) => `max(${f((a + b) / 2)} - ang, ang - ${f((a + b) / 2)}) - ${f((b - a) / 2)}`).reduce((s, x) => (s ? `min(${s}, ${x})` : x), '');
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `uniform sampler2D rcPave; uniform sampler2D rcGrass; uniform sampler2D rcGrit; uniform sampler2D rcLight; uniform sampler2D rcPlants; uniform sampler2D rcStreet;
        varying vec4 rcV; varying vec3 rcT; varying vec3 rcN;
        ${NOISE}
        ${LAMPS}
        ${SKY}
        ${THING}
        vec3 rcGlow = vec3(0.0); float rcOpen = 1.0;
        float rcLine(float d, float w, float fw) { return 1.0 - smoothstep(w - fw * 0.5, w + fw, d); }`,
      CUSTOM_FRAGMENT_MAIN_BEGIN: `
  if (rcV.w > 2.5) { vec3 sky = rcHeaven(normalize(rcN)); sky *= sky; ${LEAVE('sky')} }
  if (rcV.w > 0.5) {
    vec4 tx = rcV.w < 1.5 ? texture2D(rcPlants, rcV.xy) : texture2D(rcStreet, rcV.xy); if (tx.a < 0.4) discard;
    vec3 thing = rcThing(tx.rgb, rcT, normalize(rcN), rcV.z);
    #ifdef FOG
      float air = CalcFogFactor(); thing = mix(vFogColor, thing, air * air);
    #endif
    ${LEAVE('thing')}
  }`,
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
          c = mix(fl.rgb * fl.rgb, vec3(dot(fl.rgb * fl.rgb, vec3(0.333))), 0.8) * mix(vec3(1.22, 1.14, 1.0), vec3(1.04, 0.96, 0.84), ring); hgt = fl.a;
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
        if (rcLamp.a > 0.01) rcGlow += 2.2 * c * rcLamp.rgb * rcLamp.a * rcPools(p, 15.0) / max(mix(rcShadeK.a, 1.0, lt.r), 0.2);
        // rain: the sky lies on the stone, more of it where the ground is low
        if (rcMisc.z > 0.003) {
        float pud = rcMisc.z * smoothstep(0.42, 0.62, rcNoise(p * 0.23 + 3.0) + (0.5 - hgt) * 0.35);
        vec3 V2 = normalize(vEyePosition.xyz - vPositionW); float gl = pow(1.0 - max(V2.y, 0.0), 3.0);
        rcGlow += soak * (rcSky.rgb * (0.3 * rcMisc.z + 0.7 * pud) + rcLamp.rgb * rcLamp.a * 0.3 * pud) * (0.04 + 0.42 * gl) * mix(0.6, 1.0, lt.g);
        c *= 1.0 - 0.3 * pud;
        }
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
          // what stands in the shop: three shelves of goods against a lit back wall, and the bright street lying over the glass
          if (shop > 0.5 && glass > 0.0) {
          vec2 in1 = (a - lo) / (hi - lo), gd = vec2(in1.x * mix(4.0, 7.0, h1), in1.y * 3.0), gi = floor(gd), gf = fract(gd); float g1 = rcHash(gi + cell * 7.0 + 1.5), g2 = rcHash(gi + cell * 5.0 + 8.5);
          vec3 ware = mix(mix(vec3(0.8, 0.36, 0.26), vec3(0.24, 0.5, 0.56), step(0.34, g1)), mix(vec3(0.9, 0.72, 0.36), vec3(0.88, 0.86, 0.8), step(0.8, g1)), step(0.62, g1));
          float good = step(0.12, gf.x) * step(gf.x, 0.88) * step(gf.y, 0.36 + 0.42 * g2) * step(0.12, g2); vec3 room = mix(vec3(0.6, 0.49, 0.37), vec3(0.5, 0.53, 0.52), h2) * (0.78 + 0.3 * in1.y);
          room = mix(room, mix(room, ware, 0.72) * (0.8 + 0.3 * gf.y), good * k * step(in1.y, mix(0.34, 1.0, step(0.4, h2)))); room *= 1.0 - 0.45 * step(0.93, gf.y) * k;
          float sheen = smoothstep(0.46, 0.5, fract(in1.x * 0.5 + in1.y * 0.22 + h1)) * (1.0 - smoothstep(0.62, 0.66, fract(in1.x * 0.5 + in1.y * 0.22 + h1)));
          pane = mix(pane, mix(room, rcSky.rgb, clamp(0.22 * fr + 0.2 * sheen, 0.0, 0.6)), 0.92);
          }
          float drape = step(0.55, h1) * step(lo.y + (hi.y - lo.y) * h2 * 0.8, a.y) * (1.0 - shop); pane = mix(pane, wall * 0.75, drape * 0.6);
          pane *= mix(0.55, 1.0, smoothstep(0.0, 0.1, hi.y - a.y));                                     // the reveal's shade
          vec3 face = mix(wall, pane, glass * k + (1.0 - k) * 0.34); face = mix(face, vec3(0.88, 0.85, 0.8) * mix(1.0, 0.35, shop), frame * 0.8 * k);
          // an awning over each second shop
          float aw = shop * step(0.76, a.y) * step(a.y, 0.92) * step(0.5, h1); vec3 cloth = mix(mix(vec3(0.62, 0.2, 0.16), vec3(0.14, 0.36, 0.38), step(0.5, h2)), vec3(0.9, 0.86, 0.78), step(0.5, fract(a.x * 8.0)));
          face = mix(face, cloth * (0.8 + 0.2 * smoothstep(0.76, 0.92, a.y)), aw * k);
          float on = max(step(0.58, h2), shop * step(0.25, h1)); rcWin = mix(vec3(1.0, 0.72, 0.4), vec3(1.0, 0.86, 0.66), h1) * glass * on * rcLamp.a * (0.5 + 0.4 * h1) * (0.75 + 0.35 * a.y) * mix(0.55, 1.0, k);
          rcWin += pane * glass * shop * rcMisc.w * 0.6 * mix(0.35, 1.0, k);   // by day the shops are lit inside
          // the lamps' light on the foot of the wall
          rcWin += wall * vec3(1.0, 0.7, 0.4) * rcLamp.a * 0.3 * (1.0 - smoothstep(0.4, 1.7, t.y)) * (1.0 - glass);
          baseColor.rgb = face;
        }
        #endif`,
      CUSTOM_FRAGMENT_BEFORE_FOG: 'color.rgb += rcWin;',
    };
  }
}
