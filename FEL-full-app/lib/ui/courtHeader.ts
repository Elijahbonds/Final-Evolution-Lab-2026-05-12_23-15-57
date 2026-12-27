// courtHeader — the game header names the court the player picked (handed to lane depth-screens by lane V, 2026-12-01; found by
// docs/DEPTH-PASS-AUDIT.md §3, "noted in passing": with `?location=canopy` or `blossom` the header still read "Venice Beach Court").
//
// Each hoops loader passes `venue="Venice Beach Court"` to GameShell (app/play/*/_components/loader.tsx) and the header prints it as
// given, while the game itself is built on the picked court (lib/babylon/nexus/courtLocations.ts readCourtLocation: `?location=`
// wins, then the remembered pick, then Venice). For the five shells whose game honours the pick, the header now names the picked
// court when it is not Venice. Every other mode, and Venice, print the loader's venue exactly as before.
//
// Light on purpose: courtLocations.ts imports Babylon, which the shell must not pull in for a label. The names, ids, storage key and
// "ready" set are copied here and lib/ui/courtHeader.test.ts holds them equal to the real module.
//
// Knob `ui.courtHeaderName` (lib/feel-panel/knobs.ts): 1 = the picked court's name; 0 = the loader's venue, as before.
import { feel } from '@/lib/feel-panel/feel';
import { DUNK_GYM, DUNK_GYM_ID, readGymPick } from '@/lib/babylon/nexus/dunkGym';   // (types and pure tables only: it pulls no Babylon in)

export const COURT_HEADER_NAME = 1;
export const courtHeaderName = (): boolean => feel('ui.courtHeaderName', COURT_HEADER_NAME) >= 0.5;

/** GameShell `mode` keys whose game is built on the picked court (the readers of readCourtLocation). */
export const COURT_PICK_MODES: ReadonlySet<string> = new Set(['hoops1v1', 'hoops3v3', 'dunkContest', 'dunkduel', 'threePoint']);

/** courtLocations.ts COURT_LOCATIONS[id].name, for the ready courts (held equal by the test). */
export const COURT_NAMES: Readonly<Record<string, string>> = {
  venice: 'Venice Beach Court', blossom: 'Blossom Park', orbit: 'Orbit', canopy: 'Canopy Court', rooftop: 'Night Rooftop',
};
/** courtLocations.ts COURT_LOCATION_KEY. */
export const COURT_PICK_KEY = 'fel-court-location';

/** The picked court as the game reads it: `?location=` wins, then the remembered pick, then Venice. */
export function pickedCourt(search: string, stored: string | null): string {
  const q = new URLSearchParams(search).get('location');
  if (q && q in COURT_NAMES) return q;
  if (stored && stored in COURT_NAMES) return stored;
  return 'venice';
}

/** What the header prints under the title. */
export function headerVenue(mode: string, venue: string, court: string, on: boolean = courtHeaderName()): string {
  if (on && mode === 'dunkContest' && court === DUNK_GYM_ID) return DUNK_GYM.name;   // owner 2026-12-26: the Dunk Contest's gym (dunk.gym)
  if (!on || !COURT_PICK_MODES.has(mode) || court === 'venice') return venue;
  return COURT_NAMES[court] ?? venue;
}

/** In the browser: the court the page's game will be built on (Venice on the server and when storage is blocked). */
export function readPickedCourt(): string {
  try {
    if (typeof window === 'undefined') return 'venice';
    let stored: string | null = null;
    try { stored = window.localStorage.getItem(COURT_PICK_KEY); } catch { /* blocked storage: the URL or Venice */ }
    return pickedCourt(window.location.search, stored);
  } catch { return 'venice'; }
}

/** The Dunk Contest's gym when it is picked there (nexus/dunkGym.ts, dunk.gym), else null: not one of the courts the other shells share. */
export const readPickedGym = (mode: string): string | null => (mode === 'dunkContest' && readGymPick() ? DUNK_GYM_ID : null);
