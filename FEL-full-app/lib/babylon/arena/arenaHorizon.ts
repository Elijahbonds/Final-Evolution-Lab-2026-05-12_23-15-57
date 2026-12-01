// PHYSICS ARENA — the horizon past the walls (the depth pass, phase 7: docs/DEPTH-PASS-AUDIT.md finding 5, "the Physics Arena has
// nothing past its wall"; knob arena.horizonV1, 0 = today).
//
// Shipped pictures only, no new art: the horizon band of one of the baked backdrop photographs (public/backdrops/baked/*.jpg, the
// 1024 × 512 domes the venues already ship) cut out and stood on a ring 120 m out, its top faded into the sky the harness's dome
// already draws, and a floor running from the court to the ring's foot in the band's own ground colour. Both take the mood's aerial
// haze (scene/Atmosphere.ts mounts it for the arena: EXP2, ~15 % at the ring), so the far place sits in air instead of on a
// stage flat. Which picture is the owner's call (arena.horizonV1: 1 the stadium, 2 the coast and its far city, 3 the clifftop links).
//
// Visual only: no collider, nothing pickable, never a shadow caster (the names carry LightRig's receiver hint "horizon"; both meshes
// are far past its 25 m caster radius anyway). Cost: 2 draws, one 1024 × 256 texture (~1.3 MB with mips), one jpg (104–140 kB), and the
// floor's copy of a shipped 512² ground grain (~1.4 MB with mips).

import { Color3, Mesh, MeshBuilder, StandardMaterial, Texture } from '@babylonjs/core';
import type { DynamicTexture, Scene } from '@babylonjs/core';
import { makeTexture } from '../court/texture';
import { TILE_M, groundTextureFor, type GroundKind } from '../visual/groundTextures';

/** One horizon: which photograph, which rows of it (0 top .. 1 bottom), how many times round, how tall it stands. */
export interface HorizonPick {
  id: string;
  file: string;
  /** the band of the photograph stood on the ring: rows v0..v1 of the 512-row dome (the bakes put the horizon at v ≈ 0.6) */
  v0: number; v1: number;
  /** the picture repeats this many times round the ring (the bakes are already mirrored once across their width) */
  repeat: number;
  /** the ring's height (m): the band's own aspect at `repeat`, flattened a little so the far place never looms over the court */
  heightM: number;
  /** the share of the band, from its top, faded into the sky */
  fade: number;
  /** the floor from the court to the ring's foot, unlit like the ring: the band's bottom rows' mean colour (ImageMagick on the jpg), so
   *  the foot meets the floor in one colour and the haze takes both alike */
  ground: string;
  /** the shipped ground grain the floor wears (groundTextures), scaled so its mean is the foot colour: a flat field read as a painted
   *  band from soccer's high camera */
  grain: GroundKind;
  /** the ring turned by this share of one repeat, so a part of the picture (not its mirror seam) stands behind the hoop */
  turnU: number;
}

export const HORIZON_RADIUS_M = 120;
/** How far the ring's foot sinks under the floor (m): its bottom rows are ground, so the seam is hidden below y 0. */
const FOOT_SINK_M = 1.5;

export const HORIZONS: Readonly<Record<number, HorizonPick>> = Object.freeze({
  1: { id: 'stadium', file: 'stadium', v0: 0.3, v1: 0.66, repeat: 4, heightM: 30, fade: 0.18, ground: '#354a08', grain: 'grass', turnU: 0.25 },
  2: { id: 'coast', file: 'ocean', v0: 0.5, v1: 0.69, repeat: 4, heightM: 16, fade: 0.45, ground: '#7d7e75', grain: 'sand', turnU: 0 },
  3: { id: 'links', file: 'links', v0: 0.18, v1: 0.7, repeat: 4, heightM: 30, fade: 0.5, ground: '#2c3a0b', grain: 'grass', turnU: 0 },
});

/** The shipped grains' mean colours (groundTextures: the base fill and its strokes, 0..1), for the tint that brings them to a foot colour. */
export const GRAIN_MEAN: Readonly<Record<GroundKind, Color3>> = Object.freeze({
  grass: new Color3(66 / 255, 95 / 255, 48 / 255), sand: new Color3(205 / 255, 182 / 255, 142 / 255),
  concrete: new Color3(185 / 255, 176 / 255, 162 / 255), asphalt: new Color3(74 / 255, 71 / 255, 68 / 255),
});

/** Pure: the multiply that takes a grain's mean to `foot` (each channel, at most 1: a canvas multiply fill cannot brighten). */
export function grainTint(foot: Color3, mean: Color3): Color3 {
  const k = (f: number, m: number): number => Math.min(1, m > 0 ? f / m : 0);
  return new Color3(k(foot.r, mean.r), k(foot.g, mean.g), k(foot.b, mean.b));
}

/** Pure: the horizon a knob value picks (0, or anything not in the table: none — today). */
export function horizonFor(pick: number): HorizonPick | null {
  return HORIZONS[pick] ?? null;
}

/** Pure: the ring's place — centred on the play area, its foot sunk under the floor. */
export function ringPlacement(p: HorizonPick, centre: { x: number; z: number }): { x: number; y: number; z: number; diameter: number; height: number } {
  return { x: centre.x, y: p.heightM / 2 - FOOT_SINK_M, z: centre.z, diameter: HORIZON_RADIUS_M * 2, height: p.heightM };
}

export interface ArenaHorizon { pick: HorizonPick; dispose(): void }

/** Mount the horizon `pick` round `centre`. `floor: false` when the arena's own apron (arena.setV1 / arena.soccerApron) already
 *  runs to the horizon (two floors a hair apart would fight in the depth buffer at 100 m). Null for pick 0 (today). */
export function mountArenaHorizon(scene: Scene, centre: { x: number; z: number }, pick: number, o: { floor?: boolean } = {}): ArenaHorizon | null {
  const p = horizonFor(pick);
  if (!p) return null;
  const at = ringPlacement(p, centre);
  const ring = MeshBuilder.CreateCylinder('arena_horizon_ring', {
    diameter: at.diameter, height: at.height, tessellation: 64, sideOrientation: Mesh.BACKSIDE, cap: Mesh.NO_CAP,
  }, scene);
  ring.position.set(at.x, at.y, at.z);
  ring.rotation.y = (p.turnU * 2 * Math.PI) / p.repeat;
  ring.isPickable = false;
  ring.isVisible = false;   // until the photograph lands (a blank ring would be a grey wall)
  const TW = 1024, TH = 256;
  const tex: DynamicTexture | null = makeTexture(scene, 'arena_horizon_tex', TW, TH);
  const m = new StandardMaterial('arena_horizon_m', scene);
  m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black(); m.emissiveColor = Color3.Black();   // the texture adds to this
  m.disableLighting = true;
  ring.material = m;
  if (tex) {
    tex.hasAlpha = true;
    tex.wrapU = Texture.WRAP_ADDRESSMODE; tex.wrapV = Texture.CLAMP_ADDRESSMODE;
    tex.uScale = p.repeat;
    m.emissiveTexture = tex; m.opacityTexture = tex;
    const img = typeof Image !== 'undefined' ? new Image() : null;
    if (img) {
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (scene.isDisposed || ring.isDisposed()) return;
        try {
          const g = tex.getContext() as unknown as CanvasRenderingContext2D;
          const sy = p.v0 * img.height, sh = (p.v1 - p.v0) * img.height;
          g.clearRect(0, 0, TW, TH);
          g.drawImage(img, 0, sy, img.width, sh, 0, 0, TW, TH);
          // the top of the band into the sky: keep the picture's alpha only under a ramp from 0 (top) to 1 (fade), 1 below it. The
          // fill covers the whole band: destination-in clears every pixel outside what is drawn (the first picture: only the fade showed)
          const ramp = g.createLinearGradient(0, 0, 0, TH * p.fade);
          ramp.addColorStop(0, 'rgba(0,0,0,0)'); ramp.addColorStop(1, 'rgba(0,0,0,1)');
          g.globalCompositeOperation = 'destination-in';
          g.fillStyle = ramp; g.fillRect(0, 0, TW, TH);
          g.globalCompositeOperation = 'source-over';
          tex.update();
          ring.isVisible = true;
        } catch { /* no picture: the ring stays hidden */ }
      };
      img.onerror = () => console.warn(`[FEL-ARENA] horizon "${p.file}" missing: no horizon`);
      img.src = `/backdrops/baked/${p.file}.jpg`;
    }
  }
  // the floor to the ring's foot: unlit in the photograph's own foot colour, so the two meet as one surface, fogged with the ring so
  // they fade into the same air. (A dark unlit floor read as a black wall from soccer's high camera; a lit green one as a lime
  // field brighter than the picture: the first two rounds of pictures.)
  let floor: Mesh | null = null, fm: StandardMaterial | null = null;
  if (o.floor !== false) {
    floor = MeshBuilder.CreateDisc('arena_horizon_ground', { radius: HORIZON_RADIUS_M + 4, tessellation: 64 }, scene);
    floor.rotation.x = Math.PI / 2;
    floor.position.set(centre.x, -0.03, centre.z);
    floor.isPickable = false;
    floor.receiveShadows = false;   // LightRig's receiver hint ("ground") turned it on as it was added: nothing past the walls casts on it
    fm = new StandardMaterial('arena_horizon_ground_m', scene);
    fm.diffuseColor = Color3.Black(); fm.specularColor = Color3.Black(); fm.disableLighting = true;
    // unlit, a standard material shows its emissive only (its diffuse path drew black: the fourth round of pictures), so the tint is
    // baked into the grain's own canvas (a multiply fill) and the grain is the emissive texture: its pattern at the photograph's colour
    const foot = Color3.FromHexString(p.ground);
    let grain: DynamicTexture | null = null;
    try {
      const n = (HORIZON_RADIUS_M * 2 + 8) / TILE_M[p.grain];
      grain = groundTextureFor(scene, p.grain, n, n);
      const g = grain.getContext() as unknown as CanvasRenderingContext2D, size = grain.getSize();
      g.globalCompositeOperation = 'multiply'; g.fillStyle = grainTint(foot, GRAIN_MEAN[p.grain]).toHexString(); g.fillRect(0, 0, size.width, size.height);
      g.globalCompositeOperation = 'source-over';
      grain.update(false);
    } catch { grain?.dispose(); grain = null; }
    if (grain) { fm.emissiveTexture = grain; fm.emissiveColor = Color3.Black(); }
    else fm.emissiveColor = foot;
    floor.material = fm;
  }
  return {
    pick: p,
    dispose() { ring.dispose(); m.dispose(); tex?.dispose(); floor?.dispose(); fm?.emissiveTexture?.dispose(); fm?.dispose(); },
  };
}
