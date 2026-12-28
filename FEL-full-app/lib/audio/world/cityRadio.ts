// quality pass 28 (audit Phase 16, world audio) — THE IN-WORLD RADIO, THE MODEL.
//
// WHAT PLAYS. Only the soundtrack the game already plays under every mode: lib/soundtrack's one page-wide player (the house
// playlist, FEL's own six generated songs in public/audio/songs, and the reviewed creator tracks its catalogue serves), chosen by
// its own rules (lib/soundtrack/policy.ts: never on the Quick Screen, never for an age-locked visitor, never on data saver, never
// with the player's soundtrack switch off). The radio picks no song, loads no file, opens no stream and makes no request.
//
// WHY IT IS A LEVEL AND NOT A SOURCE. That player is one chain for the whole app (two <audio> decks → one stage gain → SoundKit's
// music bus). Pointing it at a place in the world would mean either a node in that chain (every page's music through it) or a
// second copy of a song played outside the player's rules. So the radio is a level over it: in the city, with
// `audio.cityRadioOn`, the soundtrack's in-game level is multiplied by how close the nearest radio is (SoundtrackPlayer
// .setWorldGain, exactly 1 when nothing has set it). Close to a radio it is the level it has everywhere today; between radios it
// fades to nothing. It is placed by distance only: there is no left or right (that would need the node).
//
// THE STATIONS are data: how far a set carries and how loud it sits. THE SETS are data too: which walk-ups and rooms have one.
// A set stands only where its place is built (the positions are the city's own walk-up spots, resolved at mount).
//
// Every number is an `assumption:` nobody has heard (docs/FEEL-PANEL.md "quality pass 28").
// Pure: data and arithmetic. No audio, no DOM.
import { MAX_STEP_SEC, slewToward } from './districtAmbience';

export interface RadioStation {
  id: string;
  name: string;
  /** Inside this distance (m) the set is at its full level. */
  fullM: number;
  /** Past this distance (m) it is not heard. */
  reachM: number;
  /** Its level at the set, 0..1 (× the soundtrack's own in-game level). */
  level: number;
}

/** The stations. assumption: a court's speaker carries across the court and a little past; a stall's radio is for the stall. */
export const RADIO_STATIONS: readonly RadioStation[] = Object.freeze([
  { id: 'courtside', name: 'Courtside', fullM: 8, reachM: 42, level: 1 },
  { id: 'corner', name: 'The Corner Set', fullM: 4, reachM: 24, level: 0.8 },
  { id: 'backroom', name: 'The Back Room', fullM: 0, reachM: 0, level: 0.9 },
]);
export const stationById = (id: string): RadioStation | undefined => RADIO_STATIONS.find((s) => s.id === id);

export interface RadioSet {
  /** The walk-up spot it stands at (a city spot id, or one of Venice's courts), or the room it plays in (the room's door id). */
  place: string;
  where: 'spot' | 'room';
  station: string;
}

/**
 * Where a set fits: the outdoor courts (a speaker by the court), the small places people stop at (a radio on the counter), and the
 * rooms where music belongs. Ids are the city's and Venice's own (cityDoors, cityStormside, cityErrands, cityArts, venice/layout).
 * assumption: the list.
 */
export const RADIO_SETS: readonly RadioSet[] = Object.freeze([
  // courts
  { place: 'court.run', where: 'spot', station: 'courtside' },        // Venice, Court 2
  { place: 'court.flight', where: 'spot', station: 'courtside' },     // Venice, Court 3
  { place: 'com.courts', where: 'spot', station: 'courtside' },       // The Commons Courts
  { place: 'com.blossom', where: 'spot', station: 'courtside' },      // Blossom Park Court
  { place: 'sts.firstcourt', where: 'spot', station: 'courtside' },   // Stormside, The First Court
  { place: 'sts.blockcourt', where: 'spot', station: 'courtside' },   // Stormside, The Block Court
  // stalls and small places
  { place: 'sts.cornerstore', where: 'spot', station: 'corner' },     // The Corner Store's door
  { place: 'sts.laundromat', where: 'spot', station: 'corner' },      // The Laundromat
  { place: 'sts.stoop', where: 'spot', station: 'corner' },           // The Stoop
  { place: 'sr.records', where: 'spot', station: 'corner' },          // the record shop's door
  // rooms
  { place: 'sts.cornerstore', where: 'room', station: 'backroom' },
  { place: 'sr.records', where: 'room', station: 'backroom' },
  { place: 'sr.studio', where: 'room', station: 'backroom' },
  { place: 'com.clubhouse', where: 'room', station: 'backroom' },
  { place: 'ven.arcade', where: 'room', station: 'backroom' },
  { place: 'hb.garage', where: 'room', station: 'backroom' },
]);

export interface PlacedRadio { place: string; x: number; z: number; station: RadioStation }
export interface RadioPlan { placed: PlacedRadio[]; rooms: Map<string, RadioStation> }

/** The sets that stand in this city: an outdoor set where its spot is built, a room's set by its door id. */
export function planRadios(spots: ReadonlyArray<{ id: string; at: readonly [number, number] }>, sets: readonly RadioSet[] = RADIO_SETS): RadioPlan {
  const at = new Map(spots.map((s) => [s.id, s.at] as const));
  const placed: PlacedRadio[] = [], rooms = new Map<string, RadioStation>();
  for (const set of sets) {
    const station = stationById(set.station);
    if (!station) continue;
    if (set.where === 'room') { rooms.set(set.place, station); continue; }
    const p = at.get(set.place);
    if (p) placed.push({ place: set.place, x: p[0], z: p[1], station });
  }
  return { placed, rooms };
}

const c01 = (v: number): number => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);
/** A set's share at `d` metres: 1 inside fullM, a smooth fall (no corner at either end) to 0 at reachM. */
export function radioFalloff(d: number, s: Pick<RadioStation, 'fullM' | 'reachM'>): number {
  if (!(s.reachM > s.fullM)) return d <= s.fullM ? 1 : 0;
  const u = c01((d - s.fullM) / (s.reachM - s.fullM));
  return 1 - u * u * (3 - 2 * u);
}

/** Away from every set the soundtrack is at this share. assumption: nothing (the music is the radios'). */
export const RADIO_FAR_K = 0;

/** The radio's level at a place, 0..1: outdoors the loudest set heard here; in a room that room's set, or none. */
export function radioTarget(plan: RadioPlan, x: number, z: number, room: string | null): number {
  if (room !== null) return c01(plan.rooms.get(room)?.level ?? RADIO_FAR_K);
  let best = RADIO_FAR_K;
  for (const r of plan.placed) best = Math.max(best, r.station.level * radioFalloff(Math.hypot(x - r.x, z - r.z), r.station));
  return c01(best);
}

/** Under a greeting line or an event prompt the radio sits at this share. assumption: about 9 dB down. */
export const RADIO_DUCK_K = 0.35;
/** The duck comes in / lets go this fast (share per second). assumption: in under a quarter second, back over about a second. */
export const RADIO_DUCK_IN_PER_SEC = 3;
export const RADIO_DUCK_OUT_PER_SEC = 0.6;
/** The level itself may rise / fall this fast (per second). assumption. */
export const RADIO_RISE_PER_SEC = 0.8;
export const RADIO_FALL_PER_SEC = 0.8;

/** The radio's gain over the soundtrack, over time: the place's level and the duck, each slew-limited. Starts at 0. */
export class RadioLevel {
  private level = 0;
  private duck = 1;
  /** `target` 0..1 (radioTarget), `talking` a line or a prompt is on screen, `volume` the knob. The gain to hand the soundtrack. */
  step(dt: number, target: number, talking: boolean, volume: number): number {
    const t = Math.max(0, Math.min(MAX_STEP_SEC, Number.isFinite(dt) ? dt : 0));
    this.level = c01(slewToward(this.level, c01(target), t, RADIO_RISE_PER_SEC, RADIO_FALL_PER_SEC));
    // the duck's "rise" is letting go
    this.duck = Math.max(RADIO_DUCK_K, Math.min(1, slewToward(this.duck, talking ? RADIO_DUCK_K : 1, t, RADIO_DUCK_OUT_PER_SEC, RADIO_DUCK_IN_PER_SEC)));
    return this.level * this.duck * Math.max(0, Number.isFinite(volume) ? volume : 0);
  }
  now(): { level: number; duck: number } { return { level: this.level, duck: this.duck }; }
}
