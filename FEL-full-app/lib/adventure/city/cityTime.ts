/**
 * LANTERNSIDE, PHASE 9 "LIFE II" — the clock, the day parts' light, the daily routines and the weather (lane/city-c9;
 * docs/WORLD-LOCATIONS-SPEC.md §4b items 2, 3 and 8, §6 phase 9). Pure: no Babylon. cityTimeView.ts draws it through env-weather.
 *
 *   the clock    the player's own clock (city-c8's rule: nothing is scarce, timed or paid by the hour, and nothing rewards a
 *                late-night window). `?daypart=` (city-c8's preview) now sets the light too; `?hour=<0..24>` previews an hour.
 *   the light    env-weather's time-of-day looks (`lib/envWeather/plan.ts` TIME_LOOK: morning, golden, dusk), never forked: the day
 *                is keyed by the hour and eased between keys; midday is today's signed-off light exactly (IDENTITY: nothing is
 *                written); night is dusk with a darker sky on top. The sun never moves (env-bake's maps and the phone's cached
 *                shadow stay valid): it is a tint over the bake, as env-weather's own hours are.
 *   routines     §4b item 3: each day part's light, optional loops (each opens an existing place's door), and where the regulars
 *                stand for them (city-c8's stands and caps, never raised: PHONE_PER_STAND 3, PHONE_MAX_PEOPLE 6).
 *   weather      the city's own pick (`city.weather`, or `?weather=` for one load) through env-weather (the city is Venice's
 *                world grown round, so it is Venice's sky, areas and rain sheet), and the drained Block Court's rain that never
 *                stops (§3.3's card; city-c7 left it): a local sky round the court while Stormside is built and the court drained.
 *
 * Every number here is a first-cut look or layout size ([TUNE], `assumption:`), not a tuned feel number.
 */

import { feel } from '@/lib/feel-panel/feel';
import { IDENTITY, TIME_LOOK, addTint, composeLook, pickOf, WEATHER_PICKS, type Look, type Sky, type WeatherPick } from '@/lib/envWeather/plan';
import { DAY_PARTS, dayPartAt, type DayPart, type LifeStand } from './cityLifePeople';
import { BLOCK_COURT } from './cityStormside';

// ── the knobs (lib/feel-panel/knobs.ts, group "City · life II"; each 0 = today's city exactly; city.vehicles and city.lifeSpots
//    ship 1, measured inside the `city` phone row both ways up at every spot they draw; the clock and the weather ship 0: looks for the owner's eye) ─────────────────────────────────
/** city.lifeTime: 1 = the city's clock drives the light and the sky by the day part, the regulars keep their daily routines (more
 *  stands, the same caps), and the place line shows the clock with "Today in the city". */
export const CITY_LIFE_TIME = 1;
/** city.weather: the city's weather — 0 clear (today) · 1 overcast · 2 rain · 3 storm · 4 changing (env-weather's 12-minute day). */
export const CITY_WEATHER = 4;
/** city.vehicles: 1 = bike racks at the stops, the bike (about twice the run) and the board (lib/board's skate pace). */
export const CITY_VEHICLES = 1;
/** city.lifeSpots: 1 = the Photo Booth (beside Evolution Hall) and the Mailbox (at Your Place); the Laundromat follows Stormside. */
export const CITY_LIFE_SPOTS = 1;

export const cityLifeTimeOn = (): boolean => feel('city.lifeTime', CITY_LIFE_TIME) >= 0.5;
export const cityWeatherPick = (search?: string): WeatherPick => weatherPreview(search) ?? pickOf(feel('city.weather', CITY_WEATHER));
export const cityVehiclesOn = (): boolean => feel('city.vehicles', CITY_VEHICLES) >= 0.5;
export const cityLifeSpotsOn = (): boolean => feel('city.lifeSpots', CITY_LIFE_SPOTS) >= 0.5;

/** `?weather=<clear|overcast|rain|storm|changing>` for one load (a preview, the evidence frames), else null. */
export function weatherPreview(search?: string): WeatherPick | null {
  try {
    const s = search ?? (typeof window !== 'undefined' ? window.location.search : '');
    const q = new URLSearchParams(s).get('weather');
    return q && (WEATHER_PICKS as readonly string[]).includes(q) ? (q as WeatherPick) : null;
  } catch { return null; }
}

// ── the clock ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** The hour a `?daypart=` preview stands at (the middle of the part's light). */
export const PART_HOUR: Readonly<Record<DayPart, number>> = { morning: 8, midday: 13, evening: 19, night: 23 };

/** The city's hour now (0 ≤ h < 24, fractional): `?hour=`, else `?daypart=`'s hour, else the player's own clock. */
export function cityHour(search: string, now: Date): number {
  try {
    const q = new URLSearchParams(search);
    const h = q.get('hour');
    if (h !== null && h !== '' && Number.isFinite(Number(h))) return ((Number(h) % 24) + 24) % 24;
    const p = q.get('daypart');
    if (p && (DAY_PARTS as readonly string[]).includes(p)) return PART_HOUR[p as DayPart];
  } catch { /* no preview */ }
  return now.getHours() + now.getMinutes() / 60;
}
/** The day part at the city's hour (city-c8's parts and boundaries). */
export const cityPart = (hour: number): DayPart => dayPartAt(hour);

/** The clock in words for the place line ("7:40 pm"). */
export function clockLabel(hour: number): string {
  const h = Math.floor(hour) % 24, m = Math.floor((hour - Math.floor(hour)) * 60 + 1e-6);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
export const PART_NAME: Readonly<Record<DayPart, string>> = { morning: 'Morning', midday: 'Midday', evening: 'Evening', night: 'Night' };

// ── the light by the hour ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** [look] `assumption:` night is env-weather's dusk with a darker, cooler sky on top (the lamps' and windows' own glow carries it).
 *  lane/city-finish (2026-12-17, TUNED for a phone: city-c9's cut read near black there, the Commons' ground at luma ~40 clear and
 *  ~24 in rain, under a haze brighter than the ground). The lights stay below dusk's (sun, sky), so night is still the darker hour;
 *  the moonlight is a little stronger (sun ×0.55 → ×0.8, sky and reflections ×0.72 → ×0.95), the grade lifts it back (exposure
 *  −6 → +10: −10 in all, dusk's −20 plus this) under a bluer tint (hue 235 → 225, density 10 → 20), and the haze is today's own again
 *  (fog ×1.1 → ×0.77: ×1.0 in all, so the far city's edge stays hidden as by day) instead of a bright band over a dark street. */
export const NIGHT_OVER_DUSK: Look = Object.freeze({ sunK: 0.8, hemiK: 0.95, envK: 0.95, hue: 225, density: 20, exposure: 10, midSat: -8, fogK: 0.77, skyK: 0.6, skyGrey: 0.1 });
export const NIGHT_LOOK: Look = Object.freeze(composeLook(TIME_LOOK.dusk, NIGHT_OVER_DUSK));

/** [look] The day's keys (hour → look), eased between: dawn, morning, today's light from late morning to late afternoon (IDENTITY:
 *  midday draws exactly today's city), golden hour, dusk, night. `assumption:` first cuts for the owner's eye. */
export const LIGHT_KEYS: ReadonlyArray<{ h: number; look: Look }> = Object.freeze([
  { h: 0, look: NIGHT_LOOK },
  { h: 4.5, look: NIGHT_LOOK },
  { h: 6.5, look: TIME_LOOK.morning },
  { h: 9.5, look: TIME_LOOK.morning },
  { h: 11.5, look: IDENTITY },
  { h: 16, look: IDENTITY },
  { h: 18, look: TIME_LOOK.golden },
  { h: 20, look: TIME_LOOK.dusk },
  { h: 21.5, look: NIGHT_LOOK },
  { h: 24, look: NIGHT_LOOK },
]);

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Pure: a look part way from `a` to `b` (factors and grade eased; the tints added on the hue wheel by their weights). */
export function mixLook(a: Look, b: Look, t: number): Look {
  const u = Math.max(0, Math.min(1, t));
  if (u <= 0) return a;
  if (u >= 1) return b;
  const tint = addTint(a.hue, a.density * (1 - u), b.hue, b.density * u);
  return {
    sunK: lerp(a.sunK, b.sunK, u), hemiK: lerp(a.hemiK, b.hemiK, u), envK: lerp(a.envK, b.envK, u), skyK: lerp(a.skyK, b.skyK, u),
    fogK: lerp(a.fogK, b.fogK, u), hue: tint.hue, density: tint.density, exposure: lerp(a.exposure, b.exposure, u),
    midSat: lerp(a.midSat, b.midSat, u), skyGrey: lerp(a.skyGrey, b.skyGrey, u),
  };
}
/** Pure: the city's light at an hour. */
export function lightAt(hour: number): Look {
  const h = ((hour % 24) + 24) % 24;
  for (let i = 1; i < LIGHT_KEYS.length; i++) {
    const a = LIGHT_KEYS[i - 1], b = LIGHT_KEYS[i];
    if (h <= b.h) { if (a.look === b.look) return a.look; const t = (h - a.h) / Math.max(1e-6, b.h - a.h); return mixLook(a.look, b.look, t * t * (3 - 2 * t)); }   // a held key is that look exactly
  }
  return NIGHT_LOOK;
}

/** [look] 2026-12-30, for a phone: clouds take four fifths of the sun, and at dusk and night that left the ground near black (pictured at the
 *  Commons, Crossroads and Stormside, 11 pm in rain). In the dark a clouded sky gives part of it back: this look at full cloud and full dark.
 *  By day nothing changes, and a clear night is the night it was. */
export const CLOUDED_NIGHT_LIFT: Look = Object.freeze({ ...IDENTITY, sunK: 2.6, hemiK: 1.3, envK: 1.45, exposure: 16, fogK: 0.75 });
/** Pure: how dark the hour is, 0 by day to 1 from dusk (20:00) to 5:00. */
export function darkAt(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  return h >= 20 || h <= 5 ? 1 : h >= 18 ? (h - 18) / 2 : h <= 6.5 ? (6.5 - h) / 1.5 : 0;
}
/** Pure: the city's light at an hour under a sky. */
export function lightUnder(hour: number, sky: Pick<Sky, 'cover'>): Look {
  const L = lightAt(hour), k = darkAt(hour) * Math.max(0, Math.min(1, sky.cover));
  return k <= 0 ? L : composeLook(L, mixLook(IDENTITY, CLOUDED_NIGHT_LIFT, k));
}

// ── the daily routines (§4b item 3) ─────────────────────────────────────────────────────────────────────────────────────
/** One routine: what to do, and the place whose door opens it (the stop you travel to). Nothing is scarce or timed against you. */
export interface Routine { place: string; stop: string; line: string }
/** [TUNE] §4b item 3's loops, each at a place the city has built (a place still dark keeps its arch; the card says so). Venice's Court 2
 *  stays Venice's (its park is untouched), so the evening's run is the Commons Courts'. */
export const ROUTINES: Readonly<Record<DayPart, readonly Routine[]>> = {
  morning: [
    { place: 'dl.drillcourt', stop: 'dawnline', line: "Today's drill at the Drill Court" },
    { place: 'com.trail', stop: 'commons', line: 'A lap of the Fitness Trail' },
    { place: 'mk.fuel', stop: 'market', line: 'Breakfast at the Fuel Counter' },
  ],
  midday: [
    { place: 'com.courts', stop: 'commons', line: 'Pickup at the Commons Courts' },
    { place: 'mk.hall', stop: 'market', line: 'Lunch at the Market Hall' },
  ],
  evening: [
    { place: 'com.courts', stop: 'commons', line: 'The evening run at the Commons Courts' },
    { place: 'sts.blockcourt', stop: 'stormside', line: 'The stand fills at the Block Court' },
  ],
  night: [
    { place: 'com.bandshell', stop: 'commons', line: 'A show at the Bandshell' },
    { place: 'mk.latebowl', stop: 'market', line: 'Noodles at the Late Bowl' },
    { place: 'sts.home', stop: 'stormside', line: 'Home to Your Place' },
  ],
};
/** The routines a city shows (a Stormside place only while Stormside is built). */
export const routinesFor = (part: DayPart, stormside: boolean): Routine[] => ROUTINES[part].filter((r) => stormside || !r.place.startsWith('sts.') || r.place === 'sts.home');

/** A routine's stand: where its regulars wait, beside (never on) the place's ring, facing the door. */
export interface RoutineSpot { id: string; place: string; ring: readonly [number, number]; face: readonly [number, number] }
/** Lay a short standing row 3.5 m to one side of a ring, a step back toward the street, facing the door. [TUNE] */
export function routineStand(s: RoutineSpot, max: number): LifeStand {
  const [rx, rz] = s.ring, [fx, fz] = s.face;
  const dx = fx - rx, dz = fz - rz, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;   // toward the door
  const sx = -uz, sz = ux;                                                                     // along the street face
  const cx = rx + sx * 5.5 - ux * 1.5, cz = rz + sz * 5.5 - uz * 1.5;
  const yaw = Math.atan2(ux, uz);
  return { id: s.id, door: s.place, a: [cx - sx * 1.6, 0, cz - sz * 1.6], b: [cx + sx * 1.6, 0, cz + sz * 1.6], yaw, posture: 'standing', focus: [fx, 1.2, fz], max };
}
/** [TUNE] How many regulars wait at each routine's place, per day part (none outside its own part). */
export const ROUTINE_COUNTS: Readonly<Record<string, Readonly<Record<DayPart, number>>>> = {
  'dl.drillcourt': { morning: 4, midday: 1, evening: 0, night: 0 },
  'com.trail': { morning: 3, midday: 0, evening: 0, night: 0 },
  'mk.fuel': { morning: 3, midday: 1, evening: 0, night: 0 },
  'mk.hall': { morning: 0, midday: 4, evening: 2, night: 0 },
  'mk.latebowl': { morning: 0, midday: 0, evening: 1, night: 3 },
  'com.bandshell': { morning: 0, midday: 0, evening: 2, night: 4 },
  'sts.blockcourt': { morning: 0, midday: 1, evening: 4, night: 0 },
};
/** A routine stand holds at most this many (a desktop; a phone takes city-c8's PHONE_PER_STAND). */
export const ROUTINE_MAX = 4;

/** The routine stands for the places a city has (pure; the stand ids are `routine.<place>`). */
export function routineStands(spots: readonly RoutineSpot[]): { stands: LifeStand[]; counts: Record<string, Record<DayPart, number>> } {
  const stands: LifeStand[] = [], counts: Record<string, Record<DayPart, number>> = {};
  for (const s of spots) {
    const c = ROUTINE_COUNTS[s.place];
    if (!c) continue;
    const st = routineStand({ ...s, id: `routine.${s.place}` }, ROUTINE_MAX);
    stands.push(st);
    counts[st.id] = { ...c };
  }
  return { stands, counts };
}

// ── the Block Court's rain (drained: "rain that never stops", §3.3) ────────────────────────────────────────────────────────
/** [look] Full rain within `near` of the court's middle, none past `far` (m). `assumption:` env-weather's steady "rain". */
export const BLOCK_RAIN = Object.freeze({ x: BLOCK_COURT.cx, z: BLOCK_COURT.cz, near: 30, far: 75, sky: Object.freeze({ cover: 1, rain: 0.6, storm: 0 }) as Sky });
/** Pure: the Block Court's local sky at (x, z), or null out of its reach. */
export function blockCourtSky(x: number, z: number): Sky | null {
  const d = Math.hypot(x - BLOCK_RAIN.x, z - BLOCK_RAIN.z);
  if (d >= BLOCK_RAIN.far) return null;
  const t = Math.max(0, Math.min(1, (BLOCK_RAIN.far - d) / (BLOCK_RAIN.far - BLOCK_RAIN.near)));
  const w = t * t * (3 - 2 * t);
  return { cover: BLOCK_RAIN.sky.cover * w, rain: BLOCK_RAIN.sky.rain * w, storm: 0 };
}
