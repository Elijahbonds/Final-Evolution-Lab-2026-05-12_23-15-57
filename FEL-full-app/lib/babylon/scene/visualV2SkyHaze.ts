/**
 * Visual Upgrade V2 P1 — Linear-space Procedural Gradient Sky Dome & EXP2 Distance Haze.
 *
 * Strictly gated behind `look.v2SkyHaze` (default 0) and `visualV2Allowed(modeId)`.
 * Zero purple hue in all sky gradients. Includes sky panorama fallback textures
 * (`sky_{golden,night,dojo}_{1024x512|512x256_phone}.jpg`).
 */
import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Texture,
} from '@babylonjs/core';
import type { VenueMood } from './moods';
import { v2ArenaLookOn, v2SceneAllowed, v2SkyHazeOn, v2TierProfileForScene, type V2TierProfile } from './visualV2Switches';
import { sceneModeId } from './lookPolicy';

export interface V2SkyHazeSpec {
  kind: 'golden' | 'night' | 'dojo' | 'daylight';
  zenith: string;
  mid: string;
  horizon: string;
  sunDisc?: { color: string; glow: string; yFrac: number };
  stars?: boolean;
  fogColor: string;
  fogDensity: number;
}

export const V2_SKY_HAZE_SPECS: Record<'goldenHour' | 'nightGame' | 'dojoWarm' | 'daylight', V2SkyHazeSpec> = {
  goldenHour: {
    kind: 'golden',
    zenith: '#1d4368',    // deep coastal blue (zero purple)
    mid: '#5a8ea8',       // warm-cool transition
    horizon: '#f0b878',   // warm golden horizon
    sunDisc: { color: '#fff3cf', glow: '#ffbc6b', yFrac: 0.56 },
    fogColor: '#e8b98c',
    fogDensity: 0.0028,
  },
  nightGame: {
    kind: 'night',
    zenith: '#050914',    // deep midnight navy (zero purple)
    mid: '#0c182c',
    horizon: '#182b44',
    stars: true,
    fogColor: '#1a2334',
    fogDensity: 0.0032,
  },
  dojoWarm: {
    kind: 'dojo',
    zenith: '#385c78',
    mid: '#879ea8',
    horizon: '#e2c59f',
    fogColor: '#d8b691',
    fogDensity: 0.0024,
  },
  daylight: {
    kind: 'daylight',
    zenith: '#1f5e9e',
    mid: '#6aaad6',
    horizon: '#cfe2f0',
    sunDisc: { color: '#fff9e6', glow: '#ffe4a8', yFrac: 0.34 },
    fogColor: '#c8dceb',
    fogDensity: 0.0022,
  },
};

export function v2SkySpecForMood(mood: VenueMood): V2SkyHazeSpec {
  if (mood === 'nightGame' || mood === 'neonNight') return V2_SKY_HAZE_SPECS.nightGame;
  if (mood === 'dojoWarm') return V2_SKY_HAZE_SPECS.dojoWarm;
  if (mood === 'daylight') return V2_SKY_HAZE_SPECS.daylight;
  return V2_SKY_HAZE_SPECS.goldenHour;
}

export function v2SkyFallbackUrl(mood: VenueMood, profile: V2TierProfile): string {
  const kind = v2SkySpecForMood(mood).kind === 'daylight' ? 'golden' : v2SkySpecForMood(mood).kind;
  return `/textures/sky/sky_${kind}_${profile.skyVariant}.jpg`;
}

export interface V2SkyHazeHandle {
  dome: Mesh | null;
  fogMode: number;
  fogDensity: number;
  dispose(): void;
}

/**
 * Mounts the Visual V2 linear-space procedural gradient sky dome (or panorama fallback)
 * and configures Scene.FOGMODE_EXP2 distance haze. Restores prior fog on dispose.
 */
export function mountV2SkyHaze(
  scene: Scene,
  mood: VenueMood,
  opts?: { usePanoramaFallback?: boolean; profile?: V2TierProfile },
): V2SkyHazeHandle {
  const modeId = sceneModeId(scene);
  // Guarded here: allowed mode, and either the sky switch or (for the dojo) the arena look switch is exactly 1.
  if (!v2SceneAllowed(scene) || !(v2SkyHazeOn(modeId) || v2ArenaLookOn(modeId))) {
    return { dome: null, fogMode: scene.fogMode, fogDensity: scene.fogDensity, dispose() {} };
  }
  const spec = v2SkySpecForMood(mood);
  const profile = opts?.profile ?? v2TierProfileForScene(scene);

  // Save prior fog so dispose restores cleanly
  const prevFogMode = scene.fogMode;
  const prevFogDensity = scene.fogDensity;
  const prevFogColor = scene.fogColor ? scene.fogColor.clone() : Color3.Black();

  // Apply tuned EXP2 haze
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = spec.fogDensity;
  scene.fogColor = Color3.FromHexString(spec.fogColor);

  let dome: Mesh | null = null;
  const owned: { dispose(): void }[] = [];

  try {
    dome = MeshBuilder.CreateSphere('fel_v2_sky_dome', { segments: 24, diameter: 420, sideOrientation: Mesh.BACKSIDE }, scene);
    dome.isPickable = false;
    dome.infiniteDistance = true;
    dome.applyFog = false;

    const mat = new StandardMaterial('fel_v2_sky_dome_m', scene);
    mat.disableLighting = true;
    mat.backFaceCulling = false;
    mat.fogEnabled = false;

    if (opts?.usePanoramaFallback) {
      const tex = new Texture(v2SkyFallbackUrl(mood, profile), scene, true, false);
      mat.emissiveTexture = tex;
      owned.push(tex);
    } else {
      const dyn = new DynamicTexture('fel_v2_sky_grad_t', { width: 256, height: 128 }, scene, false);
      const ctx = dyn.getContext();
      const grad = ctx.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0.0, spec.zenith);
      grad.addColorStop(0.45, spec.mid);
      grad.addColorStop(0.68, spec.horizon);
      grad.addColorStop(1.0, spec.fogColor);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 128);

      if (spec.sunDisc) {
        const sx = 192;
        const sy = Math.round(128 * spec.sunDisc.yFrac);
        const rad = ctx.createRadialGradient(sx, sy, 2, sx, sy, 26);
        rad.addColorStop(0, spec.sunDisc.color);
        rad.addColorStop(0.35, spec.sunDisc.glow);
        rad.addColorStop(1, 'rgba(255, 188, 107, 0)');
        ctx.fillStyle = rad;
        ctx.fillRect(sx - 28, sy - 28, 56, 56);
      }

      if (spec.stars) {
        ctx.fillStyle = 'rgba(232, 244, 255, 0.85)';
        for (let i = 0; i < 48; i++) {
          const x = (i * 53 + 17) % 256;
          const y = (i * 29 + 7) % 56;
          const r = i % 5 === 0 ? 1.4 : 0.8;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      dyn.update(false);
      mat.emissiveTexture = dyn;
      owned.push(dyn);
    }

    dome.material = mat;
    owned.push(mat, dome);
  } catch {
    dome = null;
  }

  return {
    dome,
    fogMode: scene.fogMode,
    fogDensity: scene.fogDensity,
    dispose() {
      for (const o of owned.reverse()) {
        try { o.dispose(); } catch { /* already disposed */ }
      }
      owned.length = 0;
      scene.fogMode = prevFogMode;
      scene.fogDensity = prevFogDensity;
      scene.fogColor = prevFogColor;
    },
  };
}
