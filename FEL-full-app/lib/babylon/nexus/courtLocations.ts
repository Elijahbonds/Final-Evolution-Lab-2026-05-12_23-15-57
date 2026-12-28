// Court locations (owner ask 2026-09-05, docs/SPEC-COURT-LOCATIONS.md). A location is the ENVIRONMENT half of a
// basketball venue spec — sky, backdrop, mood, surround dressing, ambient particles — swapped under the COURT half:
// court, hoop, banner, crowd, actors and camera never change, so play, rim and camera are untouched and Venice with no
// pick is byte-identical to the spec as authored. Decoration that needs meshes (blossom trees, a starfield) is added
// AFTER the scene builds through the venue mount hook — NexusWebScene.ts stays fenced.

import { Color3, Color4, DynamicTexture, Mesh, MeshBuilder, ParticleSystem, PBRMaterial, SpotLight, StandardMaterial, Texture, TransformNode, Vector3, VertexData } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import type { Environment, NexusWebSpec, PropKind } from './NexusWebScene';
import { feel } from '@/lib/feel-panel/feel';   // depth pass phase 6: venue.locationGroundV1
import { lookFeatureOff, lookFeatureOn } from '../scene/graphicsSetting';
import { applyFloorDetailToMesh } from '../visual/groundTextures';
import { mountFootprints, type Footprint } from '../visual/GroundDecals';
import { boxUv2, dressMaterial, kitSurfaceOn } from '../visual/kitSurfaces';
import { dent } from '../visual/venueStructureBuild';
import { COURT_LOT, COURT_NIGHT_RUN, COURT_REC_GYM, decorateLot, decorateNightRun, decorateRecGym } from './courtSets';
import { ROOFTOP_NIGHT_SKY, rooftopNightOn } from './rooftopNight';   // owner 2026-12-26: the rooftop's real night (court.rooftopNight)
import { courtPaintFor, paintedFloorHex } from './courtPaint';   // owner 2026-12-26: each court's own floor (court.ownFloor)

export const COURT_LOCATION_IDS = ['venice', 'blossom', 'orbit', 'canopy', 'rooftop', 'recgym', 'lot', 'nightrun'] as const;
export type CourtLocationId = (typeof COURT_LOCATION_IDS)[number];

/** The three basketball specs a location may dress. */
export const BASKETBALL_SPEC_IDS = new Set(['basketball_dunk', 'basketball_h2h', 'basketball_3v3']);
/** Game-component mode ids that show the picker on the boot splash. */
export const BASKETBALL_MODE_IDS = new Set(['dunk', 'dunkduel', 'threepoint', 'onevone', 'threevthree', 'basketball', 'hoops1v1', 'hoops3v3']);

/** Court props that survive a location swap; everything else in a spec's props is dressing and is replaced. */
const COURT_PROP_KINDS = new Set<PropKind>(['hoop', 'backboardPole', 'net', 'banner']);

export interface CourtLocation {
  id: CourtLocationId;
  name: string;
  /** Splash eyebrow. */
  sub: string;
  /** Splash accent. */
  tint: string;
  /** venueThumbs palette key. */
  thumb: string;
  /** Selectable in the picker. Unready locations are authored but hidden until their pass lands. */
  ready: boolean;
  /** Full environment; omitted for Venice (identity). */
  environment?: Environment;
  /** Spec-level surround props (procedural kinds the scene builder knows). */
  surround?: NexusWebSpec['props'];
  /** Kenney prop set key (venuePropSets) — null keeps the spec's own set, '' mounts none. */
  propSet?: string | null;
  /** Meshes and particles added after the scene builds, parented under the venue root. */
  decorate?: (scene: Scene, root: TransformNode) => void;
  /**
   * DARK ON PURPOSE (owner 2026-12-26): the place's backdrop is black by design (space), so a shot that is mostly backdrop is a dark
   * FRAME and not a broken display. NexusVenue tells the black-screen watchdog (core/RenderWatchdog.ts) to judge the court's floor on
   * such a place when the whole frame reads black. Only a place whose sky is really black says this: it is not a way to quiet the check.
   */
  darkBackdrop?: true;
}

const grade = { exposure: 1.15, contrast: 1.35, vignette: 0.35 };

export const COURT_LOCATIONS: Record<CourtLocationId, CourtLocation> = {
  venice: { id: 'venice', name: 'Venice Beach Court', sub: 'VENICE BEACH COURT', tint: '#ffb36b', thumb: 'venice-court', ready: true },
  blossom: {
    id: 'blossom', name: 'Blossom Park', sub: 'BLOSSOM PARK', tint: '#ffb7d5', thumb: 'blossom-park', ready: true,
    environment: {
      // skyTop is ALSO the hemisphere fill colour: a pastel pink fill at 0.62 washed the scanned court to white. Deeper
      // dusk pink, lower ambient, thin fog — the trees stay pink and the court keeps its paint.
      skyTop: '#D98FAF', skyBottom: '#7E5C8E', fogColor: '#D9A6BC', fogDensity: 0.0015,
      ambient: 0.42, sunDirection: [-0.35, -0.8, 0.45], sunColor: '#FFE0BF', grade, backdrop: 'city',
    },
    surround: [
      { kind: 'lamp', position: [-13, 0, 2] }, { kind: 'lamp', position: [13, 0, 2] },
    ],
    propSet: '',
    decorate: decorateBlossom,
  },
  orbit: {
    id: 'orbit', name: 'Orbit', sub: 'ORBIT', tint: '#9ecbff', thumb: 'orbit', ready: true,
    // no backdrop: the sky dome stays a near-black gradient and the starfield + planet are meshes added after the build
    environment: { skyTop: '#03040c', skyBottom: '#070a1a', fogColor: '#070a1a', fogDensity: 0.0, ambient: 0.55, sunDirection: [-0.3, -0.9, 0.2], sunColor: '#E4ECFF', grade },
    surround: [], propSet: '',
    decorate: decorateOrbit,
    darkBackdrop: true,
  },
  canopy: {
    id: 'canopy', name: 'Canopy Court', sub: 'CANOPY COURT', tint: '#9be37a', thumb: 'canopy-court', ready: true,
    environment: { skyTop: '#6E8F4A', skyBottom: '#2C4426', fogColor: '#4A6438', fogDensity: 0.0035, ambient: 0.5, sunDirection: [-0.2, -0.9, 0.3], sunColor: '#FFE9B0', grade },
    surround: [], propSet: 'canopy-court',
    decorate: decorateCanopy,
  },
  rooftop: {
    id: 'rooftop', name: 'Night Rooftop', sub: 'NIGHT ROOFTOP', tint: '#ffd166', thumb: 'night-rooftop', ready: true,
    environment: { skyTop: '#0B1230', skyBottom: '#3A2A5E', fogColor: '#241A3F', fogDensity: 0.004, ambient: 0.45, sunDirection: [-0.4, -0.85, 0.35], sunColor: '#FFD9A0', grade },   // no baked backdrop: the skyline is geometry (below)
    surround: [{ kind: 'lamp', position: [-13, 0, 2] }, { kind: 'lamp', position: [13, 0, 2] }], propSet: 'night-rooftop',
    decorate: decorateRooftop,
  },
  // ── three more courts (owner decision cards 2026-12-26/27; built in ./courtSets.ts; docs/SPEC-COURT-LOCATIONS.md "Three more courts") ──
  // The names are plain descriptions standing in until the owner names them (docs/OWNER-DECISIONS.md lists them as [PLACEHOLDER]).
  // The environment's sun and fill are the venue's own pair, which the hoops modes drop for their rig: the light a player sees is
  // each court's row in scene/courtHours.ts. Indoors there is no fog and no backdrop; the sky colours are the room's fill.
  recgym: {
    id: 'recgym', name: 'Rec Gym', sub: 'REC GYM', tint: '#f2c230', thumb: 'rec-gym', ready: true,
    environment: { skyTop: '#E9E3D3', skyBottom: '#CFC8B6', fogColor: '#E9E3D3', fogDensity: 0, ambient: 0.7, sunDirection: [-0.25, -1, -0.2], sunColor: '#FFF6E6', grade },
    surround: [], propSet: '',
    decorate: (scene, root) => decorateRecGym(scene, root),
  },
  lot: {
    id: 'lot', name: 'Lot Court', sub: 'LOT COURT', tint: '#5fd0c8', thumb: 'lot-court', ready: true,
    environment: { skyTop: '#3F8FE0', skyBottom: '#BFE0F7', fogColor: '#CFE6F5', fogDensity: 0.0009, ambient: 0.62, sunDirection: [-0.55, -1, -0.35], sunColor: '#FFF3DA', grade },
    surround: [], propSet: '',
    decorate: (scene, root) => decorateLot(scene, root),
  },
  nightrun: {
    id: 'nightrun', name: 'Night Run', sub: 'NIGHT RUN', tint: '#3dff8e', thumb: 'night-run', ready: true,
    environment: { skyTop: '#23242F', skyBottom: '#101116', fogColor: '#14151C', fogDensity: 0, ambient: 0.4, sunDirection: [-0.5, -0.85, -0.35], sunColor: '#E6DCFF', grade },
    surround: [], propSet: '',
    decorate: (scene, root) => decorateNightRun(scene, root),
  },
};

/** The three courts of 2026-12-27 each have a switch (lib/feel-panel/knobs.ts): off, the court is not offered and not read as a pick. */
const COURT_SWITCH: Partial<Record<CourtLocationId, () => number>> = {
  recgym: () => feel('court.recGym', COURT_REC_GYM), lot: () => feel('court.lotCourt', COURT_LOT), nightrun: () => feel('court.nightRun', COURT_NIGHT_RUN),
};
/** Is a court offered: authored ready, and its switch (if it has one) on. */
export function courtLocationOn(id: CourtLocationId): boolean {
  const sw = COURT_SWITCH[id];
  return COURT_LOCATIONS[id].ready && (!sw || sw() >= 0.5);
}

export function isCourtLocationId(v: unknown): v is CourtLocationId {
  return typeof v === 'string' && (COURT_LOCATION_IDS as readonly string[]).includes(v);
}

/** Locations the picker offers. */
export function readyCourtLocations(): CourtLocation[] {
  return COURT_LOCATION_IDS.filter(courtLocationOn).map((id) => COURT_LOCATIONS[id]);
}

/**
 * The environment half swapped under the court half. Venice, unknown ids and non-basketball specs return the SAME
 * spec object (identity), so nothing outside basketball can change.
 */
export function applyLocation<T extends NexusWebSpec>(spec: T, id: string | undefined): T {
  if (!id || id === 'venice' || !isCourtLocationId(id) || !BASKETBALL_SPEC_IDS.has(spec.modeId)) return spec;
  const loc = COURT_LOCATIONS[id];
  if (!loc.environment) return spec;
  const court = spec.props.filter((p) => COURT_PROP_KINDS.has(p.kind));
  // The owner wants the scanned Venice court under every location. The rebuilt scan (venice-blue-court.glb, 2026-09-05)
  // renders no visible court on its own — under Venice the court seen now is the other writer's Meshy court, mounted by
  // their look pass, which forces Venice's sky and palms. Until that pass exposes a court-only mount, a location stands on
  // the spec's procedural court at the same rim (mapKey dropped), so nothing half-mounted shows.
  const environment = loc.id === 'rooftop' && rooftopNightOn() ? { ...loc.environment, ...ROOFTOP_NIGHT_SKY } : loc.environment;
  return { ...spec, environment, props: [...court, ...(loc.surround ?? [])], mapKey: undefined };
}

export const COURT_LOCATION_KEY = 'fel-court-location';

/** The player's pick: `?location=` wins, then the remembered pick, then Venice. */
export function readCourtLocation(): CourtLocationId {
  try {
    if (typeof window !== 'undefined') {
      const q = new URLSearchParams(window.location.search).get('location');
      if (isCourtLocationId(q) && courtLocationOn(q)) return q;
      const s = window.localStorage.getItem(COURT_LOCATION_KEY);
      if (isCourtLocationId(s) && courtLocationOn(s)) return s;
    }
  } catch { /* private mode: Venice */ }
  return 'venice';
}

export function writeCourtLocation(id: CourtLocationId): void {
  try { window.localStorage.setItem(COURT_LOCATION_KEY, id); } catch { /* convenience only */ }
}

// ── Blossom Park ─────────────────────────────────────────────────────────────────────────────────────────────────────
// Stylised cherry trees (a trunk and a cluster of blossom heads) ring the court outside the play area, and petals fall
// the way the dojo's do, over the whole court. Everything is procedural — no assets.

/** Stylised trees: a trunk and a cluster of canopy heads. Shared by Blossom Park (pinks) and Canopy Court (greens). */
export function plantTrees(scene: Scene, holder: TransformNode, tag: string, spots: Array<[number, number, number]>, heads: string[], trunkHex: string, seed0: number): void {
  const trunkMat = new PBRMaterial(`loc_${tag}_trunk`, scene);
  trunkMat.albedoColor = Color3.FromHexString(trunkHex); trunkMat.metallic = 0; trunkMat.roughness = 0.95;
  const headMats = heads.map((hex, i) => {
    const m = new PBRMaterial(`loc_${tag}_head_${i}`, scene);
    m.albedoColor = Color3.FromHexString(hex); m.metallic = 0; m.roughness = 0.9;
    m.emissiveColor = Color3.FromHexString(hex).scale(0.04);
    return m;
  });
  // 2026-12-17: bark and leaf on the trunk and crown, crowns that are lumps rather than balls, roots and a fork. Knob venue.kitSurfaceV1.
  const dressed = kitSurfaceOn();
  if (dressed) { dressMaterial(scene, trunkMat, 'bark'); headMats.forEach((m) => dressMaterial(scene, m, 'leaf')); }
  let seed = seed0;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  spots.forEach(([x, z, s], i) => {
    const h = 3.0 * s;
    let trunk = MeshBuilder.CreateCylinder(`loc_${tag}_trunk_${i}`, { height: h, diameterTop: 0.22 * s, diameterBottom: 0.36 * s, tessellation: dressed ? 9 : 7 }, scene);
    trunk.position.set(x, h / 2, z);
    if (dressed) {   // three roots at the foot and two limbs up into the crown, merged into the trunk: still one draw, one name to fade
      const limbs = Array.from({ length: 5 }, (_, b) => {
        const root = b < 3, a = i * 1.9 + b * (root ? 2.09 : 2.7), out = (root ? 0.3 : 0.42) * s, tilt = root ? -1.05 : 0.7;
        const limb = MeshBuilder.CreateCylinder('loc_limb', { height: (root ? 0.75 : 1.2) * s, diameterTop: (root ? 0.16 : 0.07) * s, diameterBottom: (root ? 0.05 : 0.15) * s, tessellation: 6 }, scene);
        limb.position.set(x + Math.sin(a) * out, root ? 0.16 * s : h * 0.9, z + Math.cos(a) * out); limb.rotation.set(Math.cos(a) * tilt, 0, -Math.sin(a) * tilt);
        return limb;
      });
      trunk = Mesh.MergeMeshes([trunk, ...limbs], true) ?? trunk; trunk.name = `loc_${tag}_trunk_${i}`; boxUv2(trunk, 'bark');
    }
    trunk.material = trunkMat; trunk.parent = holder; trunk.isPickable = false;
    const n = 6 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const r = (0.6 + rnd() * 0.5) * s;
      const head = MeshBuilder.CreateSphere(`loc_${tag}_head_${i}_${k}`, { diameter: r * 2, segments: 6 }, scene);
      if (dressed) { dent(head, 0.2, i * 2.3 + k * 1.7); boxUv2(head, 'leaf'); }
      head.position.set(x + (rnd() - 0.5) * 2.0 * s, h + (rnd() - 0.15) * 1.1 * s, z + (rnd() - 0.5) * 2.0 * s);
      head.scaling.y = 0.8;
      head.material = headMats[(i + k) % headMats.length]; head.parent = holder; head.isPickable = false;
    }
  });
  holder.onDisposeObservable.add(() => { trunkMat.dispose(); headMats.forEach((m) => m.dispose()); });
}

/** Ring positions for the DUNK camera (behind the player, 0.9 rad, looking down −z): both sides just outside the court
 *  (x ±11) and a taller row behind the far crowd tier (z −20…−25). */
export const COURT_TREE_SPOTS: Array<[number, number, number]> = [
  [-11, -3, 0.9], [11, -2, 1.0], [-11.5, -8, 1.0], [11.5, -7.5, 0.9], [-11, -13, 0.95], [11, -12.5, 1.05],
  [-12, -21, 1.25], [-4.5, -23, 1.15], [4, -22, 1.3], [12, -21, 1.2], [-8, -25, 1.1], [8.5, -25, 1.15],
  [-11, 4, 0.85], [11, 5, 0.9],
];

function decorateBlossom(scene: Scene, root: TransformNode): void {
  const holder = new TransformNode('loc_blossom', scene); holder.parent = root;
  // Deeper pinks than the pastel first pass: under the venue grade (exposure 1.15, contrast 1.35) pale pink read as white cloud.
  plantTrees(scene, holder, 'blossom', COURT_TREE_SPOTS, ['#E8577F', '#F06292', '#F48FB1'], '#5A3D2E', 7);
  if (locationGroundOn()) dressLocationGround(scene, root, 'blossom', COURT_TREE_SPOTS);   // depth pass phase 6
  // petals over the court
  const tex = new DynamicTexture('loc_blossom_petal', 16, scene, false);
  const g = tex.getContext() as CanvasRenderingContext2D; g.clearRect(0, 0, 16, 16);
  g.fillStyle = '#fff'; g.beginPath(); g.ellipse(8, 8, 6, 4, 0.6, 0, Math.PI * 2); g.fill(); tex.update(); tex.hasAlpha = true;
  const ps = new ParticleSystem('loc_blossom_petals', 220, scene);
  ps.particleTexture = tex as unknown as Texture; ps.blendMode = ParticleSystem.BLENDMODE_STANDARD;
  ps.emitter = new Vector3(0, 7, 3);
  ps.minEmitBox = new Vector3(-16, 0, -16); ps.maxEmitBox = new Vector3(16, 1, 20);
  ps.color1 = new Color4(1, 0.72, 0.84, 0.9); ps.color2 = new Color4(1, 0.86, 0.91, 0.7); ps.colorDead = new Color4(1, 0.8, 0.88, 0);
  ps.minSize = 0.07; ps.maxSize = 0.16; ps.minLifeTime = 7; ps.maxLifeTime = 11; ps.emitRate = 18;
  ps.gravity = new Vector3(0.25, -0.5, 0.1); ps.minAngularSpeed = -1.5; ps.maxAngularSpeed = 1.5;
  ps.start();
  holder.onDisposeObservable.add(() => { ps.dispose(); tex.dispose(); });
}

// ── Orbit ────────────────────────────────────────────────────────────────────────────────────────────────────────────
// A court floating in space: a starfield painted on the inside of a far sphere and a planet rising on the horizon behind
// the hoop, its surface a procedural blue-white marble. Both unlit (emissive) so the venue's lights do not touch them.

function decorateOrbit(scene: Scene, root: TransformNode): void {
  const holder = new TransformNode('loc_orbit', scene); holder.parent = root;
  // starfield
  const starTex = new DynamicTexture('loc_orbit_stars', 1024, scene, false);
  const g = starTex.getContext() as CanvasRenderingContext2D;
  g.fillStyle = '#03040c'; g.fillRect(0, 0, 1024, 1024);
  let seed = 11;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  for (let i = 0; i < 2600; i++) {                     // finer and denser: at 190 m the texture minifies and each dot spreads
    const r = rnd() < 0.06 ? 1.3 + rnd() * 0.8 : 0.45 + rnd() * 0.6;
    const a = 0.45 + rnd() * 0.55;
    g.fillStyle = rnd() < 0.15 ? `rgba(180,205,255,${a})` : `rgba(255,255,255,${a})`;
    g.beginPath(); g.arc(rnd() * 1024, rnd() * 1024, r, 0, Math.PI * 2); g.fill();
  }
  // a faint milky band
  const band = g.createLinearGradient(0, 380, 0, 640);
  band.addColorStop(0, 'rgba(120,140,200,0)'); band.addColorStop(0.5, 'rgba(120,140,200,0.14)'); band.addColorStop(1, 'rgba(120,140,200,0)');
  g.fillStyle = band; g.fillRect(0, 380, 1024, 260);
  starTex.update();
  const starMat = new StandardMaterial('loc_orbit_starmat', scene);
  starMat.emissiveTexture = starTex; starMat.disableLighting = true; starMat.backFaceCulling = false;
  starMat.diffuseColor = Color3.Black(); starMat.specularColor = Color3.Black();
  // INSIDE the venue's own sky (an opaque 400 m sphere) — outside it the stars were hidden.
  const dome = MeshBuilder.CreateSphere('loc_orbit_dome', { diameter: 380, segments: 24, sideOrientation: Mesh.BACKSIDE }, scene);
  dome.material = starMat; dome.parent = holder; dome.isPickable = false; dome.infiniteDistance = true; dome.applyFog = false;
  // planet
  const planetTex = new DynamicTexture('loc_orbit_planet', 512, scene, false);
  const pg = planetTex.getContext() as CanvasRenderingContext2D;
  pg.fillStyle = '#1c4f9c'; pg.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 90; i++) {                       // continents and cloud
    const land = rnd() < 0.55;
    pg.fillStyle = land ? `rgba(${60 + rnd() * 40 | 0},${110 + rnd() * 50 | 0},${70 + rnd() * 30 | 0},0.9)` : 'rgba(255,255,255,0.55)';
    pg.beginPath(); pg.ellipse(rnd() * 512, rnd() * 512, 20 + rnd() * 70, 10 + rnd() * 40, rnd() * Math.PI, 0, Math.PI * 2); pg.fill();
  }
  planetTex.update();
  const planetMat = new StandardMaterial('loc_orbit_planetmat', scene);
  planetMat.emissiveTexture = planetTex; planetMat.disableLighting = true; planetMat.specularColor = Color3.Black();
  const planet = MeshBuilder.CreateSphere('loc_orbit_planet', { diameter: 80, segments: 32 }, scene);
  planet.position.set(-42, -10, -134);                 // a world rising over the left horizon behind the hoop, inside the star dome (|p| + r < 190)
  planet.material = planetMat; planet.parent = holder; planet.isPickable = false; planet.applyFog = false;
  // terminator: a dark half so the planet reads lit from the sun side
  const shade = MeshBuilder.CreateSphere('loc_orbit_shade', { diameter: 80.6, segments: 32, slice: 0.5 }, scene);
  const shadeMat = new StandardMaterial('loc_orbit_shademat', scene);
  shadeMat.diffuseColor = Color3.Black(); shadeMat.emissiveColor = new Color3(0.01, 0.01, 0.03); shadeMat.disableLighting = true; shadeMat.alpha = 0.85;
  shade.material = shadeMat; shade.position.copyFrom(planet.position); shade.rotation.z = Math.PI / 2; shade.rotation.y = -0.6; shade.parent = holder; shade.isPickable = false; shade.applyFog = false;
  // slow drift of the stars
  const obs = scene.onBeforeRenderObservable.add(() => { dome.rotation.y += 0.00004 * scene.getEngine().getDeltaTime(); });
  holder.onDisposeObservable.add(() => { scene.onBeforeRenderObservable.remove(obs); starTex.dispose(); planetTex.dispose(); starMat.dispose(); planetMat.dispose(); shadeMat.dispose(); });
}

// ── Canopy Court ─────────────────────────────────────────────────────────────────────────────────────────────────────
// The forest is procedural (plantTrees) over Kenney undergrowth (prop set 'canopy-court'); dappled light — a leaf-pattern
// projection on a spotlight over the court — and warm motes drifting in the air.

function decorateCanopy(scene: Scene, root: TransformNode): void {
  const holder = new TransformNode('loc_canopy', scene); holder.parent = root;
  // the forest: the same stylised trees as Blossom Park in greens, one size up, plus a few giants behind the wall
  const canopyTrees: Array<[number, number, number]> = [...COURT_TREE_SPOTS.map(([x, z, s]) => [x, z, s * 1.25] as [number, number, number]), [-16, -30, 1.9], [0, -32, 2.1], [16, -30, 1.8]];
  plantTrees(scene, holder, 'canopy', canopyTrees, ['#1B5E20', '#2E7D32', '#33691E', '#245C2A'], '#4E342E', 31);   // deep greens: the grade lifts them toward lime
  if (locationGroundOn()) dressLocationGround(scene, root, 'canopy', canopyTrees);   // depth pass phase 6
  let seed = 23;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  // (the painted mural wall of the first pass is gone — owner, 2026-09-05: cluttered; the trees carry the back line)
  // dappled light: a leaf-hole pattern projected from above
  const cookie = new DynamicTexture('loc_canopy_cookie', 512, scene, false);
  const c = cookie.getContext() as CanvasRenderingContext2D;
  c.fillStyle = '#5a5a5a'; c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(255,255,255,${0.5 + rnd() * 0.5})`; c.beginPath(); c.ellipse(rnd() * 512, rnd() * 512, 6 + rnd() * 22, 4 + rnd() * 12, rnd() * Math.PI, 0, Math.PI * 2); c.fill(); }
  cookie.update();
  const dapple = new SpotLight('loc_canopy_dapple', new Vector3(0, 26, -2), new Vector3(0, -1, 0), Math.PI / 2.4, 1, scene);
  dapple.projectionTexture = cookie; dapple.intensity = 900; dapple.diffuse = Color3.FromHexString('#FFF1C2'); dapple.specular = Color3.Black(); dapple.parent = holder;
  // motes
  const dot = new DynamicTexture('loc_canopy_dot', 16, scene, false);
  const d = dot.getContext() as CanvasRenderingContext2D; d.clearRect(0, 0, 16, 16); d.fillStyle = '#fff'; d.beginPath(); d.arc(8, 8, 5, 0, Math.PI * 2); d.fill(); dot.update(); dot.hasAlpha = true;
  const motes = new ParticleSystem('loc_canopy_motes', 140, scene);
  motes.particleTexture = dot as unknown as Texture; motes.blendMode = ParticleSystem.BLENDMODE_ADD;
  motes.emitter = new Vector3(0, 3, -2); motes.minEmitBox = new Vector3(-12, -2, -14); motes.maxEmitBox = new Vector3(12, 5, 12);
  motes.color1 = new Color4(1, 0.93, 0.7, 0.35); motes.color2 = new Color4(1, 0.85, 0.55, 0.2); motes.colorDead = new Color4(1, 0.9, 0.6, 0);
  motes.minSize = 0.03; motes.maxSize = 0.08; motes.minLifeTime = 6; motes.maxLifeTime = 12; motes.emitRate = 12;
  motes.gravity = new Vector3(0.05, 0.02, 0); motes.direction1 = new Vector3(-0.2, 0.05, -0.2); motes.direction2 = new Vector3(0.2, 0.1, 0.2);
  motes.start();
  holder.onDisposeObservable.add(() => { motes.dispose(); dot.dispose(); dapple.dispose(); cookie.dispose(); });
}

// ── Night Rooftop ────────────────────────────────────────────────────────────────────────────────────────────────────
// The parapet and planters are the suburban kit (prop set 'night-rooftop'). Here: the roof slab the court sits on, so
// beyond the parapet the city drops away; string lights on posts down both sides; the 'neon' backdrop is the skyline.

function decorateRooftop(scene: Scene, root: TransformNode): void {
  const holder = new TransformNode('loc_rooftop', scene); holder.parent = root;
  if (locationGroundOn()) dressLocationGround(scene, root, 'rooftop');   // depth pass phase 6
  const slabMat = new PBRMaterial('loc_rooftop_slab', scene); slabMat.albedoColor = Color3.FromHexString('#2A2731'); slabMat.metallic = 0; slabMat.roughness = 0.9;
  const slab = MeshBuilder.CreateBox('loc_rooftop_slabmesh', { width: 26, height: 1.2, depth: 38 }, scene);
  slab.position.set(0, -0.62, 0); slab.material = slabMat; slab.parent = holder; slab.isPickable = false;
  const postMat = new PBRMaterial('loc_rooftop_post', scene); postMat.albedoColor = Color3.FromHexString('#1B1B22'); postMat.metallic = 0.2; postMat.roughness = 0.6;
  const bulbMat = new StandardMaterial('loc_rooftop_bulb', scene); bulbMat.emissiveColor = Color3.FromHexString('#FFD27A'); bulbMat.disableLighting = true;
  const wireMat = new StandardMaterial('loc_rooftop_wire', scene); wireMat.emissiveColor = Color3.FromHexString('#2A2A2A'); wireMat.disableLighting = true;
  const zs = [-15, -7.5, 0, 7.5, 15];
  for (const x of [-11.5, 11.5]) {
    for (const z of zs) {
      const post = MeshBuilder.CreateCylinder(`loc_rooftop_postmesh_${x}_${z}`, { height: 4.2, diameter: 0.12, tessellation: 6 }, scene);
      post.position.set(x, 2.1, z); post.material = postMat; post.parent = holder; post.isPickable = false;
    }
    for (let i = 0; i < zs.length - 1; i++) {          // a sagging string with bulbs between posts
      const z0 = zs[i], z1 = zs[i + 1];
      for (let k = 0; k <= 8; k++) {
        const tt = k / 8; const z = z0 + (z1 - z0) * tt; const sag = Math.sin(tt * Math.PI) * 0.45;
        const bulb = MeshBuilder.CreateSphere(`loc_rooftop_bulb_${x}_${i}_${k}`, { diameter: 0.24, segments: 4 }, scene);
        bulb.position.set(x, 4.1 - sag, z); bulb.material = bulbMat; bulb.parent = holder; bulb.isPickable = false;
      }
      const wire = MeshBuilder.CreateCylinder(`loc_rooftop_wire_${x}_${i}`, { height: z1 - z0, diameter: 0.02, tessellation: 3 }, scene);
      wire.position.set(x, 3.95, (z0 + z1) / 2); wire.rotation.x = Math.PI / 2; wire.material = wireMat; wire.parent = holder; wire.isPickable = false;
    }
  }
  // the city: dark towers with lit windows ringing the roof at 55–115 m, taller behind the hoop
  const winTex = new DynamicTexture('loc_rooftop_windows', 128, scene, false);
  const w = winTex.getContext() as CanvasRenderingContext2D; w.fillStyle = '#0B0C14'; w.fillRect(0, 0, 128, 128);
  let seed = 41; const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  for (let yy = 4; yy < 128; yy += 10) for (let xx = 4; xx < 128; xx += 8) { if (rnd() < 0.55) { w.fillStyle = rnd() < 0.3 ? '#FFE3A8' : '#B9D4FF'; w.globalAlpha = 0.6 + rnd() * 0.4; w.fillRect(xx, yy, 4, 6); } }
  winTex.update(); winTex.wrapU = Texture.WRAP_ADDRESSMODE; winTex.wrapV = Texture.WRAP_ADDRESSMODE;
  const towerMat = new StandardMaterial('loc_rooftop_tower', scene); towerMat.emissiveTexture = winTex; towerMat.diffuseColor = new Color3(0.03, 0.03, 0.05); towerMat.specularColor = Color3.Black();
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2 + rnd() * 0.1; const r = 55 + rnd() * 60;
    const behind = Math.cos(a) < -0.3;                 // the far side (−z) gets the tall ones
    const hgt = (behind ? 22 : 12) + rnd() * (behind ? 30 : 16); const wid = 6 + rnd() * 10;
    const tower = MeshBuilder.CreateBox(`loc_rooftop_tower_${i}`, { width: wid, height: hgt, depth: 6 + rnd() * 8 }, scene);
    tower.position.set(Math.sin(a) * r, hgt / 2 - 6, Math.cos(a) * r); tower.rotation.y = -a;
    tower.material = towerMat; tower.parent = holder; tower.isPickable = false;
    const scaleU = Math.max(1, Math.round(wid / 4)), scaleV = Math.max(1, Math.round(hgt / 4));
    void scaleU; void scaleV;
  }
  // warm pools under the strings so the light reads on the court
  const glowL = new SpotLight('loc_rooftop_glow_l', new Vector3(-11.5, 4.2, 0), new Vector3(0.35, -1, 0), Math.PI / 1.6, 1.2, scene);
  const glowR = new SpotLight('loc_rooftop_glow_r', new Vector3(11.5, 4.2, 0), new Vector3(-0.35, -1, 0), Math.PI / 1.6, 1.2, scene);
  for (const l of [glowL, glowR]) { l.diffuse = Color3.FromHexString('#FFC978'); l.specular = Color3.Black(); l.intensity = 260; l.parent = holder; }
  holder.onDisposeObservable.add(() => { glowL.dispose(); glowR.dispose(); slabMat.dispose(); postMat.dispose(); bulbMat.dispose(); wireMat.dispose(); towerMat.dispose(); winTex.dispose(); });
}

// ── DEPTH PASS phase 6 (lane depth-sets, 2026-11-25; docs/DEPTH-PASS-AUDIT.md finding 4): the other courts stand somewhere ─────
// Blossom's court dropped straight into the sky with its trees standing on nothing; Canopy's court was one flat blue with plain
// lines laid on bare ground, no grain, no wear, no edge; the rooftop's court sat edge-on on its slab. With venue.locationGroundV1:
//  · THE GROUND (Blossom, Canopy): an open disc to the horizon in the colour every other court's surround already takes
//    (NexusVenue's surround rule: SURROUND_KIND.court, with the shipped asphalt grain the court takes too), turning to the location's own fog
//    colour toward its rim, so the far ground reads as distance and meets the sky at a horizon. Under Canopy's existing surround.
//  · THE KERB (Blossom, Canopy, Rooftop): the court set in a concrete kerb a hand high, outside the painted court (no player
//    reaches it: every hoops mode clamps play inside the court's lines), with a soft dark band where court and ground meet it.
//  · THE SURFACE: the court's own paint, worn — the shipped asphalt grain under it (detail map), sun-faded patches, rubber scuffs
//    round the key and the paint chipped off the lines — painted into the court's markings texture in its own colours.
//  · CONTACT: the trees' trunks, the hoop's stanchion and the rooftop's light posts get GroundDecals footprints (one draw).
// Venice is untouched (its own set); Orbit keeps its floating court (it is space: art direction). Colours come from palettes the
// repo ships (no new palette): the ground is SURROUND_KIND.court (#33383f), the kerb the Venice apron's concrete (#B9AFA0).

/** venue.locationGroundV1: 1 = the ground, kerb, worn surface and contact pools above on Blossom, Canopy and the rooftop; 0 = as
 *  before. `?lookon=locground` / `?lookoff=locground` flip it for one load. */
export const LOCATION_GROUND_V1 = 1;   // owner 2026-12-01: ON (was 0; docs/OWNER-DECISIONS.md 2026-12-01)
export function locationGroundOn(): boolean {
  if (lookFeatureOff('locground')) return false;
  return feel('venue.locationGroundV1', LOCATION_GROUND_V1) >= 0.5 || lookFeatureOn('locground');
}
/** Which locations take which part. Orbit and Venice take none. */
/** `groundY`: the floor round the kerb (NexusVenue's surround, the rooftop's slab top); `discY`: where the disc lies. */
export const LOCATION_GROUND: Readonly<Partial<Record<CourtLocationId, { disc: boolean; kerb: boolean; groundY: number; discY: number }>>> = {
  blossom: { disc: true, kerb: true, groundY: -0.04, discY: -0.04 },   // nothing under it: the disc is its surround, at NexusVenue's height
  canopy: { disc: true, kerb: true, groundY: -0.04, discY: -0.07 },    // under the surround NexusVenue already lays at −0.04
  rooftop: { disc: false, kerb: true, groundY: -0.02, discY: 0 },      // on its roof slab: the city drops away past the parapet, as authored
};
/** The ground disc's radius (inside the 200 m sky sphere) and the share of it, from the rim in, that turns to the fog colour. */
export const GROUND_DISC = { radiusM: 185, fadeFrom: 0.3 } as const;
/** The kerb: across, its top over the court, how far it reaches down (under every location's ground). */
export const KERB = { widthM: 0.4, topM: 0.08, downM: 0.3 } as const;
/** The dark bands where the kerb meets the court (inside) and the ground (outside): width, metres, and core darkness. */
export const KERB_BANDS = { innerM: 0.45, innerDark: 0.3, outerM: 0.6, outerDark: 0.38 } as const;
/** The court's surround colour and the kerb's concrete (both shipped: venuePropSets SURROUND_KIND.court, the Venice apron). */
export const GROUND_HEX = '#33383f', KERB_HEX = '#B9AFA0';

/** Pure: the ground disc's colour at a share `t` (0 centre … 1 rim) of its radius — the ground until `fadeFrom` of the way to the
 *  rim, then easing into the fog colour. */
export function discTint(t: number, ground: Color3, fog: Color3, fadeFrom: number = GROUND_DISC.fadeFrom): Color3 {
  const k = Math.max(0, Math.min(1, (t - fadeFrom) / (1 - fadeFrom)));
  return Color3.Lerp(ground, fog, k * k * (3 - 2 * k));
}

/** Pure: the kerb's four bars around a court rect [x0, x1] × [z0, z1] (centre x/z, size w/d), corners filled. */
export function kerbBars(x0: number, x1: number, z0: number, z1: number, w: number = KERB.widthM): Array<{ x: number; z: number; w: number; d: number }> {
  const W = x1 - x0 + 2 * w, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  return [
    { x: cx, z: z0 - w / 2, w: W, d: w }, { x: cx, z: z1 + w / 2, w: W, d: w },
    { x: x0 - w / 2, z: cz, w, d: z1 - z0 }, { x: x1 + w / 2, z: cz, w, d: z1 - z0 },
  ];
}

/** A flat mesh of quads (positions y up, uv: u along the quad, v 0 → 1 across it), one draw. */
function quadsMesh(scene: Scene, name: string, quads: Array<[Vector3, Vector3, Vector3, Vector3]>, colors?: Color4[][]): Mesh {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], nrm: number[] = [], col: number[] = [];
  quads.forEach((q, i) => {
    for (const p of q) { pos.push(p.x, p.y, p.z); nrm.push(0, 1, 0); }
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    if (colors) for (const c of colors[i]) col.push(c.r, c.g, c.b, c.a);
    const b = i * 4; idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
  });
  const m = new Mesh(name, scene), vd = new VertexData();
  vd.positions = pos; vd.indices = idx; vd.uvs = uv; vd.normals = nrm; if (colors) vd.colors = col;
  vd.applyToMesh(m);
  return m;
}

function bandTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('loc_kerb_band_tex', { width: 4, height: 64 }, scene, true);
  const g = tex.getContext() as CanvasRenderingContext2D;
  const img = g.getImageData?.(0, 0, 4, 64);
  if (img) {
    for (let y = 0; y < 64; y++) { const k = y / 63, a = Math.round((1 - k) * (1 - k) * 255); for (let x = 0; x < 4; x++) { const o = (y * 4 + x) * 4; img.data[o] = 0; img.data[o + 1] = 0; img.data[o + 2] = 0; img.data[o + 3] = a; } }
    g.putImageData(img, 0, 0);
  }
  tex.update(false); tex.hasAlpha = true; tex.wrapU = Texture.CLAMP_ADDRESSMODE; tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  return tex;
}

/** The court's paint, worn, in its own colours: sun-faded patches, rubber scuffs round the key, chips off the lines, a few hairline
 *  cracks. Painted once into the markings texture the court already has (no new texture). Seeded: the same court every load. */
export function wearCourtPaint(tex: DynamicTexture, seed = 97): boolean {
  const g = tex.getContext() as CanvasRenderingContext2D;
  const S = tex.getSize().width;
  const px = g.getImageData?.(4, 4, 1, 1)?.data;
  if (!px) return false;
  const base = paintedFloorHex(tex) ?? `rgb(${px[0]},${px[1]},${px[2]})`;   // with its own floor the corner pixel is the apron, not the floor
  let s = seed >>> 0; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const gauss = () => (r() + r() + r() - 1.5) / 1.5;
  for (let i = 0; i < 36; i++) {   // sun-faded and damp-darkened patches, broad and faint
    const x = r() * S, y = r() * S, rad = S * (0.04 + r() * 0.12), light = r() < 0.6;
    const gr = g.createRadialGradient(x, y, 1, x, y, rad);
    gr.addColorStop(0, light ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 260; i++) {   // rubber: small dark scuffs, thickest round the key and the elbows (the top of the half court)
    const x = S / 2 + gauss() * S * 0.32, y = S * 0.22 + Math.abs(gauss()) * S * 0.45, w = 3 + r() * 14, h = 1 + r() * 4;
    g.save(); g.translate(x, y); g.rotate(r() * Math.PI); g.fillStyle = `rgba(0,0,0,${0.04 + r() * 0.06})`; g.fillRect(-w / 2, -h / 2, w, h); g.restore();
  }
  // the paint chipped off the lines: flecks of the court's own colour everywhere (only a line shows them), in four strengths so the
  // canvas changes state four times, not once a fleck (a phone pays this at load)
  for (const a of [0.5, 0.65, 0.8, 0.95]) { g.globalAlpha = a; g.fillStyle = base; for (let i = 0; i < 800; i++) g.fillRect(r() * S, r() * S, 1 + r() * 3, 1 + r() * 2); }
  g.globalAlpha = 1;
  g.strokeStyle = 'rgba(0,0,0,0.16)'; g.lineWidth = 1.2;   // a few hairline cracks
  for (let i = 0; i < 7; i++) {
    let x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 9; k++) { x += (r() - 0.5) * 60; y += (r() - 0.3) * 50; g.lineTo(x, y); }
    g.stroke();
  }
  tex.update(false);
  return true;
}

/** Mount the ground, kerb, worn surface and contact pools for location `id` under the venue root (the location's `decorate`). */
export function dressLocationGround(scene: Scene, root: TransformNode, id: CourtLocationId, trees: Array<[number, number, number]> = []): TransformNode | null {
  const want = LOCATION_GROUND[id];
  const ground = root.getChildMeshes(false).find((m) => m.name === 'venue_ground');
  if (!want || !ground) return null;
  const holder = new TransformNode(`loc_${id}_ground`, scene); holder.parent = root;
  ground.computeWorldMatrix(true);
  const bb = ground.getBoundingInfo().boundingBox, inv = root.computeWorldMatrix(true).clone().invert();
  const lo = Vector3.TransformCoordinates(bb.minimumWorld, inv), hi = Vector3.TransformCoordinates(bb.maximumWorld, inv);
  const [x0, x1, z0, z1] = [lo.x, hi.x, lo.z, hi.z];
  const env = COURT_LOCATIONS[id].environment;
  // the surface: the shipped concrete grain over the paint, and the paint worn
  const gm = ground.material as PBRMaterial | null;
  if (gm instanceof PBRMaterial) {
    applyFloorDetailToMesh(scene, ground, { kind: 'asphalt', blend: 0.3 }, [x1 - x0, z1 - z0]);   // the blacktop's grain (the concrete tile's slab seams read as a grid of tiles under the paint)
    if (gm.albedoTexture instanceof DynamicTexture) wearCourtPaint(gm.albedoTexture);
  }
  // the kerb: four bars, one mesh, one draw
  if (want.kerb) {
    const bars = kerbBars(x0, x1, z0, z1).map((b, i) => {
      const box = MeshBuilder.CreateBox(`loc_${id}_kerb_${i}`, { width: b.w, depth: b.d, height: KERB.topM + KERB.downM }, scene);
      box.position.set(b.x, (KERB.topM - KERB.downM) / 2, b.z); return box;
    });
    const kerb = Mesh.MergeMeshes(bars, true, true);
    if (kerb) {
      const km = new PBRMaterial(`loc_${id}_kerb_m`, scene); km.albedoColor = Color3.FromHexString(courtPaintFor(id)?.kerb ?? KERB_HEX); km.roughness = 0.92; km.metallic = 0; km.environmentIntensity = 0.35;
      kerb.name = `loc_${id}_kerb`; kerb.material = km; kerb.parent = holder; kerb.isPickable = false; kerb.receiveShadows = true;
      holder.onDisposeObservable.add(() => km.dispose());
    }
    // the dark bands where the court and the ground meet the kerb (v 0 at the kerb, fading away from it), one mesh
    const yIn = 0.006, yOut = want.groundY + 0.012, w = KERB.widthM, iw = KERB_BANDS.innerM, ow = KERB_BANDS.outerM;
    const q: Array<[Vector3, Vector3, Vector3, Vector3]> = [], cols: Color4[][] = [];
    const band = (a: Vector3, b: Vector3, inward: Vector3, width: number, dark: number) => {
      q.push([a, b, b.add(inward.scale(width)), a.add(inward.scale(width))]);
      const c = new Color4(1, 1, 1, dark); cols.push([c, c, c, c]);
    };
    const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
    band(V(x0, yIn, z0), V(x1, yIn, z0), V(0, 0, 1), iw, KERB_BANDS.innerDark); band(V(x1, yIn, z1), V(x0, yIn, z1), V(0, 0, -1), iw, KERB_BANDS.innerDark);
    band(V(x0, yIn, z1), V(x0, yIn, z0), V(1, 0, 0), iw, KERB_BANDS.innerDark); band(V(x1, yIn, z0), V(x1, yIn, z1), V(-1, 0, 0), iw, KERB_BANDS.innerDark);
    {
      const X0 = x0 - w, X1 = x1 + w, Z0 = z0 - w, Z1 = z1 + w;
      band(V(X1, yOut, Z0), V(X0, yOut, Z0), V(0, 0, -1), ow, KERB_BANDS.outerDark); band(V(X0, yOut, Z1), V(X1, yOut, Z1), V(0, 0, 1), ow, KERB_BANDS.outerDark);
      band(V(X0, yOut, Z0), V(X0, yOut, Z1), V(-1, 0, 0), ow, KERB_BANDS.outerDark); band(V(X1, yOut, Z1), V(X1, yOut, Z0), V(1, 0, 0), ow, KERB_BANDS.outerDark);
    }
    const bands = quadsMesh(scene, `fel_decal_loc_${id}_kerb_band`, q, cols);
    const bm = new StandardMaterial(`loc_${id}_band_m`, scene);
    try { bm.diffuseTexture = bandTexture(scene); bm.useAlphaFromDiffuseTexture = true; } catch { bm.alpha = 0.2; }   // a canvas-less runtime (headless)
    bm.diffuseColor = Color3.Black(); bm.specularColor = Color3.Black(); bm.disableLighting = true; bm.zOffset = -2; bm.backFaceCulling = false;
    bands.material = bm; bands.hasVertexAlpha = true; bands.parent = holder; bands.isPickable = false;
    holder.onDisposeObservable.add(() => bm.dispose(true, true));
  }
  // the ground: a disc to the horizon, its rim easing into the location's fog colour (vertex colours), the shipped concrete grain
  if (want.disc) {
    const R = GROUND_DISC.radiusM, rings = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1], seg = 72;
    const gc = Color3.FromHexString(GROUND_HEX), fc = Color3.FromHexString(env?.fogColor ?? GROUND_HEX);
    const pos: number[] = [], uv: number[] = [], col: number[] = [], nrm: number[] = [], idx: number[] = [];
    rings.forEach((t, ri) => {
      const n = ri === 0 ? 1 : seg, c = discTint(t, gc, fc);
      for (let k = 0; k < n; k++) {
        const a = (k / seg) * Math.PI * 2, x = Math.cos(a) * R * t, z = Math.sin(a) * R * t;
        pos.push(x, want.discY, z); nrm.push(0, 1, 0); uv.push(x / (2 * R) + 0.5, z / (2 * R) + 0.5); col.push(c.r, c.g, c.b, 1);
      }
    });
    const at = (ri: number, k: number) => (ri === 0 ? 0 : 1 + (ri - 1) * seg + (k % seg));
    for (let ri = 1; ri < rings.length; ri++) for (let k = 0; k < seg; k++) {
      if (ri === 1) idx.push(0, at(1, k + 1), at(1, k));
      else idx.push(at(ri - 1, k), at(ri - 1, k + 1), at(ri, k + 1), at(ri - 1, k), at(ri, k + 1), at(ri, k));
    }
    const disc = new Mesh(`loc_${id}_ground_disc`, scene), vd = new VertexData();
    vd.positions = pos; vd.indices = idx; vd.uvs = uv; vd.colors = col; vd.normals = nrm; vd.applyToMesh(disc);
    const dm = new PBRMaterial(`loc_${id}_ground_m`, scene); dm.albedoColor = Color3.White(); dm.roughness = 1; dm.metallic = 0; dm.environmentIntensity = 0.35;
    dm.backFaceCulling = false;   // a floor seen from above only; the ring's winding is not worth a sign error
    disc.material = dm; disc.parent = holder; disc.isPickable = false; disc.receiveShadows = true;
    applyFloorDetailToMesh(scene, disc, { kind: 'asphalt', blend: 0.5 }, [2 * R, 2 * R]);   // the court's grain too: one painted detail map per scene, not two
    holder.onDisposeObservable.add(() => dm.dispose());
  }
  // contact: the trees' trunks, the hoops' stanchions, the rooftop's light posts — one draw
  const feet: Footprint[] = trees.map(([x, z, s]) => ({ x, z, w: 0.36 * s, d: 0.36 * s, dark: 0.45, y: want.groundY }));
  for (const n of root.getChildTransformNodes(false)) {
    if (!n.name.startsWith('prop_hoop_')) continue;
    const p = Vector3.TransformCoordinates(new Vector3(0, 0, -0.5), n.computeWorldMatrix(true).multiply(inv));   // the scanned stanchion ~0.5 m behind the procedural pole's spot
    feet.push({ x: p.x, z: p.z, w: 0.35, d: 0.35, dark: 0.5 });
  }
  // the spec's lamps, where no kit replaces them (a location with a kit hides its plain lamps as stubs once the kit lands)
  if (!COURT_LOCATIONS[id].propSet) for (const n of root.getChildTransformNodes(false)) {
    if (!n.name.startsWith('prop_lamp_')) continue;
    const p = Vector3.TransformCoordinates(Vector3.Zero(), n.computeWorldMatrix(true).multiply(inv));
    feet.push({ x: p.x, z: p.z, w: 0.12, d: 0.12, dark: 0.5, y: want.groundY });
  }
  if (id === 'rooftop') for (const x of [-11.5, 11.5]) for (const z of [-15, -7.5, 0, 7.5, 15]) feet.push({ x, z, w: 0.12, d: 0.12, dark: 0.45 });
  mountFootprints(scene, feet, holder);
  console.info(`[FEL-DEPTH] ${id}: ground ${want.disc ? 'disc' : 'none'}, kerb ${want.kerb ? 'on' : 'off'}, court worn, ${feet.length} contact pools`);
  return holder;
}
