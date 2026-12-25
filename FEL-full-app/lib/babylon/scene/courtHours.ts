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
 * SHIPS 1 (owner 2026-12-25, "Tune both on"). The table below was tuned until, on the same frozen frame against the golden rig, no
 * readability number falls by more than 2 % on any of the four courts: 1v1 on a phone held sideways, a phone held upright and a
 * desktop, and 3v3 on a phone (docs/FEEL-PANEL.md, "Courts: each court's own hour and sound"). Nobody has judged it by eye.
 */
export const COURT_OWN_LIGHT = 1;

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
 * (scripts/probes/court-hours/shots.mts; docs/FEEL-PANEL.md), and the numbers decided more than the hour did. What the tuning found:
 *   · the floor is a blue paint, the ball is orange, the home shirt is teal. A key with more green or blue in it than the golden
 *     hour's lights the floor and the shirt up and the ball down (a white or cool key cost the ball 20–30 % against the floor);
 *   · the painted lines want a BRIGHT floor (key strength, fill, exposure: they fell 5–7 % on a desktop and in 3v3 whenever the floor
 *     got darker), while your own player against the backdrop and the ball against the body behind it want it DIMMER. The golden hour
 *     sits in the middle of that, so every court's own hour is a narrow step away from it, not a different world;
 *   · so the Night Rooftop is a FLOODLIT lilac night, not a dark one. Darker versions were tried three ways (a cool dim key, a low
 *     fill, a heavy dark vignette around the court): each read better as a night and lost the ball, the lines on a desktop, or the
 *     lines in 3v3 (3.96 → 3.67 with the vignette at 3), and none was kept. Its night shows in the colour, and in a game that ends
 *     with the key down and the court's own lamps up;
 *   · Orbit's sky is not left black: with a black dome and a heavy vignette the 3v3 opening shot was dark enough for the black-screen
 *     watchdog (core/RenderWatchdog.ts) to end the game with "Display problem detected". A faint blue band and a light vignette keep
 *     that shot as bright as it is with the knob off.
 * The image light (EnvironmentIBL) is left as the mood's: the bodies' and the ball's ambient comes from it, and a blue or violet
 * palette there cost more than the key did. The glossy reflections therefore keep the golden hour's sky.
 */
export const COURT_HOURS: Readonly<Record<OwnHourCourt, CourtHour>> = {
  // BLOSSOM PARK — the pink hour of a spring afternoon: a peach-rose sun from where the golden hour's comes, the shade filled pink by
  // the blossom. Its dusk is a short one (the lines on a desktop fell 5 % at the end of a game with a deeper one).
  blossom: {
    hour: 'spring afternoon, the pink hour',
    light: {
      sun: '#ffc4a8', sunIntensity: 2.6, sunDir: [-0.6, -1, -0.35], sky: '#e8a0c8', ground: '#5a4852', hemiIntensity: 0.6,
      exposure: 1.2, contrast: 1.35, clearColor: '#7e5c8e', bloomThreshold: 0.65, bloomWeight: 0.35,
      vignetteColor: [0.2, 0.08, 0.14, 0], vignetteWeight: 1.4, curves: curves(8, 20, 16, 285, 14, 4),
    },
    kicker: { color: '#ffdbe8', intensity: 1.4 },
    sky: { disc: false, glow: 0.2, haze: '#e8b8cc', hazeAmt: 0.28, clouds: true },
    dusk: { sunEnd: 0.94, hemiEnd: 0.94, sun: '#ff9a7c', sky: '#b48ac6', mix: 0.5, lampGain: 2.2, glowGain: 1.3 },
  },
  // ORBIT — no hour and no air: one hard amber sun low over the edge of the court (the ball against the teal shirt behind it fell
  // 12 % under a paler star and came back as the key went amber), a pale lilac off the planet as the fill (a saturated violet one
  // cost the lines 5–7 % on a desktop), and the hardest grade of the five. Nothing moves over a game. The sky keeps a faint blue
  // band and the vignette is light: see the watchdog note above.
  orbit: {
    hour: 'no hour: one hard sun on a black sky',
    light: {
      sun: '#ff9444', sunIntensity: 2.4, sunDir: [-0.75, -0.68, -0.4], sky: '#b4a8d4', ground: '#4a4038', hemiIntensity: 0.55,
      exposure: 1.46, contrast: 1.4, clearColor: '#03040c', bloomThreshold: 0.65, bloomWeight: 0.35,
      vignetteColor: [0, 0.02, 0.08, 0], vignetteWeight: 0.4, curves: curves(8, 38, 22, 250, 18, 6),
    },
    kicker: { color: '#bcd2ff', intensity: 1.5 },
    sky: { disc: false, glow: 0.3, haze: '#34366a', hazeAmt: 0.8, clouds: false },
    dusk: null,
  },
  // CANOPY COURT — the afternoon under the leaves: a pale-gold sun a little lower than the golden hour's, the fill a warm leaf-gold
  // (with more green in it the rival lost his edge against the floor). Over a game the sun comes down to gold.
  canopy: {
    hour: 'afternoon under the leaves',
    light: {
      sun: '#ffdca0', sunIntensity: 2.6, sunDir: [-0.6, -0.75, -0.4], sky: '#f0dc9c', ground: '#3e4a30', hemiIntensity: 0.5,
      exposure: 1.16, contrast: 1.36, clearColor: '#2c4426', bloomThreshold: 0.65, bloomWeight: 0.35,
      vignetteColor: [0.05, 0.12, 0.04, 0], vignetteWeight: 1.4, curves: curves(8, 50, 14, 165, 10),
    },
    kicker: { color: '#f2ffd6', intensity: 1.4 },
    sky: { disc: false, glow: 0.12, haze: '#9ab07a', hazeAmt: 0.25, clouds: true },
    dusk: { sunEnd: 0.9, hemiEnd: 0.84, sun: '#ffb36b', sky: '#e8d29a', mix: 0.6, lampGain: 2.2, glowGain: 1.3 },
  },
  // NIGHT ROOFTOP — night from the first frame: the court's floodlights are the key (a lilac white, over the camera's shoulder), the
  // city's glow the fill (a pale lilac, for the lines' sake, as in Orbit). It never turns to a sunset.
  rooftop: {
    hour: 'night, under the court floodlights',
    light: {
      sun: '#eedcff', sunIntensity: 2.7, sunDir: [-0.5, -0.82, -0.35], sky: '#b4a8d4', ground: '#221a38', hemiIntensity: 0.3,
      exposure: 1.38, contrast: 1.38, clearColor: '#0b0e16', bloomThreshold: 0.65, bloomWeight: 0.15,   // under this key the ball bloomed into a pale halo (measured: its mask grew 25 %)
      vignetteColor: [0.02, 0.02, 0.08, 0], vignetteWeight: 1.8, curves: curves(6, 265, 8, 250, 18, 0, 4),
    },
    kicker: { color: '#c4a6ff', intensity: 1.8 },
    sky: { disc: false, glow: 0, haze: '#3a2a5e', hazeAmt: 0.18, clouds: false },
    // not a dusk: the night deepens. The key and the city's glow come down a little and the court's own lamps come up, colours unchanged.
    dusk: { sunEnd: 0.89, hemiEnd: 0.8, sun: '#eedcff', sky: '#b4a8d4', mix: 0, lampGain: 2.2, glowGain: 1.3 },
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
