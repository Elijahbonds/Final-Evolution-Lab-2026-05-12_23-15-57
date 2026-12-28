/**
 * lib/reputation/places.ts — quality pass 14: the places that can get to know you, as data. Pure.
 *
 * The design doc (docs/DESIGN-REPUTATION-RIVALRIES-HYPE-EVENTS.md §1) keeps one meter PER PLACE. A run does not say where in the
 * city it was played (GameShell knows the mode, not the door), so each mode has ONE home place here.
 * assumption: which place is a mode's home. The ids and names are the city's own (lib/adventure/city: cityPlaces.ts and
 * citySportsLinks.ts; places.test.ts holds the two in step), with the bracketed part of a name left off.
 *
 * This file imports nothing: the city reads reputation, reputation does not read the city.
 */

export interface RepPlace {
  /** The city's own place id. */
  id: string;
  /** The city's own name for it (short form). */
  name: string;
  /** The city district it stands in. */
  district: string;
  /** GameShell mode ids whose runs count here. */
  modes: readonly string[];
}

export const REP_PLACES: readonly RepPlace[] = [
  { id: 'com.courts', name: 'The Commons Courts', district: 'commons', modes: ['hoops1v1', 'hoops3v3'] },
  { id: 'com.blossom', name: 'Blossom Park Court', district: 'commons', modes: ['threePoint', 'dunkContest', 'dunkduel'] },
  { id: 'com.green', name: 'The Pitch-and-Putt', district: 'commons', modes: ['golf'] },
  { id: 'cs.ringhall', name: 'The Ring Hall', district: 'cedar', modes: ['karateVersus', 'karateEndless', 'mixedcombat', 'duel', 'showdown'] },
  { id: 'ven.skate', name: 'The Bowl', district: 'venice', modes: ['skateboarding', 'surfing', 'volleyball', 'sprint'] },
  { id: 'fh.stadium', name: 'Floodlight Stadium', district: 'floodlight', modes: ['football', 'soccer'] },
  { id: 'fh.ballpark', name: 'Hilltop Ballpark', district: 'floodlight', modes: ['baseball', 'derby'] },
  { id: 'fh.clay', name: 'The Clay Courts', district: 'floodlight', modes: ['tennis', 'tiebreak'] },
  { id: 'hp.lift', name: 'The Cable Car', district: 'highpine', modes: ['snowboarding', 'bigAir'] },
  { id: 'hb.circuit', name: 'The Harbor Circuit', district: 'harbor', modes: ['velocityKart', 'freerun', 'aeroAces'] },
  { id: 'sr.cypher', name: 'The Cypher', district: 'soundcheck', modes: ['dance', 'music', 'acting', 'whoSceneIt', 'brainBrawl', 'carnival'] },
  { id: 'dl.gym', name: 'Dawnline Fitness', district: 'dawnline', modes: ['training', 'irl'] },
  // no game is at home here: these two are where a city errand in their district counts
  { id: 'sts.home', name: 'Your Place', district: 'stormside', modes: [] },
  { id: 'xr.square', name: 'Crossroads Court', district: 'crossroads', modes: [] },
];

export const REP_PLACE_IDS: readonly string[] = REP_PLACES.map((p) => p.id);

/** Modes whose finished run is a training session, not a game (no win, no rival). */
export const TRAINING_MODES: readonly string[] = ['training', 'irl'];

export const placeById = (id: string | null | undefined): RepPlace | undefined => (id ? REP_PLACES.find((p) => p.id === id) : undefined);
export const placeForMode = (mode: string | null | undefined): RepPlace | undefined => (mode ? REP_PLACES.find((p) => p.modes.includes(mode)) : undefined);
/** Where an errand in this district counts: the district's errand place, else its first place. */
export function placeForDistrict(district: string | null | undefined): RepPlace | undefined {
  if (!district) return undefined;
  const here = REP_PLACES.filter((p) => p.district === district);
  return here.find((p) => p.modes.length === 0) ?? here[0];
}
