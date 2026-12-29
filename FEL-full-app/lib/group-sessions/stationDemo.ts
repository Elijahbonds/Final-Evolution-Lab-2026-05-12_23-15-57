// lib/group-sessions/stationDemo.ts — GROUP-SESSIONS (2026-12-29): which demo loop a station shows (plan section 16).
//
// A station is an approved library entry (Station.libraryId). The library decides what an entry plays: its rule is
// lib/library/demo.ts demoFor, read from the entry's structured tags (family, variation, equipment), and it answers
// null when no loop shows that exercise faithfully ("never a wrong movement") or when a loop is hidden for quality
// (HIDDEN_DEMOS). This file asks that rule and nothing else: no loop is chosen here and no clip is authored here.
//
// THE TAGS BELOW ARE COPIES of the library's own rows (data/library), because the session's screens are client code
// and the library's files are read on the server. lib/group-sessions/stationDemo.test.ts reads the files and fails if a
// copy has drifted, or if a template names a station that has no row here.
//
// A station with no row, or whose entry has no loop, gets the neutral fallback on the card
// (components/group-sessions/station-demo.tsx): the station's name and "No 3D demo for this one yet."
//
// Pure. Client-safe.
import { demoFor } from '@/lib/library/demo';
import type { Station } from './template';

export interface StationLibraryTags { family: string; variation: string; equipment: readonly string[] }

/** libraryId → the entry's structured tags, copied from data/library (held equal by test). */
export const STATION_LIBRARY_TAGS: Readonly<Record<string, StationLibraryTags>> = {
  'bodyweight-squat': { family: 'squat', variation: 'bodyweight-squat', equipment: [] },
  pushups: { family: 'push-up', variation: 'push-up', equipment: [] },
  'band-good-morning': { family: 'good-morning', variation: 'morn', equipment: ['band'] },
  'bodyweight-walking-lunge': { family: 'lunge', variation: 'bodyweight-walk-lung', equipment: [] },
  'mountain-climbers': { family: 'cardio', variation: 'mountain-climber', equipment: [] },
  'rocket-jump': { family: 'jump', variation: 'rocket-jump', equipment: [] },
  'standing-long-jump': { family: 'jump', variation: 'stand-long-jump', equipment: [] },
  'lateral-bound': { family: 'jump', variation: 'lateral-bound', equipment: [] },
  'double-leg-butt-kick': { family: 'sprint-drill', variation: 'doubl-leg-glut-kick', equipment: [] },
  'worlds-greatest-stretch': { family: 'dynamic-warmup', variation: 'world-greatest-stretch', equipment: [] },
};

export interface StationDemoPick {
  /** The loop the library's stage plays. */
  clip: string;
  /** Seconds into the loop to hold still at (an isometric hold), or null to loop. */
  hold: number | null;
  /** The entry's own equipment list, for the stage's held gear. */
  equipment: readonly string[];
}

/** What a station's card shows on the library's stage, or null: the neutral fallback. */
export function stationDemo(station: Pick<Station, 'libraryId'>): StationDemoPick | null {
  const tags = Object.prototype.hasOwnProperty.call(STATION_LIBRARY_TAGS, station.libraryId) ? STATION_LIBRARY_TAGS[station.libraryId] : null;
  if (!tags) return null;
  const pick = demoFor(tags);
  return pick ? { clip: pick.clip, hold: pick.hold, equipment: tags.equipment } : null;
}
