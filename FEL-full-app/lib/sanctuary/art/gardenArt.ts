/**
 * THE SANCTUARY'S LOOK PASS (lane/env-sanctuary, 2026-12-05; owner, 5 Dec: "The models and the environments still need big updates …
 * the sanctuary" → "Worlds first", "Build now + owner's art agent"; docs/PLAN-ART-10PHASE.md "The Sanctuary"). The garden as a calm,
 * living place — mostly fantasy, real heart, hopeful — from code and CC0 maps, until the art agent's hero models arrive
 * (docs/ART-BRIEF-SANCTUARY.md).
 *
 *   light    a soft warm sun from ahead-right of the gate, a painted CC0 sky (Poly Haven, public/textures/sanctuary), a gentle haze
 *            in the sky's own horizon colour, soft light shafts through the fruit trees                           (art.sanctuaryLight)
 *   ground   CC0 PBR lawn (with a slow two-green variation so it never tiles), worn paths, cobbled plaza, mossy stone, wood,
 *            a clear pond with ripples in its surface; the land rolls up into hills past the fence           (art.sanctuaryGround)
 *   dressing grass tufts and flower beds on open grass, reeds and stones in the pond's shallows, a spring spilling into it, a deck
 *            and lanterns under the rest shelter, trees on the hills, and the old tree past the north fence  (art.sanctuaryDressing)
 *   life     a breeze through everything that grows, butterflies over the flowers, glints rising from the crystals and motes in the
 *            light, rings on the pond, birds far off                                                              (art.sanctuaryLife)
 *
 * WHAT IT NEVER TOUCHES: the walk rules (layout.ts is read, never changed), the creatures, the camera, any trigger, any tuned number.
 * Ground cover inside the fence is knee-high or lower on open walkable grass; everything taller stands in the pond or past the fence
 * (plan.ts holds that, and its test). Each part is undone by `set(false)` exactly (the frozen-frame on/off/on proof,
 * scripts/probes/env-sanctuary/garden-art.mts), and with every knob at 0 nothing here is built at all.
 *
 * Phones: the same garden at fewer instances (PHONE counts below), the colour maps only (no normal maps), shafts thinner and fewer.
 */

import {
  Color3, Color4, Constants, DynamicTexture, Matrix, Mesh, MeshBuilder, PBRMaterial, Quaternion, Scene, StandardMaterial, Texture,
  TransformNode, Vector3, VertexData,
} from '@babylonjs/core';
import type { AbstractMesh, Material } from '@babylonjs/core';
import type { LightRigHandle } from '@/lib/babylon/scene/LightRig';
import { HAZE_DENSITY, atmosphereWanted, hazeColor } from '@/lib/babylon/scene/Atmosphere';
import { lookFeatureOff } from '@/lib/babylon/scene/graphicsSetting';
import { useSelfHostedKtx2 } from '@/lib/babylon/core/ktx2Decoder';
import { loadMasters } from '@/lib/adventure/coast/zoneView';
import { feel } from '@/lib/feel-panel/feel';
import { CRYSTALS, FRUIT_TREES, PLAZA, POND, SHELTER, hash01 } from '../layout';
import {
  DECK, FLAT_HALF, HEART_TREE, PATHS, SPRING, butterflyAt, coverSpots, farTrees, flowerSpots, hillY, moteAt, pathRibbon, pondStones,
  reedSpots, type P2, type Placed,
} from './plan';
import { GroundVaryPlugin, SwayPlugin, groundVaryOn, swayOn } from './shaders';
import { SANCTUARY_ART_DRESSING, SANCTUARY_ART_GROUND, SANCTUARY_ART_LIFE, SANCTUARY_ART_LIGHT } from './knobs';

const TEX = '/textures/sanctuary/';

/** How many of each thing, on desktop/TV and on a phone. */
export const ART_COUNTS = {
  tufts: { desktop: 900, phone: 200 },
  flowers: { desktop: 220, phone: 70 },
  reeds: { desktop: 64, phone: 28 },
  farTrees: { desktop: 150, phone: 70 },
  boulders: { desktop: 36, phone: 16 },
  butterflies: { desktop: 12, phone: 6 },
  motes: { desktop: 42, phone: 18 },
  shafts: { desktop: 3, phone: 0 },
  birds: { desktop: 5, phone: 3 },
} as const;

/** The light this pass gives the garden (kept beside the shipped daylight mood, which is untouched). */
export const GARDEN_LIGHT = {
  /** Toward the sun: ahead-right of the gate (the camera looks north from it), 50° up. */
  sunAzDeg: 35, sunElevDeg: 50,
  sun: '#fff0d6', sunIntensity: 2.35,
  hemiSky: '#dcebf7', hemiGround: '#6d7a4a', hemiIntensity: 0.95,
  /** The haze: the sky's own horizon colour; half gone at `hazeHalfM`. */
  haze: '#aabbd2', hazeHalfM: 140,
} as const;

/** Where the sky photograph's sun sits (u across, measured from the image: scripts/art/sanctuary-textures.mts's source). */
const SKY_SUN_U = 0.607;

export interface GardenArtStats {
  on: boolean; parts: { light: boolean; ground: boolean; dressing: boolean; life: boolean };
  meshes: number; instances: number; textures: number; swapped: number; hidden: number;
}

export interface GardenArt {
  /** The garden's clock: called from the mode's update (so a frozen frame is frozen). */
  frame(dt: number): void;
  /** Switch the whole pass on or off at runtime (the frozen-frame A/B). Off is the garden exactly as before. */
  set(on: boolean): void;
  readonly on: boolean;
  stats(): GardenArtStats;
  dispose(): void;
}

type Tier = LightRigHandle['tier'];

/** Mount the look pass. Null when every art knob is 0 (nothing is built). */
export function mountGardenArt(scene: Scene, o: { lights: LightRigHandle; tier: Tier; viewReady?: Promise<void> }): GardenArt | null {
  const P = {
    light: feel('art.sanctuaryLight', SANCTUARY_ART_LIGHT) >= 0.5,
    ground: feel('art.sanctuaryGround', SANCTUARY_ART_GROUND) >= 0.5,
    dressing: feel('art.sanctuaryDressing', SANCTUARY_ART_DRESSING) >= 0.5,
    life: feel('art.sanctuaryLife', SANCTUARY_ART_LIFE) >= 0.5,
  };
  if (!P.light && !P.ground && !P.dressing && !P.life) return null;
  const phone = o.tier === 'mobile';
  const N = (k: keyof typeof ART_COUNTS) => ART_COUNTS[k][phone ? 'phone' : 'desktop'];
  useSelfHostedKtx2();

  const own: AbstractMesh[] = [];
  const mats: Material[] = [];
  const texs: Texture[] = [];
  const nodes: TransformNode[] = [];
  const apply: Array<() => void> = [];
  const revert: Array<() => void> = [];
  const sways: SwayPlugin[] = [];
  const varies: GroundVaryPlugin[] = [];
  const tickers: Array<(t: number, dt: number) => void> = [];
  let instances = 0, swapped = 0, hidden = 0;
  let on = true, t = 0, disposed = false;

  const keep = <T extends AbstractMesh>(m: T, receive = true): T => { m.isPickable = false; m.receiveShadows = receive; own.push(m); return m; };
  const tex = (name: string, u = 1, v = u): Texture => {
    const x = new Texture(`${TEX}${name}.ktx2`, scene, false, false);
    x.wrapU = Texture.WRAP_ADDRESSMODE; x.wrapV = Texture.WRAP_ADDRESSMODE; x.uScale = u; x.vScale = v;
    x.anisotropicFilteringLevel = phone ? 2 : 8;
    texs.push(x);
    return x;
  };
  /** A surface material: PBR on desktop and TV; on a phone the same colour map on a StandardMaterial (the first phone measure read the
   *  PBR ground's fill cost on every pixel below the horizon; the old garden's ground was a StandardMaterial). */
  type Surf = PBRMaterial | StandardMaterial;
  const pbr = (name: string, o2: { diff?: string; nor?: string; tint?: string; phoneTint?: string; rough?: number; u?: number; v?: number; emissive?: string; alpha?: number }): Surf => {
    if (phone) {
      const m = new StandardMaterial(`sanct_art_${name}`, scene);
      const t = o2.phoneTint ?? o2.tint;   // StandardMaterial multiplies in display colour: the lawn needs its own, greener tint
      m.diffuseColor = t ? Color3.FromHexString(t) : Color3.White();
      m.specularColor = Color3.Black();
      if (o2.diff) m.diffuseTexture = tex(o2.diff, o2.u ?? 1, o2.v ?? o2.u ?? 1);
      if (o2.emissive) m.emissiveColor = Color3.FromHexString(o2.emissive);
      if (o2.alpha !== undefined) m.alpha = o2.alpha;
      mats.push(m);
      return m;
    }
    const m = new PBRMaterial(`sanct_art_${name}`, scene);
    m.metallic = 0; m.roughness = o2.rough ?? 0.92;
    m.albedoColor = o2.tint ? Color3.FromHexString(o2.tint).toLinearSpace() : Color3.White();   // PBR colours are linear
    if (o2.diff) m.albedoTexture = tex(o2.diff, o2.u ?? 1, o2.v ?? o2.u ?? 1);
    if (o2.nor) { m.bumpTexture = tex(o2.nor, o2.u ?? 1, o2.v ?? o2.u ?? 1); m.bumpTexture.level = 0.9; }
    if (o2.emissive) m.emissiveColor = Color3.FromHexString(o2.emissive);
    if (o2.alpha !== undefined) m.alpha = o2.alpha;
    mats.push(m);
    return m;
  };
  /** Cut-out cards (grass, reeds): the painted map's alpha, tested, both faces lit. */
  const cutout = (m: Surf, map: Texture, cut: number): void => {
    if (m instanceof PBRMaterial) { m.albedoTexture = map; m.useAlphaFromAlbedoTexture = true; } else { m.diffuseTexture = map; m.useAlphaFromDiffuseTexture = true; }
    m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST; m.alphaCutOff = cut; m.backFaceCulling = false; m.twoSidedLighting = true;
  };
  const std = (name: string, hex: string, o2: { emissive?: number; alpha?: number; unlit?: boolean } = {}): StandardMaterial => {
    const m = new StandardMaterial(`sanct_art_${name}`, scene);
    m.diffuseColor = Color3.FromHexString(hex); m.specularColor = Color3.Black();
    if (o2.emissive !== undefined) m.emissiveColor = Color3.FromHexString(hex).scale(o2.emissive);
    if (o2.unlit) { m.disableLighting = true; m.diffuseColor = Color3.Black(); m.emissiveColor = Color3.FromHexString(hex); }
    if (o2.alpha !== undefined) m.alpha = o2.alpha;
    mats.push(m);
    return m;
  };
  /** Swap a garden mesh's material for this pass's while on (the original comes back on off). */
  const swap = (mesh: AbstractMesh | null, mat: Material) => {
    if (!mesh) return;
    const before = mesh.material;
    apply.push(() => { mesh.material = mat; });
    revert.push(() => { mesh.material = before; });
    swapped++;
  };
  /** Hide a garden mesh while on. */
  const hide = (mesh: AbstractMesh | null) => {
    if (!mesh) return;
    const was = mesh.isEnabled(false);
    apply.push(() => mesh.setEnabled(false));
    revert.push(() => mesh.setEnabled(was));
    hidden++;
  };
  const byName = (n: string) => scene.getMeshByName(n);
  const thin = (mesh: Mesh, at: Placed[], y: (p: Placed) => number = () => 0, tilt = 0): void => {
    const buf = new Float32Array(at.length * 16);
    const q = new Quaternion(), s = new Vector3(), tr = new Vector3(), m = new Matrix();
    at.forEach((p, i) => {
      Quaternion.RotationYawPitchRollToRef(p.yaw, tilt ? (hash01(i, 7, 5) - 0.5) * tilt : 0, tilt ? (hash01(i, 8, 5) - 0.5) * tilt : 0, q);
      s.setAll(p.scale); tr.set(p.x, y(p), p.z);
      Matrix.ComposeToRef(s, q, tr, m); m.copyToArray(buf, i * 16);
    });
    mesh.thinInstanceSetBuffer('matrix', buf, 16, true);
    mesh.thinInstanceRefreshBoundingInfo(false);
    instances += at.length;
  };
  const painted = (name: string, w: number, h: number, paint: (g: CanvasRenderingContext2D) => void): DynamicTexture => {
    const d = new DynamicTexture(`sanct_art_${name}`, { width: w, height: h }, scene, true);
    const g = d.getContext() as unknown as CanvasRenderingContext2D;
    g.clearRect(0, 0, w, h); paint(g); d.update(true); d.hasAlpha = true;
    d.wrapU = Texture.CLAMP_ADDRESSMODE; d.wrapV = Texture.CLAMP_ADDRESSMODE;
    texs.push(d);
    return d;
  };

  const toward = (() => {
    const az = (GARDEN_LIGHT.sunAzDeg * Math.PI) / 180, el = (GARDEN_LIGHT.sunElevDeg * Math.PI) / 180;
    return new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  })();

  // ═══ LIGHT AND AIR ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
  if (P.light) {
    const L = o.lights;
    // today's light, as the rig left it (the haze today is the Atmosphere's, mounted after load when nothing else fogs the scene)
    const today = {
      dir: L.sun.direction.clone(), sun: L.sun.diffuse.clone(), sunI: L.sun.intensity,
      hemiSky: L.hemi.diffuse.clone(), hemiGround: L.hemi.groundColor.clone(), hemiI: L.hemi.intensity,
      clear: scene.clearColor.clone(),
      fog: { mode: scene.fogMode, density: scene.fogDensity, color: scene.fogColor.clone() },
    };
    const todayHaze = atmosphereWanted({ fogMode: today.fog.mode, hasVenueSky: !!scene.getMeshByName('nexus_sky'), modeId: 'sanctuary', mood: L.mood, off: lookFeatureOff('air') })
      ? { mode: Scene.FOGMODE_EXP2, density: HAZE_DENSITY[L.mood], color: Color3.FromHexString(hazeColor(L.mood)) }
      : today.fog;
    const haze = Color3.FromHexString(GARDEN_LIGHT.haze);
    apply.push(() => {
      L.sun.direction.copyFrom(toward.scale(-1));
      L.sun.diffuse = Color3.FromHexString(GARDEN_LIGHT.sun); L.sun.intensity = GARDEN_LIGHT.sunIntensity;
      L.hemi.diffuse = Color3.FromHexString(GARDEN_LIGHT.hemiSky); L.hemi.groundColor = Color3.FromHexString(GARDEN_LIGHT.hemiGround);
      L.hemi.intensity = GARDEN_LIGHT.hemiIntensity;
      scene.fogMode = Scene.FOGMODE_EXP2; scene.fogDensity = Math.sqrt(Math.LN2) / GARDEN_LIGHT.hazeHalfM; scene.fogColor = haze.clone();
      scene.clearColor = new Color4(haze.r, haze.g, haze.b, 1);
    });
    revert.push(() => {
      L.sun.direction.copyFrom(today.dir); L.sun.diffuse = today.sun.clone(); L.sun.intensity = today.sunI;
      L.hemi.diffuse = today.hemiSky.clone(); L.hemi.groundColor = today.hemiGround.clone(); L.hemi.intensity = today.hemiI;
      // the haze the scene has today: the Atmosphere's (it stands down once this pass has fogged the scene at load)
      scene.fogMode = todayHaze.mode; scene.fogDensity = todayHaze.density; scene.fogColor = todayHaze.color.clone();
      scene.clearColor = today.clear.clone();
    });

    // the sky: a dome from the horizon (with a skirt below it) to the zenith, the CC0 photograph's upper half, its sun where ours is
    const skyMesh = keep(skyDome(scene, (GARDEN_LIGHT.sunAzDeg / 360) - SKY_SUN_U), false);
    const skyMat = std('sky', '#000000');
    skyMat.disableLighting = true; skyMat.emissiveTexture = tex('sky'); skyMat.emissiveTexture.wrapV = Texture.CLAMP_ADDRESSMODE; skyMat.emissiveTexture.level = 1.12;
    skyMat.backFaceCulling = false; skyMat.disableDepthWrite = true; skyMat.fogEnabled = false;
    skyMesh.material = skyMat; skyMesh.infiniteDistance = true; skyMesh.applyFog = false; skyMesh.renderingGroupId = 0;
    for (const m of scene.meshes.filter((x) => x.name.startsWith('bk_'))) hide(m);

    // light shafts: soft warm beams leaning from the sun through the fruit trees' crowns (desktop and TV: on a phone two big additive
    // quads cost fill rate the rig measured, for little)
    if (N('shafts') > 0) {
    const shaftTex = painted('shaft', 64, 256, (g) => {
      const gv = g.createLinearGradient(0, 256, 0, 0);
      gv.addColorStop(0, 'rgba(255,255,255,0)'); gv.addColorStop(0.25, 'rgba(255,255,255,0.75)'); gv.addColorStop(0.65, 'rgba(255,255,255,0.45)'); gv.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gv; g.fillRect(0, 0, 64, 256);
      g.globalCompositeOperation = 'destination-in';
      const gh = g.createLinearGradient(0, 0, 64, 0);
      gh.addColorStop(0, 'rgba(0,0,0,0)'); gh.addColorStop(0.5, 'rgba(0,0,0,1)'); gh.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gh; g.fillRect(0, 0, 64, 256);
    });
    const shaftMat = std('shaft', '#fff2d2', { unlit: true });
    shaftMat.opacityTexture = shaftTex; shaftMat.alpha = 0.11; shaftMat.alphaMode = Constants.ALPHA_ADD; shaftMat.backFaceCulling = false;
    shaftMat.disableDepthWrite = true; shaftMat.fogEnabled = true;
    const shaft = keep(crossedQuads(scene, 'sanct_art_shafts', 1, 1, 0.5), false);
    shaft.material = shaftMat;
    // only the trees north of the plaza: a beam close to the camera on the way in reads as a slab, not light
    const shaftAt: P2[] = FRUIT_TREES.filter((tr) => tr.z > 1).map((tr) => ({ x: tr.x, z: tr.z })).slice(0, N('shafts'));
    const len = 17, wide = phone ? 2.2 : 3.2;
    const axis = toward.clone().normalize();
    const qa = quatFromUp(axis);
    const sbuf = new Float32Array(shaftAt.length * 16);
    shaftAt.forEach((p, i) => {
      const spin = Quaternion.RotationAxis(axis, hash01(i, 2, 9) * Math.PI);
      const q = spin.multiply(qa);
      const c = new Vector3(p.x, 1.2, p.z).add(axis.scale(len * 0.5));
      Matrix.Compose(new Vector3(wide * (0.8 + hash01(i, 3, 9) * 0.5), len, wide), q, c).copyToArray(sbuf, i * 16);
    });
    shaft.thinInstanceSetBuffer('matrix', sbuf, 16, true);
    shaft.thinInstanceRefreshBoundingInfo(false);
    instances += shaftAt.length;
    tickers.push((tt) => { shaftMat.alpha = 0.095 + 0.03 * Math.sin(tt * 0.35) + 0.012 * Math.sin(tt * 1.1); });
    }
  }

  // ═══ GROUND AND MATERIALS ═══════════════════════════════════════════════════════════════════════════════════════════════════════
  let lawn: Material | null = null;
  if (P.ground) {
    lawn = pbr('lawn', { diff: 'lawn_diff', nor: 'lawn_nor', tint: '#d4f2a8', phoneTint: '#9fdc6e', rough: 0.96 });
    // the lawn's slow colour variation is three noise octaves on every ground pixel: desktop and TV only (a phone's fill rate)
    if (lawn instanceof PBRMaterial) varies.push(groundVaryOn(lawn));
    // the land: flat lawn exactly where the garden's ground is (y 0 inside FLAT_HALF), rolling up into hills past the fence
    const land = keep(terrain(scene, 260, phone ? 72 : 112, 4));
    land.material = lawn;
    hide(byName('sanct_ground'));

    // paths: one strip, soft at the edges (vertex alpha), a hair above the lawn
    const pathMat = pbr('path', { diff: 'path_diff', nor: 'path_nor', tint: '#e8dccb', rough: 0.95 });
    pathMat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND; pathMat.zOffset = -2;
    const paths = keep(ribbons(scene, 0.014, 3.2));
    paths.material = pathMat; paths.hasVertexAlpha = true;

    // the plaza's stones, its rim, the pond's rim, the climb wall: cobbles and mossy rock
    const plaza = pbr('plaza', { diff: 'plaza_diff', nor: 'plaza_nor', tint: '#f2ece2', rough: 0.85, u: 6 });
    swap(byName('sanct_plaza'), plaza);
    const rimStone = pbr('rimStone', { diff: 'rock_diff', nor: 'rock_nor', tint: '#d9d2c4', rough: 0.9, u: 14, v: 1 });
    swap(byName('sanct_plaza_rim'), rimStone);
    const pondRim = pbr('pondRim', { diff: 'rock_diff', nor: 'rock_nor', tint: '#c9c7b8', rough: 0.88, u: 16, v: 1 });
    swap(byName('sanct_pond_rim'), pondRim);
    const ledge = pbr('ledge', { diff: 'rock_diff', nor: 'rock_nor', tint: '#e2b48a', rough: 0.9, u: 2 });
    for (let k = 0; k < 5; k++) swap(byName(`sanct_ledge${k}`), ledge);

    // wood: the shelter's posts and roof (the roof keeps its placeholder red: the owner's palette call, 2026-12-01), the sand pit's rim
    const posts = pbr('posts', { diff: 'wood_diff', nor: 'wood_nor', tint: '#b07a52', rough: 0.85, u: 1, v: 2 });
    for (let k = 0; k < 4; k++) swap(byName(`sanct_post${k}`), posts);
    const roof = pbr('roof', { diff: 'wood_diff', nor: 'wood_nor', tint: '#c2404f', rough: 0.8, u: 4 });
    swap(byName('sanct_roof-1'), roof); swap(byName('sanct_roof1'), roof);
    const sandRim = pbr('sandRim', { diff: 'wood_diff', tint: '#a97a55', rough: 0.85, u: 12, v: 1 });
    swap(byName('sanct_sand_rim'), sandRim);
    const fence = pbr('fence', { tint: '#9c7150', rough: 0.85 });
    for (const m of scene.meshes.filter((x) => x.name.startsWith('sanct_rail_') || x.name === 'sanct_fencepost' || x.name === 'sanct_gate_arch')) swap(m, fence);

    // the pond: clear water over a deep bed, the sky's light on it, a moving surface
    const bed = pbr('pondBed', { tint: '#20363a', rough: 1 });
    swap(byName('sanct_pond_bed'), bed);
    const water = new PBRMaterial('sanct_art_water', scene);
    water.albedoColor = Color3.FromHexString('#1d5a64'); water.metallic = 0; water.roughness = 0.06; water.alpha = 0.82;
    water.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND; water.environmentIntensity = 1.2; water.specularIntensity = 1.4;
    const ripple = rippleNormal(scene, 'sanct_art_rippleN');
    ripple.uScale = 3; ripple.vScale = 3; water.bumpTexture = ripple; water.bumpTexture.level = 0.55;
    texs.push(ripple); mats.push(water);
    swap(byName('sanct_pond_water'), water);
    tickers.push((tt) => { ripple.uOffset = tt * 0.011; ripple.vOffset = tt * 0.007; });

    // the deck under the shelter: planks, 3 cm high (the walk rules keep it grass: nothing to trip on)
    const deckMat = pbr('deck', { diff: 'wood_diff', nor: 'wood_nor', tint: '#d8b994', rough: 0.85, u: 3, v: 2 });
    const deck = keep(MeshBuilder.CreateBox('sanct_art_deck', { width: DECK.maxX - DECK.minX, height: 0.06, depth: DECK.maxZ - DECK.minZ }, scene));
    deck.position.set((DECK.minX + DECK.maxX) / 2, 0, (DECK.minZ + DECK.maxZ) / 2); deck.material = deckMat;
  }

  // ═══ SET DRESSING ════════════════════════════════════════════════════════════════════════════════════════════════════════════════
  const kitFoliage: Material[] = [];
  if (P.dressing) {
    // grass tufts on open grass
    const bladeTex = painted('blades', 128, 128, paintBlades);
    const tuftMat = pbr('tuft', { tint: '#eef7dc', rough: 0.95 });
    cutout(tuftMat, bladeTex, 0.45);
    const tuft = keep(crossedQuads(scene, 'sanct_art_tufts', 0.55, 0.38, 0, 3));
    tuft.material = tuftMat;
    thin(tuft, coverSpots(N('tufts'), 3, 0.7, 1.35));
    if (P.life) sways.push(swayOn(tuftMat, { amp: 0.07, y0: 0.05, h: 0.33, lean: 0.25 }));

    // flowers: stems and leaves in one draw, the heads (five colours) in another
    const flowers = flowerSpots(N('flowers'), 5);
    const clusters: Placed[] = [];
    flowers.forEach((f, i) => { for (let j = 0; j < 3; j++) { const a = j * 2.1 + i; clusters.push({ x: f.x + Math.cos(a) * 0.22 * f.scale, z: f.z + Math.sin(a) * 0.22 * f.scale, yaw: f.yaw + j, scale: f.scale * (0.85 + j * 0.1) }); } });
    const stemMat = pbr('stem', { tint: '#5d8f3c', rough: 0.9 }); stemMat.backFaceCulling = false;
    const stems = keep(flowerStem(scene)); stems.material = stemMat;
    thin(stems, clusters);
    const headMat = pbr('petal', { rough: 0.7 }); headMat.backFaceCulling = false; headMat.emissiveColor = new Color3(0.06, 0.05, 0.05);
    const heads = keep(flowerHead(scene)); heads.material = headMat;
    thin(heads, clusters);
    const palette = ['#f472b6', '#facc15', '#fff7ed', '#a78bfa', '#60a5fa', '#fb923c'].map((h) => Color3.FromHexString(h).toLinearSpace());
    const cbuf = new Float32Array(clusters.length * 4);
    clusters.forEach((_, i) => { const c = palette[Math.floor(hash01(Math.floor(i / 3), 9, 13) * palette.length)]; cbuf.set([c.r, c.g, c.b, 1], i * 4); });
    heads.thinInstanceSetBuffer('color', cbuf, 4, true);
    if (P.life) { sways.push(swayOn(stemMat, { amp: 0.05, y0: 0, h: 0.4, lean: 0.2 })); sways.push(swayOn(headMat, { amp: 0.05, y0: 0, h: 0.4, lean: 0.2 })); }
    // the old flat flower blobs give way to these
    for (let k = 0; k < 4; k++) hide(byName(`sanct_flowers${k}`));

    // reeds in the pond's shallows
    const reedTex = painted('reeds', 128, 256, paintReeds);
    const reedMat = pbr('reed', { tint: '#f1f6e6', rough: 0.9 });
    cutout(reedMat, reedTex, 0.4);
    const reeds = keep(crossedQuads(scene, 'sanct_art_reeds', 0.7, 1.35, 0, 2));
    reeds.material = reedMat;
    thin(reeds, reedSpots(N('reeds'), 7));
    if (P.life) sways.push(swayOn(reedMat, { amp: 0.14, y0: 0.2, h: 1.1, lean: 0.3 }));

    // stones: set into the pond's edge, heaped into the spring, and boulders out on the slopes
    const stoneMat = pbr('stone', { diff: 'rock_diff', nor: 'rock_nor', tint: '#cfcab8', rough: 0.9, u: 1.5 });
    const stone = keep(rockMesh(scene, 'sanct_art_stones'));
    stone.material = stoneMat;
    const heap: Placed[] = [];
    for (let k = 0; k < 9; k++) { const a = k * 2.4, r = k === 0 ? 0 : 0.55 + (k % 3) * 0.25; heap.push({ x: SPRING.x + Math.cos(a) * r, z: SPRING.z + Math.sin(a) * r, yaw: k, scale: k === 0 ? 1.5 : 0.75 + (k % 2) * 0.25 }); }
    const boulders: Placed[] = [];
    for (let k = 0; k < N('boulders') * 4 && boulders.length < N('boulders'); k++) {
      const a = hash01(k, 1, 17) * Math.PI * 2, r = 35 + hash01(k, 2, 17) * 40, x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (Math.max(Math.abs(x), Math.abs(z)) < FLAT_HALF - 1 || (Math.abs(x) < 7 && z < 0)) continue;
      boulders.push({ x, z, yaw: a * 3, scale: 1.2 + hash01(k, 3, 17) * 2.2 });
    }
    const stones = [...pondStones(28, 11), ...heap, ...boulders];
    thin(stone, stones, (p) => (p.x === SPRING.x && p.z === SPRING.z ? SPRING.h * 0.35 : Math.max(0, hillY(p.x, p.z)) + 0.05 * p.scale), 0.5);

    // the spring: water spilling down the heap's face toward the middle of the pond
    const fallTex = painted('fall', 64, 256, paintFall);
    fallTex.wrapV = Texture.WRAP_ADDRESSMODE;
    const fallMat = std('fall', '#dff3ff', { unlit: true });
    fallMat.opacityTexture = fallTex; fallMat.diffuseTexture = null; fallMat.alpha = 0.85; fallMat.backFaceCulling = false; fallMat.disableDepthWrite = true;
    const fall = keep(MeshBuilder.CreatePlane('sanct_art_fall', { width: 0.9, height: 1.7 }, scene), false);
    const inward = new Vector3(POND.x - SPRING.x, 0, POND.z - SPRING.z).normalize();
    fall.position.set(SPRING.x + inward.x * 0.85, SPRING.h * 0.5, SPRING.z + inward.z * 0.85);
    fall.rotation.y = Math.atan2(inward.x, inward.z); fall.rotation.x = 0.35;
    fall.material = fallMat;
    if (P.life) tickers.push((tt) => { fallTex.vOffset = tt * 0.9; });

    // the shelter: paper lanterns under the roof's eaves, glowing softly
    const lanternMat = std('lantern', '#ffb95e', { emissive: 0.7 });
    const lantern = keep(MeshBuilder.CreateSphere('sanct_art_lanterns', { diameterX: 0.26, diameterY: 0.34, diameterZ: 0.26, segments: 8 }, scene), false);
    lantern.material = lanternMat;
    // along the east and west eaves (the ridge runs north-south), clear of the follow camera's line down the middle
    const lanterns: Placed[] = [];
    for (const x of [SHELTER.minX + 0.9, SHELTER.maxX - 0.9]) for (const z of [SHELTER.minZ + 1.6, (SHELTER.minZ + SHELTER.maxZ) / 2, SHELTER.maxZ - 1.6]) lanterns.push({ x, z, yaw: z, scale: 1 });
    thin(lantern, lanterns, () => 2.55);
    if (P.life) {
      const lbuf = new Float32Array(lanterns.length * 16);
      lantern.thinInstanceSetBuffer('matrix', lbuf, 16, false);
      const m = new Matrix();
      tickers.push((tt) => {
        lanterns.forEach((p, i) => { Matrix.RotationYawPitchRollToRef(p.yaw + Math.sin(tt * 0.7 + i) * 0.2, Math.sin(tt * 0.9 + i * 1.3) * 0.05, 0, m); m.setTranslationFromFloats(p.x, 2.55 + Math.sin(tt * 1.1 + i) * 0.02, p.z); m.copyToArray(lbuf, i * 16); });
        lantern.thinInstanceBufferUpdated('matrix');
      });
    }

    // the old tree past the north fence: bark, a broad leafy crown, blossoms that glow
    const tree = heartTree(scene, phone);
    for (const m of tree.meshes) keep(m, false);
    const bark = pbr('bark', { diff: 'bark_diff', nor: 'bark_nor', tint: '#b9a48e', rough: 0.95, u: 2, v: 3 });
    tree.trunk.material = bark;
    const crownMat = pbr('crown', { diff: 'lawn_diff', tint: '#a8d98a', phoneTint: '#8fd067', rough: 0.9, u: 3 });
    crownMat.emissiveColor = Color3.FromHexString('#0e1a07');
    tree.crown.material = crownMat;
    const bloomMat = std('bloom', '#ffd6e8', { emissive: 0.9 });
    tree.blooms.material = bloomMat;
    if (P.life) {
      sways.push(swayOn(crownMat, { amp: 0.3, y0: 8, h: 12, lean: 0.15 }));
      sways.push(swayOn(bloomMat, { amp: 0.35, y0: 0, h: 1, lean: 0.15 }));
      tickers.push((tt) => { bloomMat.emissiveColor.copyFromFloats(1, 0.84, 0.91).scaleInPlace(0.75 + 0.2 * Math.sin(tt * 0.8)); });
    }
    instances += tree.bloomCount;
  }

  // the kit's trees (the view's and the far ring): natural greens instead of the kit's mint, and the breeze
  const KIT_TINT: Record<string, string> = { leafsGreen: '#4f8a3d', leafsDark: '#2f5e35', grass: '#4d8a39', woodBark: '#8a6447', woodBarkDark: '#6e4c3a', dirt: '#8a6447' };
  const tintKit = (mesh: AbstractMesh) => {
    const m = mesh.material as PBRMaterial | null;
    if (!m || !(m instanceof PBRMaterial)) return;
    const key = Object.keys(KIT_TINT).find((k) => m.name === k || m.name.startsWith(`${k}`) || m.name.includes(k));
    if (!key) return;
    const before = m.albedoColor.clone();
    const after = Color3.FromHexString(KIT_TINT[key]).toLinearSpace();
    apply.push(() => { m.albedoColor = after.clone(); });
    revert.push(() => { m.albedoColor = before.clone(); });
    swapped++;
    if (/leaf|grass/i.test(key)) kitFoliage.push(m);
  };

  const ready = (async () => {
    if (!P.dressing) return;
    // the view's own kit trees: tint them once they have all landed (they load after the garden is usable)
    await (o.viewReady ?? Promise.resolve());
    if (disposed) return;
    for (const m of scene.meshes.filter((x) => x.name.startsWith('coast_prop_sanct_'))) tintKit(m);
    // the far ring of trees on the hills
    const ring = farTrees(N('farTrees'), 21);
    const files: Array<[string, string, number]> = [['pine', 'tree_pineRoundA.glb', 0.45], ['oak', 'tree_oak.glb', 0.35], ['tall', 'tree_tall.glb', 0.2]];
    let from = 0;
    for (const [id, file, share] of files) {
      if (disposed || scene.isDisposed) return;
      const masters = await loadMasters(scene, { id: `sanct_art_${id}`, kit: 'nature', file, tall: true });
      if (disposed || scene.isDisposed) { for (const m of masters) m.dispose(); return; }
      const n = Math.round(ring.length * share), at = ring.slice(from, from + n); from += n;
      for (const m of masters) { keep(m, false); thin(m as Mesh, at, (p) => hillY(p.x, p.z) - 0.2); m.setEnabled(on); tintKit(m); }
    }
    // the tints apply now if the pass is on (the apply list above ran before these were added)
    if (P.life) for (const m of kitFoliage) { const s = swayOn(m, { amp: 0.18, y0: 0.6, h: 1.4, lean: 0.15 }); if (!sways.includes(s)) sways.push(s); s.t = t; s.gain = on ? 1 : 0; }
    if (on) runApply(); else runRevert();
  })().catch(() => { /* the garden works without its far trees */ });

  // ═══ LIFE ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
  if (P.life) {
    // butterflies: two painted wings each, beating, looping lazily over the flower beds
    const wingTex = painted('wing', 64, 64, paintWing);
    const wingMat = std('wing', '#ffffff', { emissive: 0.25 });
    wingMat.diffuseTexture = wingTex; wingMat.useAlphaFromDiffuseTexture = true; wingMat.backFaceCulling = false;
    (wingMat as unknown as { transparencyMode: number }).transparencyMode = 1; wingMat.alphaCutOff = 0.4;
    const wing = keep(wingQuad(scene), false); wing.material = wingMat; wing.alwaysSelectAsActiveMesh = true;
    const homes: P2[] = [{ x: 0, z: 8.6 }, { x: -8.4, z: -3.5 }, { x: 8.2, z: -5 }, { x: 8, z: 6 }, { x: -6.5, z: 8.5 }, { x: 3, z: -12 }, { x: -3, z: -9 }, { x: 13, z: 1 }, { x: -12, z: 5 }, { x: 5, z: 12 }, { x: -4, z: 13 }, { x: 10, z: -10 }];
    const nb = N('butterflies');
    const wbuf = new Float32Array(nb * 2 * 16), wcol = new Float32Array(nb * 2 * 4);
    const wingCols = ['#fb923c', '#fde047', '#ffffff', '#7dd3fc', '#f0abfc'].map((h) => Color3.FromHexString(h).toLinearSpace());
    for (let i = 0; i < nb; i++) { const c = wingCols[i % wingCols.length]; wcol.set([c.r, c.g, c.b, 1], i * 8); wcol.set([c.r, c.g, c.b, 1], i * 8 + 4); }
    wing.thinInstanceSetBuffer('matrix', wbuf, 16, false);
    wing.thinInstanceSetBuffer('color', wcol, 4, true);
    instances += nb * 2;
    const mm = new Matrix(), mr = new Matrix(), ms = new Matrix();
    tickers.push((tt) => {
      for (let i = 0; i < nb; i++) {
        const b = butterflyAt(i, tt, homes[i % homes.length]);
        for (const side of [-1, 1]) {
          Matrix.ScalingToRef(side, 1, 1, ms);
          Matrix.RotationYawPitchRollToRef(b.yaw, 0, side * (0.15 + b.flap * 1.1), mr);
          ms.multiplyToRef(mr, mm);
          mm.setTranslationFromFloats(b.x, b.y, b.z);
          mm.copyToArray(wbuf, (i * 2 + (side < 0 ? 0 : 1)) * 16);
        }
      }
      wing.thinInstanceBufferUpdated('matrix');
    });

    // glints rising from the crystals, and pale motes drifting in the light
    const moteMat = std('mote', '#fff6d0', { unlit: true });
    moteMat.alphaMode = Constants.ALPHA_ADD; moteMat.disableDepthWrite = true;
    const mote = keep(MeshBuilder.CreateSphere('sanct_art_motes', { diameter: 0.07, segments: 3 }, scene), false);
    mote.material = moteMat; mote.alwaysSelectAsActiveMesh = true; mote.hasVertexAlpha = false;
    const nm = N('motes');
    const boxes = [...CRYSTALS.map((c) => ({ x: c.x, z: c.z, r: 1.4, y0: 0.2, y1: 3.2, col: Color3.FromHexString('#d8c8ff') })), { x: PLAZA.x, z: PLAZA.z, r: 9, y0: 0.6, y1: 4.5, col: Color3.FromHexString('#fff1c4') }, { x: POND.x, z: POND.z, r: 6, y0: 0.3, y1: 2.2, col: Color3.FromHexString('#e6ffd8') }];
    const mbuf = new Float32Array(nm * 16), mcol = new Float32Array(nm * 4);
    mote.thinInstanceSetBuffer('matrix', mbuf, 16, false);
    mote.thinInstanceSetBuffer('color', mcol, 4, false);
    instances += nm;
    tickers.push((tt) => {
      for (let i = 0; i < nm; i++) {
        const B = boxes[i % boxes.length];
        const p = moteAt(i, tt, B);
        const s = 0.6 + p.a * 0.8;
        Matrix.ScalingToRef(s, s, s, mm); mm.setTranslationFromFloats(p.x, p.y, p.z); mm.copyToArray(mbuf, i * 16);
        mcol.set([B.col.r * p.a, B.col.g * p.a, B.col.b * p.a, 1], i * 4);
      }
      mote.thinInstanceBufferUpdated('matrix'); mote.thinInstanceBufferUpdated('color');
    });

    // rings on the pond: drops and the spring's foot
    const ringMat = std('ripple', '#e9f7ff', { unlit: true });
    ringMat.alphaMode = Constants.ALPHA_ADD; ringMat.disableDepthWrite = true;
    const ring = keep(MeshBuilder.CreateTorus('sanct_art_ripples', { diameter: 1, thickness: 0.035, tessellation: 32 }, scene), false);
    ring.scaling.y = 0.1; ring.bakeCurrentTransformIntoVertices(); ring.material = ringMat; ring.alwaysSelectAsActiveMesh = true;
    const nr = 6, rbuf = new Float32Array(nr * 16), rcol = new Float32Array(nr * 4);
    ring.thinInstanceSetBuffer('matrix', rbuf, 16, false);
    ring.thinInstanceSetBuffer('color', rcol, 4, false);
    instances += nr;
    const inward = new Vector3(POND.x - SPRING.x, 0, POND.z - SPRING.z).normalize();
    tickers.push((tt) => {
      for (let i = 0; i < nr; i++) {
        const period = 3.4 + i * 0.37, k = Math.floor((tt + i * 0.9) / period), u = ((tt + i * 0.9) % period) / period;
        let x: number, z: number;
        if (i < 2) { x = SPRING.x + inward.x * (1.3 + i * 0.2); z = SPRING.z + inward.z * (1.3 + i * 0.2); }
        else { const a = hash01(k, i, 3) * Math.PI * 2, r = Math.sqrt(hash01(k, i, 4)) * (POND.r - 1.8); x = POND.x + Math.cos(a) * r; z = POND.z + Math.sin(a) * r; }
        const s = 0.25 + u * (i < 2 ? 1.4 : 2.4), a = (1 - u) * (i < 2 ? 0.35 : 0.5);
        Matrix.ScalingToRef(s, 1, s, mm); mm.setTranslationFromFloats(x, 0.055, z); mm.copyToArray(rbuf, i * 16);
        rcol.set([a, a, a, 1], i * 4);
      }
      ring.thinInstanceBufferUpdated('matrix'); ring.thinInstanceBufferUpdated('color');
    });

    // birds far off, wheeling over the hills
    const birdMat = std('bird', '#3b3f46');
    birdMat.backFaceCulling = false;
    const bird = keep(birdMesh(scene), false); bird.material = birdMat; bird.alwaysSelectAsActiveMesh = true;
    const nbird = N('birds'), bbuf = new Float32Array(nbird * 16);
    bird.thinInstanceSetBuffer('matrix', bbuf, 16, false);
    instances += nbird;
    tickers.push((tt) => {
      for (let i = 0; i < nbird; i++) {
        const r = 55 + i * 9, sp = 0.05 + i * 0.006, a = tt * sp + i * 1.7;
        const x = Math.cos(a) * r + 10, z = Math.sin(a) * r + 70, y = 34 + i * 3 + Math.sin(tt * 0.4 + i) * 2;
        const flap = 0.55 + 0.45 * Math.sin(tt * 5 + i * 2);
        Matrix.ScalingToRef(1, flap, 1, ms); Matrix.RotationYawPitchRollToRef(-a, 0, 0, mr); ms.multiplyToRef(mr, mm);
        mm.setTranslationFromFloats(x, y, z); mm.copyToArray(bbuf, i * 16);
      }
      bird.thinInstanceBufferUpdated('matrix');
    });
  }

  // on/off never recompiles a shader: the sway goes still (gain 0) and the lawn's variation lives on this pass's own material
  function runApply(): void { for (const f of apply) f(); for (const m of own) m.setEnabled(true); for (const s of sways) s.gain = 1; }
  function runRevert(): void { for (let i = revert.length - 1; i >= 0; i--) revert[i](); for (const m of own) m.setEnabled(false); for (const s of sways) s.gain = 0; }

  runApply();
  console.info(`[FEL-SANCT-ART] on (${Object.entries(P).filter(([, v]) => v).map(([k]) => k).join(', ')}): ${own.length} meshes, ${instances} instances, ${swapped} materials swapped, ${hidden} hidden (${phone ? 'phone' : 'desktop'})`);

  return {
    get on() { return on; },
    frame(dt) {
      if (!on || disposed) return;
      t += dt;
      for (const s of sways) s.t = t;
      for (const f of tickers) f(t, dt);
    },
    set(v) {
      if (v === on || disposed) return;
      on = v;
      if (v) { runApply(); for (const f of tickers) f(t, 0); } else runRevert();
    },
    stats: () => ({ on, parts: { ...P }, meshes: own.length, instances, textures: texs.length, swapped, hidden }),
    dispose() {
      disposed = true;
      void ready;
      if (on && !scene.isDisposed) runRevert();
      for (const m of own) m.dispose();
      for (const n of nodes) n.dispose();
      for (const m of mats) m.dispose();
      for (const x of texs) x.dispose();
    },
  };
}

// ── geometry (all built once, at load) ──────────────────────────────────────────────────────────────────────────────────────────────

/** A sky dome: rings from 14° under the horizon (held at the horizon's colour) to the zenith; u turns with the azimuth from +z. */
function skyDome(scene: Scene, uOff: number): Mesh {
  const R = 240, rings = 18, segs = 48, under = (14 * Math.PI) / 180;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let r = 0; r <= rings; r++) {
    const el = -under + (r / rings) * (Math.PI / 2 + under);
    for (let s = 0; s <= segs; s++) {
      const az = (s / segs) * Math.PI * 2;
      pos.push(Math.sin(az) * Math.cos(el) * R, Math.sin(el) * R, Math.cos(az) * Math.cos(el) * R);
      uv.push(s / segs + uOff, 1 - Math.max(0.004, Math.min(0.996, el / (Math.PI / 2))));   // the KTX2's first row is the zenith
    }
  }
  for (let r = 0; r < rings; r++) for (let s = 0; s < segs; s++) {
    const a = r * (segs + 1) + s, b = a + segs + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const m = new Mesh('sky_sanct_dome', scene);
  const vd = new VertexData(); vd.positions = pos; vd.uvs = uv; vd.indices = idx; vd.applyToMesh(m);
  return m;
}

/** The land: a grid `half` m each way, flat at y 0 inside FLAT_HALF, hills beyond; UVs in world metres / `tileM`. */
function terrain(scene: Scene, half: number, cells: number, tileM: number): Mesh {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], nor: number[] = [];
  // a grid whose lines fall on ±FLAT_HALF, finer inside the garden (where the camera is) than out on the hills
  const lines: number[] = [];
  const inner = Math.ceil(cells * 0.28), outer = Math.ceil((cells - inner) / 2);
  for (let i = 0; i <= outer; i++) { const k = i / outer; lines.push(-half + (half - FLAT_HALF) * (1 - Math.pow(1 - k, 1.6))); }
  for (let i = 1; i < inner; i++) lines.push(-FLAT_HALF + (2 * FLAT_HALF * i) / inner);
  for (let i = 0; i <= outer; i++) { const k = i / outer; lines.push(FLAT_HALF + (half - FLAT_HALF) * Math.pow(k, 1.6)); }
  const n = lines.length;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = lines[i], z = lines[j];
    pos.push(x, hillY(x, z), z); uv.push(x / tileM, z / tileM);
  }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i, b = a + n;
    idx.push(a, a + 1, b, a + 1, b + 1, b);   // front faces up (Babylon's winding)
  }
  VertexData.ComputeNormals(pos, idx, nor);
  const m = new Mesh('sanct_art_land', scene);
  const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = nor; vd.uvs = uv; vd.applyToMesh(m);
  return m;
}

/** Every path as one strip: four columns across (the outer two at alpha 0, so the edges fade into the grass). */
function ribbons(scene: Scene, y: number, tileM: number): Mesh {
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], nor: number[] = [];
  PATHS.forEach((def, k) => {
    const r = pathRibbon(def, y, tileM, 40 + k);
    const base = pos.length / 3;
    const rows = r.positions.length / 6;
    for (let i = 0; i < rows; i++) {
      const lx = r.positions[i * 6], lz = r.positions[i * 6 + 2], rx = r.positions[i * 6 + 3], rz = r.positions[i * 6 + 5];
      for (const [f, a] of [[0, 0], [0.2, 1], [0.8, 1], [1, 0]] as const) {
        const x = lx + (rx - lx) * f, z = lz + (rz - lz) * f;
        pos.push(x, y, z); uv.push(x / tileM, z / tileM); col.push(1, 1, 1, a * (0.92 + hash01(i, k, 3) * 0.08)); nor.push(0, 1, 0);
      }
      if (i > 0) for (let c = 0; c < 3; c++) { const a0 = base + (i - 1) * 4 + c, b0 = base + i * 4 + c; idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); }
    }
  });
  const m = new Mesh('sanct_art_paths', scene);
  const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = nor; vd.uvs = uv; vd.colors = col; vd.applyToMesh(m);
  return m;
}

/** `n` vertical quads crossed round the Y axis (base at y 0, or centred when `centre` is 0.5), each `w` wide and `h` tall. */
function crossedQuads(scene: Scene, name: string, w: number, h: number, centre = 0, n = 2): Mesh {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], nor: number[] = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI, cx = Math.cos(a) * w / 2, cz = Math.sin(a) * w / 2, y0 = -centre * h, y1 = y0 + h;
    const b = pos.length / 3;
    pos.push(-cx, y0, -cz, cx, y0, cz, cx, y1, cz, -cx, y1, -cz);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    const nx = -Math.sin(a), nz = Math.cos(a);
    for (let i = 0; i < 4; i++) nor.push(nx * 0.3, 0.95, nz * 0.3);   // normals tipped up: the blades light like the lawn under them
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const m = new Mesh(name, scene);
  const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = nor; vd.uvs = uv; vd.applyToMesh(m);
  return m;
}

function flowerStem(scene: Scene): Mesh {
  const stem = MeshBuilder.CreateCylinder('fs', { diameter: 0.02, height: 0.28, tessellation: 4 }, scene);
  stem.position.y = 0.14; stem.bakeCurrentTransformIntoVertices();
  const leaf = MeshBuilder.CreateDisc('fl', { radius: 0.07, tessellation: 6 }, scene);
  leaf.scaling.set(0.5, 1.4, 1); leaf.rotation.set(Math.PI / 2 - 0.6, 0.4, 0); leaf.position.set(0.03, 0.1, 0); leaf.bakeCurrentTransformIntoVertices();
  const m = Mesh.MergeMeshes([stem, leaf], true, true)!;
  m.name = 'sanct_art_stems';
  return m;
}

function flowerHead(scene: Scene): Mesh {
  const petals = 5, pos: number[] = [0, 0.29, 0], idx: number[] = [], nor: number[] = [0, 1, 0], uv: number[] = [0.5, 0.5];
  const seg = petals * 4;
  for (let s = 0; s <= seg; s++) {
    const a = (s / seg) * Math.PI * 2, r = 0.065 + 0.05 * Math.abs(Math.cos((a * petals) / 2));
    pos.push(Math.cos(a) * r, 0.28 + r * 0.3, Math.sin(a) * r); nor.push(0, 1, 0); uv.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5);
    if (s > 0) idx.push(0, s + 1, s);
  }
  const m = new Mesh('sanct_art_heads', scene);
  const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = nor; vd.uvs = uv; vd.applyToMesh(m);
  return m;
}

/** A stone: an icosphere pushed about by a fixed noise and squashed. */
function rockMesh(scene: Scene, name: string): Mesh {
  const m = MeshBuilder.CreateIcoSphere(name, { radius: 0.5, subdivisions: 2, flat: false }, scene);
  const p = m.getVerticesData('position')!;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2];
    const k = 1 + (hash01(Math.round(x * 40), Math.round(y * 40), Math.round(z * 40)) - 0.5) * 0.35 + Math.sin(x * 7 + z * 5) * 0.06;
    p[i] = x * k * 1.15; p[i + 1] = y * k * 0.62; p[i + 2] = z * k;
  }
  m.setVerticesData('position', p);
  const idx = m.getIndices()!, nor: number[] = [];
  VertexData.ComputeNormals(p, idx, nor);
  m.setVerticesData('normal', nor);
  return m;
}

/** The old tree: a flared, leaning trunk with four limbs, a crown of lumpy masses, glowing blossoms hung in it. */
function heartTree(scene: Scene, phone: boolean): { trunk: Mesh; crown: Mesh; blooms: Mesh; meshes: Mesh[]; bloomCount: number } {
  const T = HEART_TREE, baseY = hillY(T.x, T.z);
  /** The crown's size against the first sketch's (12 m): a broad old tree whose whole crown sits in the gate's view. */
  const K = T.crownR / 12;
  const parts: Mesh[] = [];
  const trunk = MeshBuilder.CreateCylinder('ht_trunk', { diameterTop: T.trunkR * 1.1, diameterBottom: T.trunkR * 2.6, height: T.trunkH, tessellation: 14, subdivisions: 8 }, scene);
  const p = trunk.getVerticesData('position')!;
  for (let i = 0; i < p.length; i += 3) {
    const y01 = (p[i + 1] + T.trunkH / 2) / T.trunkH;
    const a = Math.atan2(p[i + 2], p[i]);
    const flare = Math.max(0, 0.18 - y01) * 4 * (0.6 + 0.4 * Math.abs(Math.sin(a * 3)));   // roots at the foot
    const k = 1 + flare + Math.sin(a * 5 + y01 * 6) * 0.05;
    p[i] *= k; p[i + 2] *= k;
    p[i] += Math.sin(y01 * 2.2) * 0.9 * y01;   // a gentle lean
  }
  trunk.setVerticesData('position', p);
  trunk.position.set(T.x, baseY + T.trunkH / 2 - 0.3, T.z); trunk.bakeCurrentTransformIntoVertices();
  parts.push(trunk);
  for (let k = 0; k < 4; k++) {
    const a = k * 1.65 + 0.4;
    const limb = MeshBuilder.CreateCylinder(`ht_limb${k}`, { diameterTop: 0.3, diameterBottom: 0.8, height: 6 * K, tessellation: 8 }, scene);
    limb.rotation.set(0.95, a, 0);
    limb.position.set(T.x + Math.sin(a) * 2.1 * K + 0.5, baseY + T.trunkH - 1 + 1.8 * K, T.z + Math.cos(a) * 2.1 * K);
    limb.bakeCurrentTransformIntoVertices();
    parts.push(limb);
  }
  const trunkAll = Mesh.MergeMeshes(parts, true, true)!; trunkAll.name = 'sanct_art_tree_trunk';
  const blobs: Mesh[] = [];
  const cy = baseY + T.trunkH + 5 * K;
  const blobAt: Array<[number, number, number, number]> = ([[0, 0, 0, 7.5], [5.5, -1.5, 1.5, 5.6], [-5.2, -1, 1, 5.8], [1.5, -1.8, 5.5, 5.4], [-1.2, -1.2, -5.4, 5.6], [3.6, 3, -2.4, 5], [-3.2, 3.2, 2.6, 5], [0.6, 5.2, 0.4, 4.4]] as const)
    .map(([x, y, z, r]) => [x * K * 1.15, y * K, z * K, r * K] as [number, number, number, number]);
  blobAt.forEach(([dx, dy, dz, r], k) => {
    const b = MeshBuilder.CreateIcoSphere(`ht_blob${k}`, { radius: r, subdivisions: phone ? 2 : 3 }, scene);
    const q = b.getVerticesData('position')!;
    for (let i = 0; i < q.length; i += 3) {
      const x = q[i], y = q[i + 1], z = q[i + 2];
      const n = 1 + (Math.sin(x * 1.3 + k) * Math.cos(z * 1.1 - k) * 0.12) + (hash01(Math.round(x * 8), Math.round(y * 8), Math.round(z * 8) + k) - 0.5) * 0.16;
      q[i] = x * n; q[i + 1] = y * n * 0.78; q[i + 2] = z * n;
    }
    b.setVerticesData('position', q);
    const nn: number[] = []; VertexData.ComputeNormals(q, b.getIndices()!, nn); b.setVerticesData('normal', nn);
    b.position.set(T.x + 1.2 + dx, cy + dy, T.z + dz); b.bakeCurrentTransformIntoVertices();
    blobs.push(b);
  });
  const crown = Mesh.MergeMeshes(blobs, true, true)!; crown.name = 'sanct_art_tree_crown';
  // the crown's mesh positions are world: the sway's local height reads them, so its y0 (10) and h (14) are in metres above the land
  const blooms = MeshBuilder.CreateIcoSphere('sanct_art_tree_blooms', { radius: 0.28, subdivisions: 1 }, scene);
  const nBloom = phone ? 40 : 90, bbuf = new Float32Array(nBloom * 16);
  for (let i = 0; i < nBloom; i++) {
    const [dx, dy, dz, r] = blobAt[i % blobAt.length];
    const a = hash01(i, 1, 77) * Math.PI * 2, e = (hash01(i, 2, 77) - 0.35) * 1.6;
    const x = T.x + 1.2 + dx + Math.cos(a) * Math.cos(e) * r * 0.98, y = cy + dy + Math.sin(e) * r * 0.78, z = T.z + dz + Math.sin(a) * Math.cos(e) * r * 0.98;
    Matrix.Translation(x, y, z).copyToArray(bbuf, i * 16);
  }
  blooms.thinInstanceSetBuffer('matrix', bbuf, 16, true);
  blooms.thinInstanceRefreshBoundingInfo(false);
  return { trunk: trunkAll, crown, blooms, meshes: [trunkAll, crown, blooms], bloomCount: nBloom };
}

/** One wing: a quad hinged on its inner edge (x 0), 0.12 × 0.1 m. */
function wingQuad(scene: Scene): Mesh {
  const m = new Mesh('sanct_art_wings', scene);
  const vd = new VertexData();
  vd.positions = [0, 0, -0.05, 0.12, 0, -0.05, 0.12, 0, 0.05, 0, 0, 0.05];
  vd.uvs = [0, 0, 1, 0, 1, 1, 0, 1]; vd.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]; vd.indices = [0, 1, 2, 0, 2, 3];
  vd.applyToMesh(m);
  return m;
}

/** A far bird: a shallow V, 0.9 m across. */
function birdMesh(scene: Scene): Mesh {
  const m = new Mesh('sanct_art_birds', scene);
  const vd = new VertexData();
  vd.positions = [0, 0, 0.12, -0.45, 0.12, -0.05, 0, 0, -0.08, 0.45, 0.12, -0.05];
  vd.indices = [0, 1, 2, 0, 2, 3]; vd.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
  vd.applyToMesh(m);
  return m;
}

/** A rotation taking +Y to `up`. */
function quatFromUp(up: Vector3): Quaternion {
  const y = Vector3.Up(), axis = Vector3.Cross(y, up), s = axis.length();
  if (s < 1e-6) return Quaternion.Identity();
  return Quaternion.RotationAxis(axis.scale(1 / s), Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(y, up)))));
}

/** The water's moving surface: a tiling normal map drawn from a fixed noise (no file). */
function rippleNormal(scene: Scene, name: string): DynamicTexture {
  const S = 128;
  const d = new DynamicTexture(name, { width: S, height: S }, scene, true);
  const g = d.getContext() as unknown as CanvasRenderingContext2D;
  const img = g.createImageData(S, S);
  const h = (x: number, y: number) => {
    const u = (x / S) * Math.PI * 2, v = (y / S) * Math.PI * 2;
    return Math.sin(u * 3 + Math.sin(v * 2) * 1.5) * 0.5 + Math.sin(v * 4 + u * 1) * 0.3 + Math.sin((u + v) * 7) * 0.12 + Math.sin((u * 2 - v * 5)) * 0.15;
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = h(x + 1, y) - h(x - 1, y), dy = h(x, y + 1) - h(x, y - 1);
    const nx = -dx * 2.2, ny = -dy * 2.2, nz = 1, l = Math.hypot(nx, ny, nz);
    const o = (y * S + x) * 4;
    img.data[o] = Math.round((nx / l * 0.5 + 0.5) * 255); img.data[o + 1] = Math.round((ny / l * 0.5 + 0.5) * 255); img.data[o + 2] = Math.round((nz / l * 0.5 + 0.5) * 255); img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0); d.update(false);
  d.wrapU = Texture.WRAP_ADDRESSMODE; d.wrapV = Texture.WRAP_ADDRESSMODE;
  return d;
}

// ── painted cards (canvas, at load; fixed by hash01, never random) ──────────────────────────────────────────────────────────────────

function paintBlades(g: CanvasRenderingContext2D): void {
  for (let i = 0; i < 26; i++) {
    const x = 10 + hash01(i, 1, 1) * 108, lean = (hash01(i, 2, 1) - 0.5) * 34, top = 6 + hash01(i, 3, 1) * 50, w = 3 + hash01(i, 4, 1) * 3;
    const gr = g.createLinearGradient(0, 128, 0, top);
    gr.addColorStop(0, '#3f6b2a'); gr.addColorStop(0.6, '#79a94a'); gr.addColorStop(1, '#c8df8a');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(x - w, 128); g.quadraticCurveTo(x + lean * 0.3, (128 + top) / 2, x + lean, top); g.quadraticCurveTo(x + lean * 0.3 + w * 0.4, (128 + top) / 2, x + w, 128); g.closePath(); g.fill();
  }
}

function paintReeds(g: CanvasRenderingContext2D): void {
  for (let i = 0; i < 18; i++) {
    const x = 12 + hash01(i, 1, 2) * 104, lean = (hash01(i, 2, 2) - 0.5) * 26, top = 10 + hash01(i, 3, 2) * 70;
    const gr = g.createLinearGradient(0, 256, 0, top);
    gr.addColorStop(0, '#4b6b2e'); gr.addColorStop(1, '#a9c97a');
    g.strokeStyle = gr; g.lineWidth = 3 + hash01(i, 4, 2) * 2;
    g.beginPath(); g.moveTo(x, 256); g.quadraticCurveTo(x + lean * 0.4, (256 + top) / 2, x + lean, top); g.stroke();
    if (i % 3 === 0) { g.fillStyle = '#6b4a2b'; g.beginPath(); g.ellipse(x + lean * 0.92, top + 20, 4, 14, 0, 0, Math.PI * 2); g.fill(); }
  }
}

function paintFall(g: CanvasRenderingContext2D): void {
  for (let i = 0; i < 22; i++) {
    const x = 6 + hash01(i, 1, 3) * 52, y = hash01(i, 2, 3) * 256, l = 40 + hash01(i, 3, 3) * 90, w = 2 + hash01(i, 4, 3) * 4;
    const gr = g.createLinearGradient(0, y, 0, y + l);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(x, y, w, l); g.fillRect(x, y - 256, w, l);
  }
  g.globalCompositeOperation = 'destination-in';
  const gh = g.createLinearGradient(0, 0, 64, 0);
  gh.addColorStop(0, 'rgba(0,0,0,0)'); gh.addColorStop(0.2, 'rgba(0,0,0,1)'); gh.addColorStop(0.8, 'rgba(0,0,0,1)'); gh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gh; g.fillRect(0, 0, 64, 256);
}

function paintWing(g: CanvasRenderingContext2D): void {
  g.fillStyle = '#ffffff';
  g.beginPath(); g.ellipse(30, 22, 28, 18, -0.3, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(24, 46, 18, 14, 0.4, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(40,30,30,0.85)';
  g.beginPath(); g.ellipse(46, 16, 7, 5, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(40,30,30,0.6)'; g.fillRect(0, 0, 4, 64);
}
