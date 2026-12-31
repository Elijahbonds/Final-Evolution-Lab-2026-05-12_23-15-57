// fel-netd — "Together" (lane/city-c10, WORLD-LOCATIONS-SPEC §6 phase 10, §4e Stages B and C): the shared rules of the party's
// city presence and its made-game room. ADDITIVE: nothing here changes a party1/party2/bracket1 message.
//
// IMPORT-FREE ON PURPOSE (as partyRules.ts): the app imports this file to build the frames it sends and to read the frames it gets,
// and netd's own ESM build would need `.js` extensions webpack does not map back. The one number it shares with the city's layout
// (the clamp box) is pinned by a test instead (tests/city-presence/netd-together.test.ts).
//
// What the server enforces (together.ts, on the party's own room: the same members, blocks, age rules and rate buckets):
//   p_city    a member's place in /play/city: x, z, facing, what they are doing, and (adults only) their chosen look's colours.
//             Clamped to the city's box and rounded; anything else in the frame is dropped. Relayed to the party members who are in
//             the city too and have not blocked them (nor been blocked). Rate-limited per member; over the limit a frame is dropped
//             quietly (no error frame: a page sends at most 10 a second). NOTHING IS KEPT: only "is in the city" (a flag), never a
//             position, a path or a look. A teen's look is never relayed (TEEN_DEVICE_LOOK_EVERYWHERE: friends see the default look).
//   p_watch   "Watch": the party's game in play (the room netd handed out with Start together), as a receive-only seat (a `w…` peer:
//             lib/net/seats.ts isWatcherPeer). None while no game is in play.
//   p_made    a made game's room for the party (§4e Stage B): the StudioModeDef id and version every peer loads, its netd match room
//             and who is in it. In memory only, like a Start together; one at a time per party.

/** What a build with these speaks (appended to PARTY_FEATURES): `city1` presence and Watch, `made1` the made-game room. */
export const TOGETHER_FEATURES: readonly string[] = ['city1', 'made1'];

/** The box a city position is clamped to (m): Lanternside's grid (cityLayout CITY_RECT: x −160…1184, z −448…640) and Venice's park,
 *  with a margin. Pinned to the layout by a test. */
export const CITY_CLAMP = { minX: -260, maxX: 1290, minZ: -560, maxZ: 750 } as const;

/** What a member is doing, as their figure shows it. */
export const CITY_ACTS = ['idle', 'walk', 'run', 'bike', 'board'] as const;
export type CityAct = (typeof CITY_ACTS)[number];

/** lane/travel (friends in the air): how a member is off the ground, with their height. ADDITIVE: `act` stays what an older build can show. */
export const AIR_WAYS = ['fly', 'plane', 'partner'] as const;
export type AirWay = (typeof AIR_WAYS)[number];
/** The highest a member can be said to be (m): the flight's own ceiling is 120. */
export const AIR_TOP = 130;

/** A look's colours (the hero's own palette: lib/babylon/core/playerIdentity palette and face). Hex only. */
export const LOOK_KEYS = ['skin', 'hair', 'top', 'bottom', 'shoes'] as const;
export type LookKey = (typeof LOOK_KEYS)[number];
export type CityLook = Partial<Record<LookKey, string>>;

/** One member's place, as relayed. */
export interface CityPlace { x: number; z: number; yaw: number; act: CityAct; look?: CityLook; /** off the ground: how, and how high (m). Both or neither */ air?: AirWay; y?: number }

/** How long after Start together's countdown a game can still be watched (ms): a party game is minutes long. [TUNE] */
export const WATCH_MAX_MS = 30 * 60_000;
/** A made game's room seats at most this many (netd's room of six). */
export const MADE_MAX = 6;

const HEX = /^#[0-9a-fA-F]{6}$/;
const round = (v: number, per: number): number => Math.round(v * per) / per;   // `per` steps a unit: 20 = 5 cm, 100 = 0.01
const clampN = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : null);

/** The look's colours, checked: hex strings under the five keys only; anything else is dropped. Null when none is left. */
export function cleanLook(raw: unknown): CityLook | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const out: CityLook = {};
  for (const k of LOOK_KEYS) if (typeof o[k] === 'string' && HEX.test(o[k] as string)) out[k] = (o[k] as string).toLowerCase();
  return Object.keys(out).length ? out : null;
}

/**
 * A p_city frame's place, cleaned: x and z clamped to CITY_CLAMP and rounded to 5 cm, the facing wrapped to (−π, π] and rounded to
 * 0.01 rad, `act` one of CITY_ACTS (else idle), the look only when `lookAllowed` (an adult's ticket) and well formed. Null when x or
 * z is missing or not a number. `air` (one of AIR_WAYS) and `y` (0 to AIR_TOP, 5 cm) come together or not at all.
 */
export function cleanPlace(msg: Record<string, unknown>, lookAllowed: boolean): CityPlace | null {
  const x = clampN(msg.x, CITY_CLAMP.minX, CITY_CLAMP.maxX), z = clampN(msg.z, CITY_CLAMP.minZ, CITY_CLAMP.maxZ);
  if (x === null || z === null) return null;
  let yaw = typeof msg.yaw === 'number' && Number.isFinite(msg.yaw) ? msg.yaw % (Math.PI * 2) : 0;
  if (yaw > Math.PI) yaw -= Math.PI * 2;
  if (yaw <= -Math.PI) yaw += Math.PI * 2;
  const act = (CITY_ACTS as readonly string[]).includes(msg.act as string) ? (msg.act as CityAct) : 'idle';
  const place: CityPlace = { x: round(x, 20), z: round(z, 20), yaw: round(yaw, 100), act };
  const y = clampN(msg.y, 0, AIR_TOP);
  if (y !== null && (AIR_WAYS as readonly string[]).includes(msg.air as string)) { place.air = msg.air as AirWay; place.y = round(y, 20); }
  const look = lookAllowed ? cleanLook(msg.look) : null;
  if (look) place.look = look;
  return place;
}

/** lane/homes-cities (p_home): a home as one short line (the app's lib/homes/homeCode.ts): letters, digits, `-`, `_` and dots only, so no words travel. */
export const HOME_LINE_MAX = 8000;
export const cleanHomeLine = (v: unknown): string | null => (typeof v === 'string' && v.length <= HOME_LINE_MAX && /^h\d(\.[A-Za-z0-9_-]*){4}$/.test(v) ? v : null);

/** A made game's StudioModeDef id (lib/nexus-studio/modeDef.ts ID) and version (a positive whole number), or null. */
export function cleanMadeRef(msg: Record<string, unknown>): { def: string; ver: number } | null {
  const def = typeof msg.def === 'string' && /^[A-Za-z0-9_:-]{1,64}$/.test(msg.def) ? msg.def : null;
  const ver = typeof msg.ver === 'number' && Number.isInteger(msg.ver) && msg.ver >= 1 && msg.ver <= 9999 ? msg.ver : null;
  return def && ver ? { def, ver } : null;
}
