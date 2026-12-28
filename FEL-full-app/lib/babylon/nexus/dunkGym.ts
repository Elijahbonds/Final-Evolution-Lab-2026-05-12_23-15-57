// THE DUNK CONTEST'S SECOND PLACE: A DARK, PACKED GYM (owner 2026-12-26: "Should the Dunk Contest get a dark, packed indoor gym with a bright
// spotlight on the rim?" -> "Yes, as a second place"; docs/OWNER-DECISIONS.md). `dunk.gym`, 0 = not offered anywhere, as before.
//
// Players pick the beach or the gym on the start card; the beach stays the one it opens with. The dunk, its timing, the judges and the
// rewards are the same game: this is a place, read by the venue mount and the light rig, never by a rule.
//
// NOT a sixth COURT_LOCATION. Those are places of all five hoops modes, remembered under one key; the gym is the Dunk Contest's alone, so it
// has its own key and its own reader, and a gym picked here never follows a player into 1v1. The hall itself (court/HoopsGym.ts) stands
// round a full 28 x 15 m court, so five-on-five can move in later. Nothing here is wired to it.
import { feel } from '@/lib/feel-panel/feel';
import { FULL_COURT } from '../hoops/fullcourt/court';
import type { CourtHour } from '../scene/courtHours';
import type { CourtLocation } from './courtLocations';

/** `dunk.gym`'s shipped value. Ships 0: the owner sees pictures before anything switches on. */
export const DUNK_GYM_ON = 0;
export function dunkGymOn(): boolean { return feel('dunk.gym', DUNK_GYM_ON) >= 0.5; }

export const DUNK_GYM_ID = 'gym';
export const DUNK_GYM_KEY = 'fel-dunk-place';
/** Game-component mode ids whose start card offers the gym (the Dunk Contest, not the Dunk Duel). */
export const DUNK_GYM_MODES: ReadonlySet<string> = new Set(['dunk']);

/** The gym as a venue: no sky, no sun, no beach. `sub` and `name` are the chip's and the card's words. */
export const DUNK_GYM: Omit<CourtLocation, 'id' | 'decorate'> & { id: typeof DUNK_GYM_ID } = {
  id: DUNK_GYM_ID, name: 'The Gym', sub: 'THE GYM', tint: '#ffb347', thumb: 'dunk-gym', ready: true,
  environment: { skyTop: '#050608', skyBottom: '#08090d', fogColor: '#07080c', fogDensity: 0, ambient: 0.3, sunDirection: [-0.35, -0.9, -0.4], sunColor: '#FFF2DE', grade: { exposure: 1.15, contrast: 1.35, vignette: 0.35 } },
  surround: [], propSet: '',
};

/** Pure: does this pick mean the gym? `on` = the knob; the URL wins over what is remembered, and any other URL place means "not the gym". */
export function gymPicked(on: boolean, url: string | null, stored: string | null): boolean {
  if (!on) return false;
  return url ? url === DUNK_GYM_ID : stored === DUNK_GYM_ID;
}
/** Is the gym picked for the Dunk Contest on this page? */
export function readGymPick(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    return gymPicked(dunkGymOn(), new URLSearchParams(window.location.search).get('location'), window.localStorage.getItem(DUNK_GYM_KEY));
  } catch { return false; }
}
/** Remember the pick (any other place forgets it). */
export function writeGymPick(gym: boolean): void {
  try { if (gym) window.localStorage.setItem(DUNK_GYM_KEY, DUNK_GYM_ID); else window.localStorage.removeItem(DUNK_GYM_KEY); } catch { /* convenience only */ }
}
/** Spread into the Dunk Contest's options after `location`: the gym when it is picked, nothing otherwise. */
export function gymPick(): { location?: string } { return readGymPick() ? { location: DUNK_GYM_ID } : {}; }

/** The gym's light: the house is dark; one hard white key over the camera's shoulder on the players, and a spotlight on the rim (HoopsGym). */
export const DUNK_GYM_HOUR: CourtHour = {
  hour: 'indoors, the house lights down',
  light: {
    sun: '#fff0da', sunIntensity: 1.9, sunDir: [-0.45, -0.95, -0.4], sky: '#b4bfe0', ground: '#2a2320', hemiIntensity: 0.3,
    exposure: 1.3, contrast: 1.36, clearColor: '#050608', bloomThreshold: 0.7, bloomWeight: 0.22,
    vignetteColor: [0, 0, 0.02, 0], vignetteWeight: 2.4,
    curves: { globalSat: 6, highlightsHue: 40, highlightsDensity: 10, highlightsSat: 0, shadowsHue: 235, shadowsDensity: 16, shadowsSat: 2 },
  },
  kicker: { color: '#e6ecff', intensity: 2 },
  sky: { disc: false, glow: 0, haze: '#08090d', hazeAmt: 0, clouds: false },
  dusk: null,
};

// ── THE HALL'S PLAN (pure) ───────────────────────────────────────────────────────────────────────────────────────────
/** The Dunk's rim on the floor (venueSpecs basketball_dunk: the hoop prop). */
export const DUNK_RIM_Z = -11;
export interface GymPlan {
  /** The full court's rectangle, its centre line and the one hung rim. */
  court: { minX: number; maxX: number; minZ: number; maxZ: number; midZ: number; rimZ: number };
  hall: { minX: number; maxX: number; minZ: number; maxZ: number; height: number };
  /** A bank of seats: the middle of its front edge, the way it faces (its inward normal), its length and rows. */
  stands: { x: number; z: number; nx: number; nz: number; width: number; rows: number }[];
  step: { depth: number; rise: number };
  /** Where the spotlight hangs, and the point it is on. */
  spot: { from: [number, number, number]; at: [number, number, number] };
}
/** The hall round a full court whose near rim stands at `rimZ`. The court is the public rules' 28 x 15 m (hoops/fullcourt/court.ts). */
export function gymPlan(rimZ: number = DUNK_RIM_Z): GymPlan {
  const minZ = rimZ - FULL_COURT.RIM_FROM_BASELINE_M, maxZ = minZ + FULL_COURT.LENGTH_M, midZ = (minZ + maxZ) / 2, hw = FULL_COURT.WIDTH_M / 2;
  const step = { depth: 0.85, rise: 0.55 }, rows = 9, deep = rows * step.depth;
  // the ends stand back behind the baseline (the hoop's stand, the photographers and the rail crowd are there); the sides past the team benches
  const endGap = 7.4, sideGap = 5.6;
  const hall = { minX: -hw - sideGap - deep, maxX: hw + sideGap + deep, minZ: minZ - endGap - deep, maxZ: maxZ + endGap + deep, height: 12.5 };
  return {
    court: { minX: -hw, maxX: hw, minZ, maxZ, midZ, rimZ },
    hall, step,
    stands: [
      { x: 0, z: minZ - endGap, nx: 0, nz: 1, width: 30, rows }, { x: 0, z: maxZ + endGap, nx: 0, nz: -1, width: 30, rows },
      { x: -hw - sideGap, z: midZ, nx: 1, nz: 0, width: 38, rows }, { x: hw + sideGap, z: midZ, nx: -1, nz: 0, width: 38, rows },
    ],
    spot: { from: [0, 11.4, rimZ + 7.5], at: [0, 2.6, rimZ] },
  };
}
