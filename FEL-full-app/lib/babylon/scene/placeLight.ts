// A PLACE THAT BRINGS ITS WHOLE LIGHT (owner 2026-12-26: the Night Rooftop at night). courtHours.ts lays a picked
// court's hour over the mode's mood in 1v1, 3v3 and 3-Point. The rooftop is a place of the Dunk as well, and the Dunk's frame is otherwise the
// golden hour's end to end (its key, grade, bloom, sky and air), so where it is picked the rig takes this hour for all of it.
// Null, and nothing read past the knob, everywhere else.
import { readCourtLocation } from '../nexus/courtLocations';
import { ROOFTOP_NIGHT_HOUR, rooftopNightOn } from '../nexus/rooftopNight';
import { isLegacyLook } from './graphicsSetting';
import type { CourtHour } from './courtHours';

/** The runtime mode ids that stand on a picked court. */
export const PICKED_COURT_MODES: ReadonlySet<string> = new Set(['dunk', 'dunkduel', 'onevone', 'threevthree', 'threepoint']);

/** Is this mode on the Night Rooftop with its real night on? */
export function onNightRooftop(modeId: string | null | undefined): boolean {
  if (!modeId || !PICKED_COURT_MODES.has(modeId) || !rooftopNightOn()) return false;
  try { return readCourtLocation() === 'rooftop'; } catch { return false; }
}
export function pickedPlaceLight(modeId: string | null | undefined): CourtHour | null {
  if (isLegacyLook()) return null;
  return onNightRooftop(modeId) ? ROOFTOP_NIGHT_HOUR : null;
}
