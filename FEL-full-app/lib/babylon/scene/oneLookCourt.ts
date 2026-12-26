// THE SUNSET COURTS IN THE ONE LOOK (lane/one-look-b, 2026-12-24; docs/ONE-LOOK.md, batch 1): 1v1, 3v3 and 3-Point.
//
// These courts already have a real place round them: painted court, beach, palms, shops, a pink evening sky. The owner keeps that sky, so
// nothing of the FEL Look's golden hour goes on here (its key washed the jerseys out, its sky is a flat beige): sky, grade and bloom stay
// the courts' own. What did not fit was the rest of the hour:
//   · the air was night blue (#2A3C7A, #2B1D5E) under a pink sky, so the far sand went mud and the sea a black-navy band;
//   · the sun stood high, so a body and a palm threw a short smudge and the low light of the hour was only in the sky.
// The numbers are for the Venice court. The picked places (Blossom, Canopy, Orbit, the rooftop) have an hour of their own, so there only
// the contact shadows and the surface grain apply. The players' light is look.bodyFormLight's (bodyFill.ts), in every mode.
import { Color3, PBRMaterial, Scene } from '@babylonjs/core';
import { readCourtLocation } from '../nexus/courtLocations';
import { oneLookOn } from './oneLook';
import { ONE_COURTS } from './lookPolicy';
import type { MoodDef } from './moods';
import { hourMood, pickedCourtHour, type CourtHour } from './courtHours';   // owner 2026-12-25: each picked court's own hour (court.ownLight)

/** Is this a hoops court the one look reaches? */
export const oneLookCourt = (modeId: string | null | undefined): boolean => !!modeId && ONE_COURTS.has(modeId) && oneLookOn(modeId);
const onVenice = (): boolean => { try { return readCourtLocation() === 'venice'; } catch { return true; } };

/** The evening's light: the mood's own warm key brought lower, so it runs along the ground; the fill takes the sky's rose. */
export const COURT_SUNSET = { sun: '#ffb473', sunIntensity: 2.7, sunDir: [-0.72, -0.66, -0.42] as [number, number, number], sky: '#f3cdbb', ground: '#5b4a46', hemiIntensity: 0.68 };
/** Off Venice: the picked court's own hour (courtHours.ts, `court.ownLight`); with none, the mood itself, as before. */
export function courtMood(M: MoodDef, venice = onVenice(), hour: CourtHour | null = venice ? null : pickedCourtHour()): MoodDef { return venice ? { ...M, ...COURT_SUNSET, sunDir: [...COURT_SUNSET.sunDir] } : hourMood(M, hour); }

/** The evening's air, in the sky's own colour at the horizon, and the sea under it. */
export const COURT_AIR = { color: '#e3a08d', density: 0.0023 };
export const COURT_SEA = { albedo: '#1d6f8c', reflect: [1.05, 0.72, 0.6] as const, env: 0.9 };

/** The painted walls round the court's fence: the lower sun puts them in the fence's shade, so they carry more of their own paint. */
export const COURT_MURAL = { name: /_graffiti_\d+_art\d$/, glow: 0.4 };

export interface OneCourtHandle { dispose(): void }
/** The land past the venue's floor: a court on a rooftop, in a garden or in orbit is not on a beach, so its own ground colour stays. */
export function courtLand<H>(horizon: H, venice = onVenice()): H | undefined { return venice ? horizon : undefined; }
/** After load: the air and the sea of the Venice court. Null elsewhere. */
export function mountOneCourt(scene: Scene, venice = onVenice()): OneCourtHandle | null {
  if (!venice) return null;
  const air = { mode: scene.fogMode, density: scene.fogDensity, color: scene.fogColor.clone() }, undo: Array<() => void> = [];
  scene.fogMode = Scene.FOGMODE_EXP2; scene.fogDensity = COURT_AIR.density; scene.fogColor = Color3.FromHexString(COURT_AIR.color);
  undo.push(() => { scene.fogMode = air.mode; scene.fogDensity = air.density; scene.fogColor = air.color; });
  const sea = scene.getMaterialByName('vb_sea_mat');
  if (sea instanceof PBRMaterial) {
    const was = { a: sea.albedoColor, r: sea.reflectionColor, e: sea.environmentIntensity };
    sea.albedoColor = Color3.FromHexString(COURT_SEA.albedo).toLinearSpace(); sea.reflectionColor = new Color3(...COURT_SEA.reflect); sea.environmentIntensity = COURT_SEA.env;
    undo.push(() => { sea.albedoColor = was.a; sea.reflectionColor = was.r; sea.environmentIntensity = was.e; });
  }
  for (const m of scene.materials) if (m instanceof PBRMaterial && COURT_MURAL.name.test(m.name) && m.emissiveTexture) {
    const was = m.emissiveColor; m.emissiveColor = Color3.White().scale(COURT_MURAL.glow); undo.push(() => { m.emissiveColor = was; });
  }
  return { dispose() { if (scene.isDisposed) return; for (const u of undo.splice(0)) u(); } };
}
