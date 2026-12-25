// EACH COURT LIT BY ITS OWN HOUR (owner 2026-12-25, docs/OWNER-DECISIONS.md "Basketball courts and 5-on-5": "each court lit by its own hour
// (Night Rooftop at night)"). `court.ownLight`, 0 = every court as before.
//
// What was true (photographed 2026-12-25, scripts/probes/court-hours/shots.mts): 1v1, 3v3 and 3-Point declare `goldenHour`, and the one
// look gives the Venice court its sunset (oneLookCourt.ts). The four picked places kept the bare golden hour whatever they are: the Night
// Rooftop's deck was lit by a 2.4 orange sun and a 0.75 cream sky under a night skyline, Orbit by a beach sunset, and every court then
// "went to dusk" over the game (hoopsDusk.ts) from golden hour, the rooftop included.
//
// This is the table of each place's own hour: the key (direction, colour, strength), the fill, the grade, the players' rim light, the
// sky dome's sun, and what the game's dusk does there. It only changes numbers on lights, a pipeline and a sky shader that are already
// mounted: no light, mesh, texture or pass is added, so the phone rows do not move (measured, docs/FEEL-PANEL.md). Venice is not in the
// table: its sunset is oneLookCourt's COURT_SUNSET, untouched. Pure: the location and the knob are read by the callers' defaults.
//
// READABILITY IS THE RULE. Every key comes from the side the golden hour's comes from (over the camera's right shoulder: the game camera
// looks down −z at the rim, so a key travelling toward −x and −z lights the sides of the bodies the player sees); a sun behind the hoop
// would be the truer evening and puts both players in silhouette.
import { feel } from '@/lib/feel-panel/feel';
import { readCourtLocation, type CourtLocationId } from '../nexus/courtLocations';
import type { MoodCurves, MoodDef } from './moods';

/**
 * `court.ownLight`'s shipped value: 1 = each picked court has its own hour, 0 = the golden hour everywhere, as before.
 * SHIPS 0 (the rule it was built under: on only if every readability number holds on all four courts). Most rose, on the same frozen
 * frame against the golden rig (docs/FEEL-PANEL.md, "Courts: each court's own hour and sound"), but three did not hold: the ball
 * against what is behind it on a phone in Orbit (1.43 from 1.63) and at Blossom Park (1.57 from 1.66), and the court lines on a
 * desktop on the Night Rooftop at the start of a game (3.09 from 3.25). The owner's eye decides: it is one flip.
 */
export const COURT_OWN_LIGHT = 0;

/** What the game's dusk does on a court (hoopsDusk.ts): the values at the END of a game. */
export interface CourtDusk {
  /** The key and the fill at the end, × what they were at the start. */
  sunEnd: number; hemiEnd: number;
  /** The colours the key and the sky move toward, and how far (0..1; the sky goes half as far, as on Venice). */
  sun: string; sky: string; mix: number;
  /** The lamps' light and the glow's halo at the end, × the start. */
  lampGain: number; glowGain: number;
}

export interface CourtHour {
  /** The hour in words (the feel panel's table and the probe's sheet). */
  hour: string;
  /** The rig's light and grade for the place: laid over the mode's mood (courtMood). */
  light: Pick<MoodDef, 'sun' | 'sunIntensity' | 'sunDir' | 'sky' | 'ground' | 'hemiIntensity' | 'exposure' | 'contrast' | 'clearColor' | 'bloomThreshold' | 'bloomWeight' | 'vignetteColor' | 'vignetteWeight' | 'curves'>;
  /** The rim light on the players (KickerLight). */
  kicker: { color: string; intensity: number };
  /** The live sky's sun on the venue's dome: a disc and its glow (desktop and TV; a phone draws neither), and the band at the horizon. */
  sky: { disc: boolean; glow: number; haze: string; hazeAmt: number; clouds: boolean };
  /** The game's dusk here; null = the light does not move over a game (a night is already night, an orbit has no evening). */
  dusk: CourtDusk | null;
}

const curves = (globalSat: number, hHue: number, hDen: number, sHue: number, sDen: number, hSat = 0, sSat = 0): MoodCurves =>
  ({ globalSat, highlightsHue: hHue, highlightsDensity: hDen, highlightsSat: hSat, shadowsHue: sHue, shadowsDensity: sDen, shadowsSat: sSat });

export type OwnHourCourt = Exclude<CourtLocationId, 'venice'>;

/**
 * Every number here is new on 2026-12-25 and has not been seen by the owner. They were set against the probe's numbers, not by eye
 * (scripts/probes/court-hours/shots.mts; docs/FEEL-PANEL.md "court hours"), and the numbers decided more than the hour did:
 *   · the courts' floor is a blue-green paint and the ball is orange, so a key with more green or blue in it than the golden hour's
 *     lights the floor up and the ball down. A white or cool key cost the ball 20–30 % of its contrast against the floor (measured);
 *     what brought it back was a key no higher than the golden hour's, a dimmer fill with little green in it (rose, violet), and a
 *     steeper grade (contrast 1.3–1.4 against the golden hour's 1.12) with the exposure raised to carry the painted lines;
 *   · so the Night Rooftop is a FLOODLIT violet night, not a dark one. The darker night that was tried first read better as a night
 *     and worse as a game (ball against floor 3.13 → 2.33 on a phone), and was not kept.
 * The image light (EnvironmentIBL) is left as the mood's: the bodies' and the ball's ambient comes from it, and a blue or violet
 * palette there cost more than the key did. The glossy reflections therefore keep the golden hour's sky.
 */
export const COURT_HOURS: Readonly<Record<OwnHourCourt, CourtHour>> = {
  // BLOSSOM PARK — the pink hour of a spring afternoon: a rose-cream sun, the shade filled by the blossom.
  blossom: {
    hour: 'spring afternoon, the pink hour',
    light: {
      sun: '#ffd4cc', sunIntensity: 2.6, sunDir: [-0.6, -0.75, -0.4], sky: '#e8a0c8', ground: '#5a4852', hemiIntensity: 0.6,
      exposure: 1.22, contrast: 1.35, clearColor: '#7e5c8e', bloomThreshold: 0.65, bloomWeight: 0.35,
      vignetteColor: [0.2, 0.08, 0.14, 0], vignetteWeight: 1.4, curves: curves(8, 20, 16, 285, 14, 4),
    },
    kicker: { color: '#ffdbe8', intensity: 1.4 },
    sky: { disc: false, glow: 0.2, haze: '#e8b8cc', hazeAmt: 0.28, clouds: true },
    dusk: { sunEnd: 0.88, hemiEnd: 0.88, sun: '#ff9a7c', sky: '#b48ac6', mix: 0.6, lampGain: 2.2, glowGain: 1.3 },
  },
  // ORBIT — no hour and no air: one hard sun low over the edge of the court (a warm star: a white one cost the players their colour
  // against the floor), a black sky, a pale lilac off the planet as the only fill (a saturated violet
  // fill cost the court lines 5–7 % of their contrast on a desktop), and the hardest grade of the five. Nothing moves over a game.
  orbit: {
    hour: 'no hour: one hard sun on a black sky',
    light: {
      sun: '#ffc8a4', sunIntensity: 2.9, sunDir: [-0.75, -0.68, -0.4], sky: '#b4a8d4', ground: '#26264a', hemiIntensity: 0.38,
      exposure: 1.46, contrast: 1.4, clearColor: '#03040c', bloomThreshold: 0.65, bloomWeight: 0.35,
      vignetteColor: [0, 0.02, 0.08, 0], vignetteWeight: 1.6, curves: curves(4, 215, 8, 250, 16),
    },
    kicker: { color: '#bcd2ff', intensity: 1.5 },
    sky: { disc: false, glow: 0, haze: '#070a1a', hazeAmt: 0, clouds: false },
    dusk: null,
  },
  // CANOPY COURT — the afternoon under the leaves: a pale-gold sun, the fill green-gold off the trees. Over a game the sun comes
  // down to gold (this court's dusk ends where the others begin).
  canopy: {
    hour: 'afternoon under the leaves',
    light: {
      sun: '#ffe6b0', sunIntensity: 2.6, sunDir: [-0.5, -0.82, -0.3], sky: '#dfe6a8', ground: '#3e4a30', hemiIntensity: 0.5,
      exposure: 1.16, contrast: 1.3, clearColor: '#2c4426', bloomThreshold: 0.65, bloomWeight: 0.35,
      vignetteColor: [0.05, 0.12, 0.04, 0], vignetteWeight: 1.4, curves: curves(8, 50, 14, 165, 10),
    },
    kicker: { color: '#f2ffd6', intensity: 1.4 },
    sky: { disc: false, glow: 0.12, haze: '#9ab07a', hazeAmt: 0.25, clouds: true },
    dusk: { sunEnd: 0.9, hemiEnd: 0.84, sun: '#ffb36b', sky: '#e8d29a', mix: 0.6, lampGain: 2.2, glowGain: 1.3 },
  },
  // NIGHT ROOFTOP — night from the first frame: the court's floodlights are the key (a lilac white, over the camera's shoulder), the
  // city's glow the fill (a pale lilac, for the lines' sake, as in Orbit). It does not "go to dusk".
  rooftop: {
    hour: 'night, under the court floodlights',
    light: {
      sun: '#eedcff', sunIntensity: 2.5, sunDir: [-0.6, -0.72, -0.38], sky: '#b4a8d4', ground: '#221a38', hemiIntensity: 0.3,
      exposure: 1.38, contrast: 1.38, clearColor: '#0b0e16', bloomThreshold: 0.65, bloomWeight: 0.35,
      vignetteColor: [0.04, 0.02, 0.1, 0], vignetteWeight: 1.8, curves: curves(6, 265, 8, 250, 18, 0, 4),
    },
    kicker: { color: '#c4a6ff', intensity: 1.8 },
    sky: { disc: false, glow: 0, haze: '#3a2a5e', hazeAmt: 0.18, clouds: false },
    dusk: null,
  },
};

/** Is the knob on? (Read at mount: the rig, the sky and the dusk agree for the life of the scene.) */
export function courtOwnLightOn(): boolean { return feel('court.ownLight', COURT_OWN_LIGHT) >= 0.5; }

/** Pure: the hour of a place. Null on Venice (its sunset is the one look's), on an unknown place and with the knob off. */
export function courtHourFor(location: string | null | undefined, on: boolean): CourtHour | null {
  if (!on || !location || location === 'venice') return null;
  return (COURT_HOURS as Record<string, CourtHour | undefined>)[location] ?? null;
}

/** The picked court's own hour, or null (Venice, the knob off, no page). */
export function pickedCourtHour(): CourtHour | null {
  try { return courtHourFor(readCourtLocation(), courtOwnLightOn()); } catch { return null; }
}

/** Pure: the place's light laid over the mode's mood. The same object back when there is no hour (so off is exactly as before). */
export function hourMood(M: MoodDef, hour: CourtHour | null): MoodDef {
  return hour ? { ...M, ...hour.light, sunDir: [...hour.light.sunDir], vignetteColor: [...hour.light.vignetteColor], curves: { ...hour.light.curves } } : M;
}
