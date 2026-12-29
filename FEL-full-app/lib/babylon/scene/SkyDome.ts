// THE SKY, ALIVE AND AT THE RESOLUTION IT IS SEEN (vis-foundation-2 A9.11, 2026-10-13) — desktop and high.
//
// Every sky in the game is a 1024 × 512 photograph on a dome (public/backdrops/baked, mirrored to wrap): the harness's
// `bk_dome` (Backdrops.ts) or a spec venue's `nexus_sky` (NexusWebScene.ts). At 1080p a 75° frame of it is ~210 texels
// wide drawn over 1920 pixels, so the sky over a TV frame is visible blocks (measured on the Night Beach lamp shot), and
// it never moves. AlpineSky.ts fixed this for one mode by recomposing a 4096 bake; this generalises the idea in GLSL,
// once, for every dome, with no new texture:
//
//   SOFTEN  — the open sky above each bake's silhouettes (palms, roofs, peaks) is re-sampled as an 8-tap blur of itself:
//             the photograph's colour without its blocks. Per bake, from the elevation its silhouettes end.
//   CLOUDS  — a drifting procedural cloud layer (4-octave value noise on a plane over the venue), lit from the mood's sun,
//             tinted from the mood's palette, thinning to nothing at the horizon. The sky moves.
//   SUN     — the mood's own sun: a glow where the light actually comes from (and a disc where the bake has no sun of its
//             own), so the sky agrees with the shadows on the ground.
//   HAZE    — a band where the photograph meets the world, in the atmosphere's haze colour (Atmosphere.ts), so the venue
//             fades into the sky the way the distance fog fades it.
//
// A MaterialPlugin on the dome's own StandardMaterial (the CUSTOM_FRAGMENT_BEFORE_FOG hook): the material object, its
// emissive texture, a weather's dimmed `level`, AlpineSky's recompose and every caller that reads the dome keep working —
// the plugin re-reads whatever texture is there. GLSL only. Mounted once after load(), never toggled; phones keep the
// photograph (look.phoneSkySoft, depth pass phase 4a, gives them the soften and the haze only) (their sky is a few hundred pixels across, and the noise is fill they do not have).

import { Color3, MaterialPluginBase, ShaderLanguage, Vector3 } from '@babylonjs/core';
import type { AbstractEngine, AbstractMesh, Material, Nullable, Observer, Scene, SubMesh, UniformBuffer } from '@babylonjs/core';
import { MOODS, type VenueMood } from './moods';
import { urlLook, type QualityTier } from './QualityTier';
import { hazeColor } from './Atmosphere';
import { sceneModeId, wave2Look } from './lookPolicy';
import { feel } from '@/lib/feel-panel/feel';
import { SKY_NIGHT, SKY_NIGHT_PARAMS, felNightRigOn, felNightSkyClouds } from './felNightRig';
import { oneLookToSun, sceneOneLook } from './oneLook';
import { oneLookCourt } from './oneLookCourt';
import type { CourtHour } from './courtHours';
import { mountOneSky, onePlace } from './oneLookSky';
import { pickedPlace } from './moodResolver';
import { felHazeForMood, felHazeOn } from './felHaze';
import { SKY_GOLDEN, SKY_GOLDEN_PARAMS, felSkyGoldenClouds, felSkyGoldenOn } from './felSkyGolden';

/** How each bake is treated. `softenFrom` / `cloudFrom`: the direction's y (sin of the elevation) where it starts. */
export interface SkyLook { soften: number; softenFrom: number; clouds: number; cloudFrom: number; disc: boolean }
export const SKY_LOOKS: Record<string, SkyLook> = {
  ocean:     { soften: 0.55, softenFrom: 0.12, clouds: 0.22, cloudFrom: 0.1, disc: false },   // its own sunset sun and clouds
  beach:     { soften: 0.85, softenFrom: -0.05, clouds: 0.38, cloudFrom: 0.06, disc: false },  // an open purple sunset, no silhouettes
  mountains: { soften: 0, softenFrom: 1, clouds: 0.3, cloudFrom: 0.62, disc: true },          // the peaks reach high: clouds only above them
  neon:      { soften: 0, softenFrom: 1, clouds: 0.3, cloudFrom: 0.62, disc: false },            // the palms reach the top of the frame: no blur, clouds only above them
  stadium:   { soften: 0.4, softenFrom: 0.5, clouds: 0, cloudFrom: 1, disc: false },          // the roof and the lights; dramatic clouds of its own
  dojo:      { soften: 0, softenFrom: 1, clouds: 0, cloudFrom: 1, disc: false },              // the canopy and the torii are the picture
  city:      { soften: 0.5, softenFrom: 0.3, clouds: 0.3, cloudFrom: 0.3, disc: false },
  links:     { soften: 0.5, softenFrom: 0.25, clouds: 0.35, cloudFrom: 0.2, disc: true },
  painted:   { soften: 0, softenFrom: 1, clouds: 0.35, cloudFrom: 0.1, disc: true },          // a code-painted gradient: already smooth
};
/** The sun's glow in the sky, per mood (0 where the "sun" is a moon or a ceiling). */
export const SUN_GLOW: Record<VenueMood, number> = { goldenHour: 0.35, dusk: 0.4, daylight: 0.18, alpine: 0.22, dojoWarm: 0.2, overcast: 0, nightGame: 0, indoorArena: 0 };
/** Where the bakes put their horizon: v = 0.6 on the dome (Backdrops / NexusWebScene), i.e. direction y = cos(0.6π). */
export const BAKE_HORIZON_Y = Math.cos(0.6 * Math.PI);

/** Pure: which bake a sky texture is, by its url or name (the washed and recomposed copies carry the key in their name). */
export function bakeKeyOf(tex: { url?: string | null; name?: string | null } | null | undefined, hint?: string | null): keyof typeof SKY_LOOKS {
  const s = `${tex?.url ?? ''} ${tex?.name ?? ''} ${hint ?? ''}`;
  const m = /baked\/([a-z]+)\.jpg/.exec(s);
  if (m && m[1] in SKY_LOOKS) return m[1];
  if (/bk_dome_alpine/.test(s)) return 'mountains';
  for (const k of Object.keys(SKY_LOOKS)) if (k !== 'painted' && new RegExp(`\\b${k}\\b`).test(hint ?? '')) return k;
  return 'painted';
}

/** Pure: the unit direction TOWARD the mood's sun (the moods store the direction the light travels). */
export function towardSun(mood: VenueMood): { x: number; y: number; z: number } {
  const d = MOODS[mood].sunDir; const l = Math.hypot(d[0], d[1], d[2]) || 1;
  return { x: -d[0] / l, y: -d[1] / l, z: -d[2] / l };
}

const PLUGIN = 'FELSky';

class SkyPlugin extends MaterialPluginBase {
  center = new Vector3();
  sun = new Vector3(0, 1, 0); disc = 0; glow = 0;
  sunColor = new Color3(1, 0.9, 0.7);
  cover = 0; cloudFrom = 0.1; time = 0; soften = 0; softenFrom = 1;
  cloudLit = new Color3(1, 1, 1); cloudShade = new Color3(0.6, 0.65, 0.75);
  haze = new Color3(0.8, 0.8, 0.8); hazeAmt = 0.3; horizonY = BAKE_HORIZON_Y;
  private _enabled = false;
  /** FEL LOOK slice 2 (look.felSkyGolden): the Venice Golden gradient replaces the photograph. Fixed at construction; false = nothing below is compiled in. */
  golden = false;
  goldTop = Color3.FromHexString(SKY_GOLDEN.top); goldMid = Color3.FromHexString(SKY_GOLDEN.mid); goldHorizon = Color3.FromHexString(SKY_GOLDEN.horizon);
  goldOcean = Color3.FromHexString(SKY_GOLDEN.ocean); goldOceanDeep = Color3.FromHexString(SKY_GOLDEN.oceanDeep); goldGlitter = Color3.FromHexString(SKY_GOLDEN.glitter);
  /** Depth pass phase 4: the cloud layer compiled in (desktop/high); the phones' path leaves the noise out of the shader. */
  clouds = true;
  /** FEL LOOK slice 5 (look.felNightRig): the moon's glitter path on the sea (0 = none). */
  glitterPath = 0;
  oceanDepth = SKY_GOLDEN_PARAMS.oceanDepth; glitterAmt = SKY_GOLDEN_PARAMS.glitter;
  /** Depth pass phase 4: the soften's blur radius (× the 8 taps' reach): 1 on desktop/high, PHONE_SKY_BLUR on phones. */
  blur = 1;
  constructor(material: Material, clouds = true, golden = false) { super(material, PLUGIN, 300, { FEL_SKY: false, FEL_SKY_CLOUDS: false, FEL_SKY_GOLDEN: false }); this.clouds = clouds; this.golden = golden; }
  // device-perf (2026-11-12, the WebGPU trial): Babylon's default accepts GLSL only and THROWS when this is attached to a WGSL
  // (WebGPU) material. Under WGSL it adds no code, so the dome keeps its plain look. Under WebGL nothing changes (GLSL was already accepted).
  isCompatible(): boolean { return true; }
  get isEnabled(): boolean { return this._enabled; }
  set isEnabled(v: boolean) { if (this._enabled === v) return; this._enabled = v; this.markAllDefinesAsDirty(); this._enable(v); }
  prepareDefines(defines: Record<string, unknown>): void { defines.FEL_SKY = this._enabled; defines.FEL_SKY_CLOUDS = this._enabled && this.clouds; defines.FEL_SKY_GOLDEN = this._enabled && this.golden; }
  getClassName(): string { return 'SkyPlugin'; }
  getUniforms(lang?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; fragment?: string } {
    const ubo = [
      { name: 'felSkyCenter', size: 3, type: 'vec3' },
      { name: 'felSkySun', size: 4, type: 'vec4' },
      { name: 'felSkySunColor', size: 4, type: 'vec4' },
      { name: 'felSkyCloud', size: 4, type: 'vec4' },
      { name: 'felSkyCloudLit', size: 3, type: 'vec3' },
      { name: 'felSkyCloudShade', size: 3, type: 'vec3' },
      { name: 'felSkyHaze', size: 4, type: 'vec4' },
      { name: 'felSkySoften', size: 4, type: 'vec4' },
    ];
    if (this.golden) ubo.push(
      { name: 'felGoldTop', size: 3, type: 'vec3' }, { name: 'felGoldMid', size: 3, type: 'vec3' }, { name: 'felGoldHorizon', size: 3, type: 'vec3' },
      { name: 'felGoldOcean', size: 3, type: 'vec3' }, { name: 'felGoldOceanDeep', size: 3, type: 'vec3' }, { name: 'felGoldGlitter', size: 3, type: 'vec3' },
      { name: 'felGoldParams', size: 4, type: 'vec4' },
    );
    if (lang === ShaderLanguage.WGSL) return { ubo };
    return {
      ubo,
      fragment: `
        #ifdef FEL_SKY
          uniform vec3 felSkyCenter; uniform vec4 felSkySun; uniform vec4 felSkySunColor; uniform vec4 felSkyCloud;
          uniform vec3 felSkyCloudLit; uniform vec3 felSkyCloudShade; uniform vec4 felSkyHaze; uniform vec4 felSkySoften;
        #endif
        #ifdef FEL_SKY_GOLDEN
          uniform vec3 felGoldTop; uniform vec3 felGoldMid; uniform vec3 felGoldHorizon; uniform vec3 felGoldOcean; uniform vec3 felGoldOceanDeep;
          uniform vec3 felGoldGlitter; uniform vec4 felGoldParams;
        #endif`,
    };
  }
  bindForSubMesh(ubo: UniformBuffer, _scene: Scene, _engine: AbstractEngine, _subMesh: SubMesh): void {
    if (!this._enabled) return;
    ubo.updateFloat3('felSkyCenter', this.center.x, this.center.y, this.center.z);
    ubo.updateFloat4('felSkySun', this.sun.x, this.sun.y, this.sun.z, this.disc);
    ubo.updateFloat4('felSkySunColor', this.sunColor.r, this.sunColor.g, this.sunColor.b, this.glow);
    ubo.updateFloat4('felSkyCloud', this.cover, this.cloudFrom, this.time, 0);
    ubo.updateColor3('felSkyCloudLit', this.cloudLit);
    ubo.updateColor3('felSkyCloudShade', this.cloudShade);
    ubo.updateFloat4('felSkyHaze', this.haze.r, this.haze.g, this.haze.b, this.hazeAmt);
    ubo.updateFloat4('felSkySoften', this.soften, this.softenFrom, this.horizonY, this.blur);
    if (this.golden) {
      ubo.updateColor3('felGoldTop', this.goldTop); ubo.updateColor3('felGoldMid', this.goldMid); ubo.updateColor3('felGoldHorizon', this.goldHorizon);
      ubo.updateColor3('felGoldOcean', this.goldOcean); ubo.updateColor3('felGoldOceanDeep', this.goldOceanDeep); ubo.updateColor3('felGoldGlitter', this.goldGlitter);
      ubo.updateFloat4('felGoldParams', this.oceanDepth, this.glitterAmt, this.glitterPath, 0);
    }
  }
  getCustomCode(shaderType: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (lang === ShaderLanguage.WGSL || shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        #ifdef FEL_SKY_CLOUDS
          float felSkyHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
          float felSkyNoise(vec2 p) {
            vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(felSkyHash(i), felSkyHash(i + vec2(1.0, 0.0)), f.x), mix(felSkyHash(i + vec2(0.0, 1.0)), felSkyHash(i + vec2(1.0, 1.0)), f.x), f.y);
          }
          float felSkyFbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * felSkyNoise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; } return s; }
        #endif`,
      CUSTOM_FRAGMENT_BEFORE_FOG: `
        #ifdef FEL_SKY
        {
          vec3 felD = normalize(vPositionW - felSkyCenter);
          #ifdef FEL_SKY_GOLDEN
          {
            float gy = felD.y - felSkySoften.z;   // elevation above the world's horizon
            float tUp = clamp(gy / (1.0 - felSkySoften.z), 0.0, 1.0);
            vec3 g = mix(felGoldHorizon, felGoldMid, smoothstep(0.0, 0.42, tUp));
            g = mix(g, felGoldTop, smoothstep(0.35, 1.0, tUp));
            float sea = clamp(-gy / felGoldParams.x, 0.0, 1.0);   // the thin ocean band under the horizon
            vec3 oc = mix(felGoldOcean, felGoldOceanDeep, sea);
            float line = exp(-abs(gy + felGoldParams.x * 0.35) * 160.0) * felGoldParams.y * (0.6 + 0.4 * sin(felD.x * 90.0 + felD.z * 40.0));   // a faint glitter line
            oc += felGoldGlitter * line;
            if (felGoldParams.z > 0.0) {   // the moon's glitter path: a column of sparkle under the moon, narrowing toward the horizon
              float az = dot(normalize(felD.xz + vec2(0.0001)), normalize(felSkySun.xz + vec2(0.0001)));
              float path = smoothstep(0.994 - 0.01 * sea, 1.0, az) * (1.0 - 0.6 * sea) * step(0.0, -gy);
              oc += felGoldGlitter * path * felGoldParams.z * (0.5 + 0.5 * sin(felD.x * 260.0 + felD.z * 330.0 + gy * 700.0));
            }
            color.rgb = mix(g, oc, smoothstep(0.004, -0.004, gy));
            #ifdef EMISSIVE
              color.rgb *= vEmissiveInfos.y;   // a weather's night still dims the sky
            #endif
          }
          #endif
          #ifdef EMISSIVE
          if (felSkySoften.x > 0.0) {
            float up = smoothstep(felSkySoften.y, felSkySoften.y + 0.2, felD.y) * felSkySoften.x;
            if (up > 0.001) {
              vec2 uv0 = vEmissiveUV + uvOffset; vec3 b = vec3(0.0);
              for (int i = 0; i < 8; i++) { float a = float(i) * 0.785398; b += texture2D(emissiveSampler, uv0 + vec2(cos(a) * 0.014, sin(a) * 0.02) * felSkySoften.w).rgb; }
              b = b * 0.125 * vEmissiveInfos.y + vEmissiveColor;
              color.rgb = mix(color.rgb, b, up);
            }
          }
          #endif
          float felLevel = 1.0;
          #ifdef EMISSIVE
            felLevel = vEmissiveInfos.y;   // a weather's night dims the sky texture: the clouds and the sun dim with it
          #endif
          float felMu = max(dot(felD, felSkySun.xyz), 0.0);
          #ifdef FEL_SKY_CLOUDS
          if (felSkyCloud.x > 0.0 && felD.y > felSkyCloud.y) {
            vec2 cp = felD.xz / (felD.y + 0.12) * 2.8 + vec2(felSkyCloud.z * 0.012, felSkyCloud.z * 0.005);
            float n = felSkyFbm(cp + 0.35 * vec2(felSkyFbm(cp * 0.5 + 3.1), felSkyFbm(cp * 0.5 - 1.7)));   // a little domain warp: billows, not blobs
            float a = smoothstep(1.0 - felSkyCloud.x, 1.0 - felSkyCloud.x + 0.2, n);
            a *= smoothstep(felSkyCloud.y, felSkyCloud.y + 0.18, felD.y) * 0.85;
            float lit = clamp(0.45 + 0.55 * felMu + (n - 0.5) * 0.6, 0.0, 1.0);
            color.rgb = mix(color.rgb, mix(felSkyCloudShade, felSkyCloudLit, lit) * felLevel, a);
          }
          #endif
          float felGlow = pow(felMu, 10.0) * felSkySunColor.a + pow(felMu, 90.0) * felSkySunColor.a * 1.5;
          float felDisc = smoothstep(0.99955, 0.99975, felMu) * felSkySun.w;
          color.rgb += felSkySunColor.rgb * (felGlow + felDisc * 3.0) * felLevel;
          float felH = exp(-abs(felD.y - felSkySoften.z - 0.04) * 9.0) * felSkyHaze.a;
          color.rgb = mix(color.rgb, felSkyHaze.rgb * felLevel, felH);
        }
        #endif`,
    };
  }
}

export interface SkyDomeHandle { readonly meshes: readonly AbstractMesh[]; readonly keys: readonly string[]; dispose(): void }

// DEPTH PASS PHASE 4a (lane depth-light, 2026-11-25; docs/DEPTH-PASS-AUDIT.md finding 8): the phone's sky was the raw photograph — a
// smeared blob behind Blossom's trees, a flat gradient behind the hero held sideways. `look.phoneSkySoft` (0 = today) gives phones the
// plugin's cheap half: the SOFTEN (the 8-tap blur of the open sky) and the HAZE band at the horizon. No clouds (compiled out of the
// phone's shader: FEL_SKY_CLOUDS), no sun disc, no sun glow. Desktop and high are unchanged.
/** look.phoneSkySoft's shipped value: 0 = today (phones keep the photograph). */
export const PHONE_SKY_SOFT = 1;   // owner 2026-12-01: ON (was 0; docs/OWNER-DECISIONS.md 2026-12-01)
/** The phones' soften blur, × the desktop's reach. The desktop blur (~14 × 10 texels) was set to sit UNDER the procedural clouds; with
 *  no clouds on a phone it erased a bake's own cloud streaks (the Dunk's beach sunset, measured 2026-11-25). At 0.4 (~6 × 4 texels) it
 *  still smooths the photograph's compression blocks (Blossom's smeared sky) and keeps the streaks. */
export const PHONE_SKY_BLUR = 0.4;

/** Pure: desktop/high, a mode the wave-2 look reaches, not switched off; phones too with `phoneSoft` (look.phoneSkySoft) on. */
export function skyDomeWanted(tier: QualityTier, modeId: string | null, off = false, phoneSoft = 0): boolean {
  return (tier !== 'mobile' || phoneSoft >= 0.5) && wave2Look(modeId) && !off;
}

/** Give the scene's sky domes (bk_dome, nexus_sky) the live sky. Call after load(); the rig's captureVenue does. */
export function mountSkyDome(scene: Scene, mood: VenueMood, tier: QualityTier, off = false, hour: CourtHour | null = null, whole = false): SkyDomeHandle | null {
  const phone = tier === 'mobile';
  const one = !whole && sceneOneLook(scene) && !oneLookCourt(sceneModeId(scene));   // the sunset courts keep the sky they have; `whole`: a place that brings its whole light (placeLight.ts)
  if (!off && one) {   // lane/one-look: the place's own sky, where the photograph shows somewhere else
    const drawn = mountOneSky(scene, mood, tier, onePlace(sceneModeId(scene), pickedPlace(sceneModeId(scene))), oneLookToSun(mood));
    if (drawn) return drawn;
  }
  const night = !off && !one && !whole && mood === 'nightGame' && felNightRigOn(sceneModeId(scene));   // FEL Look slice 5: the Venice Night sky rides the golden gradient path with its own palette
  const golden = night || (!off && !one && !whole && felSkyGoldenOn(sceneModeId(scene)));   // phones take the golden sky's gradient and band without look.phoneSkySoft
  if (!golden && !skyDomeWanted(tier, sceneModeId(scene), off, phone ? (urlLook('look.phoneSkySoft') ?? feel('look.phoneSkySoft', PHONE_SKY_SOFT)) : 0)) return null;
  const domes = ['nexus_sky', 'bk_dome'].map((n) => scene.getMeshByName(n)).filter((m): m is AbstractMesh => !!m && !!m.material && m.material.getClassName() === 'StandardMaterial');
  if (!domes.length) return null;
  // `hour`: a picked hoops court's own hour (courtHours.ts, court.ownLight). The dome's sun, its glow, its clouds' light and the band at the
  // horizon are the place's, not the golden hour's (a sun disc with an orange glow stood in the Night Rooftop's sky). Null = as before.
  const M = hour ? { ...MOODS[mood], ...hour.light } : MOODS[mood];
  const sun = hour ? (() => { const [x, y, z] = hour.light.sunDir, l = Math.hypot(x, y, z) || 1; return { x: -x / l, y: -y / l, z: -z / l }; })() : towardSun(mood);
  const sunC = Color3.FromHexString(M.sun), skyC = Color3.FromHexString(M.sky), grd = Color3.FromHexString(M.ground);
  const plugins: { mesh: AbstractMesh; p: SkyPlugin; key: string }[] = [];
  const configure = (e: { mesh: AbstractMesh; p: SkyPlugin; key: string }): void => {
    const tex = (e.mesh.material as unknown as { emissiveTexture?: { url?: string; name?: string } | null }).emissiveTexture;
    const key = bakeKeyOf(tex, (e.mesh.metadata as { felBake?: string } | null)?.felBake ?? null);
    e.key = key;
    const L = SKY_LOOKS[key];
    e.p.soften = L.soften; e.p.softenFrom = L.softenFrom; e.p.cover = phone ? 0 : L.clouds; e.p.cloudFrom = L.cloudFrom;
    e.p.disc = !phone && L.disc && sun.y > 0.05 ? 1 : 0;
    if (hour) { e.p.disc = !phone && hour.sky.disc ? 1 : 0; if (!hour.sky.clouds) e.p.cover = 0; }
    if (night) { e.p.soften = 0; e.p.cover = felNightSkyClouds(tier) ? SKY_NIGHT_PARAMS.cloudCover : 0; e.p.cloudFrom = 0.2; e.p.disc = phone ? 0 : 1; }
    else if (golden) { e.p.soften = 0; e.p.cover = felSkyGoldenClouds(tier) ? SKY_GOLDEN_PARAMS.cloudCover : 0; e.p.cloudFrom = 0.2; e.p.disc = phone ? 0 : 1; }
  };
  for (const mesh of domes) {
    const p = new SkyPlugin(mesh.material!, !phone, golden);
    p.blur = phone ? PHONE_SKY_BLUR : 1;
    p.sun.set(sun.x, sun.y, sun.z);
    p.sunColor.copyFrom(sunC);
    p.glow = phone ? 0 : SUN_GLOW[mood] ?? 0;
    p.cloudLit.copyFrom(Color3.Lerp(Color3.White(), sunC, 0.35));
    p.cloudShade.copyFrom(Color3.Lerp(skyC, grd, 0.45).scale(0.85));
    p.haze.copyFrom(Color3.FromHexString(hazeColor(mood)));
    p.hazeAmt = mood === 'indoorArena' ? 0 : 0.32;
    if (hour) { p.glow = phone ? 0 : hour.sky.glow; p.haze.copyFrom(Color3.FromHexString(hour.sky.haze)); p.hazeAmt = hour.sky.hazeAmt; }
    if (night) {
      const [sx, sy, sz] = SKY_NIGHT_PARAMS.moonToward, sl = Math.hypot(sx, sy, sz);
      p.sun.set(sx / sl, sy / sl, sz / sl);
      p.sunColor.copyFrom(Color3.FromHexString(SKY_NIGHT.moon));
      p.glow = phone ? 0 : SKY_NIGHT_PARAMS.moonGlow;
      p.goldTop = Color3.FromHexString(SKY_NIGHT.top); p.goldMid = Color3.FromHexString(SKY_NIGHT.mid); p.goldHorizon = Color3.FromHexString(SKY_NIGHT.horizon);
      p.goldOcean = Color3.FromHexString(SKY_NIGHT.ocean); p.goldOceanDeep = Color3.FromHexString(SKY_NIGHT.oceanDeep); p.goldGlitter = Color3.FromHexString(SKY_NIGHT.glitter);
      p.oceanDepth = SKY_NIGHT_PARAMS.oceanDepth; p.glitterAmt = SKY_NIGHT_PARAMS.glitter; p.glitterPath = phone ? 0 : SKY_NIGHT_PARAMS.glitterPath;
      p.cloudLit.copyFrom(Color3.FromHexString(SKY_NIGHT.cloudLit)); p.cloudShade.copyFrom(Color3.FromHexString(SKY_NIGHT.cloudShade));
      p.haze.copyFrom(p.goldHorizon); p.hazeAmt = 0.12;
      mesh.applyFog = false;
    } else if (golden) {
      const [sx, sy, sz] = SKY_GOLDEN_PARAMS.sunToward, sl = Math.hypot(sx, sy, sz);
      p.sun.set(sx / sl, sy / sl, sz / sl);
      p.sunColor.copyFrom(Color3.FromHexString(SKY_GOLDEN.sun));
      p.glow = phone ? 0 : SKY_GOLDEN_PARAMS.sunGlow;
      p.cloudLit.copyFrom(Color3.FromHexString(SKY_GOLDEN.cloudLit)); p.cloudShade.copyFrom(Color3.FromHexString(SKY_GOLDEN.cloudShade));
      p.haze.copyFrom(p.goldHorizon); p.hazeAmt = 0.12;
      mesh.applyFog = false;
    }
    const felHaze = !off && !whole && felHazeOn(sceneModeId(scene)) ? felHazeForMood(mood, one) : null;   // FEL Look slice 6: the horizon band is the scene's haze colour
    if (felHaze) { p.haze.copyFrom(Color3.FromHexString(felHaze.color)); mesh.applyFog = false; }
    const e = { mesh, p, key: 'painted' };
    configure(e);
    p.isEnabled = true;
    plugins.push(e);
  }
  let t = 0, recheck = 0;
  const obs: Observer<Scene> = scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
    t += dt; recheck += dt;
    for (const e of plugins) { e.p.time = t; e.mesh.getAbsolutePosition().scaleToRef(1, e.p.center); }
    // a bake streams in after load (NexusWebScene swaps its painted placeholder for the jpg): look again for a few seconds
    if (recheck > 1 && t < 12) { recheck = 0; for (const e of plugins) configure(e); }
  });
  console.info(`[FEL-SKY] ${phone ? 'soft phone sky (no clouds)' : 'live sky'} on ${plugins.map((e) => `${e.mesh.name}(${e.key})`).join(', ')}`);
  return {
    get meshes() { return plugins.map((e) => e.mesh); },
    get keys() { return plugins.map((e) => e.key); },
    dispose() { scene.onBeforeRenderObservable.remove(obs); for (const e of plugins) { try { e.p.isEnabled = false; e.p.dispose(); } catch { /* the dome went first */ } } },
  };
}
