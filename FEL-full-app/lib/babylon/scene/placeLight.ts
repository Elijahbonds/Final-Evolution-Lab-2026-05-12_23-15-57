// A PLACE THAT BRINGS ITS WHOLE LIGHT (owner 2026-12-26: the Night Rooftop at night, the Dunk Contest's gym). courtHours.ts lays a picked
// court's hour over the mode's mood in 1v1, 3v3 and 3-Point. These two are places of the Dunk as well, and the Dunk's frame is otherwise the
// golden hour's end to end (its key, grade, bloom, sky and air), so where one of them is picked the rig takes this hour for all of it.
// Null, and nothing read past the knob, everywhere else.
import { readCourtLocation } from '../nexus/courtLocations';
import { DUNK_GYM_HOUR, DUNK_GYM_MODES, readGymPick } from '../nexus/dunkGym';
import { ROOFTOP_NIGHT_HOUR, rooftopNightOn } from '../nexus/rooftopNight';
import { isLegacyLook } from './graphicsSetting';
import type { CourtHour } from './courtHours';

/** The runtime mode ids that stand on a picked court. */
export const PICKED_COURT_MODES: ReadonlySet<string> = new Set(['dunk', 'dunkduel', 'onevone', 'threevthree', 'threepoint']);

/** Is the gym what this mode is played in? */
export function inDunkGym(modeId: string | null | undefined): boolean { return !!modeId && DUNK_GYM_MODES.has(modeId) && readGymPick(); }
/** Is this mode on the Night Rooftop with its real night on? */
export function onNightRooftop(modeId: string | null | undefined): boolean {
  if (!modeId || !PICKED_COURT_MODES.has(modeId) || !rooftopNightOn()) return false;
  try { return !inDunkGym(modeId) && readCourtLocation() === 'rooftop'; } catch { return false; }
}
export function pickedPlaceLight(modeId: string | null | undefined): CourtHour | null {
  if (isLegacyLook()) return null;
  return inDunkGym(modeId) ? DUNK_GYM_HOUR : onNightRooftop(modeId) ? ROOFTOP_NIGHT_HOUR : null;
}
