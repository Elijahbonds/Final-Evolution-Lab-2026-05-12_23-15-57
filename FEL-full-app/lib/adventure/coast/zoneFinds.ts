/**
 * SEA GLASS — open-world pass, phase 7 (lane/open-world-2): gameplay. Something to find between the places.
 *
 * The zone has three quests and four creatures; once they are done there is no reason to walk anywhere, and the far corners
 * (the back grove, Gull Key, the bank past Reef Rock) are never visited. This scatters twenty pieces of sea glass over the
 * whole zone, on every landform: walk over one and it is yours, for good. The page counts them.
 *
 * WHERE EACH LIES: a target per piece (below), then the nearest point to it that a person can WALK to from the Landing
 * (zoneWayfinding's flood fill over the real ground, so none is behind deep water or inside a house), clear of every spot's
 * ring and the decks, and a fair walk from every other piece. Placed by rule, the same every load.
 *
 * STORED like the creature log and the quests: in the Adventure save, ONE story flag, `coast.glass`, a number whose bit `i`
 * is piece `i` (twenty bits; the save keeps any finite number). No schema change, no save version, one flag of the 256.
 *
 * Pure: no Babylon. `coast.seaGlass` ships 0 (nobody has played it).
 */

import type { AdventureSave } from '@/lib/babylon/adventure/contracts';
import {
  DOCK_Z, GULL_KEY, ISLANDS, SANDBANK, SANDBAR, ZONE_MAX_X, ZONE_MAX_Z, ZONE_MIN_Z, arrivalSpawn, deckAt, inZoneAt, mainlandShoreX, surfaceY, zoneGrown,
} from './zoneLayout';
import { ALL_SPOTS, STREET } from './zoneTown';
import { reachableFrom } from './zoneWayfinding';

/** coast.seaGlass: 1 = twenty pieces of sea glass to find across the zone (new, unplayed); 0 = none, as shipped. */
export const COAST_SEA_GLASS = 0;
/** Walk this close to a piece and it is yours (m). [TUNE] */
export const FIND_PICK_M = 1.3;
/** No two pieces lie closer than this (m); none lies closer than this to a spot's ring edge (m). [TUNE] */
export const FIND_APART_M = 14;
export const FIND_OFF_SPOT_M = 2;
export const GLASS_FLAG = 'coast.glass';

export interface Find { id: string; /** bit in the flag */ bit: number; x: number; y: number; z: number; /** where it was meant to lie (for the tests) */ region: string }

type Target = readonly [region: string, x: number, z: number, /** lowest ground it may lie on (m) */ minY: number];
const palm = ISLANDS[0], reef = ISLANDS[1];
const mid = (a: readonly [number, number], b: readonly [number, number], t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** The twenty targets, in bit order. Append only: a piece's bit is its place in this list, and a save remembers bits. */
function targets(): Target[] {
  const sx = (z: number) => mainlandShoreX(z);
  const bar = mid(SANDBAR.from, SANDBAR.to, 0.5), bank = mid(SANDBANK.from, SANDBANK.to, 0.5);
  return [
    // the mainland beach, north to south
    ['beach.north', sx(-170) + 8, -170, 0.2], ['beach.net', sx(-70) + 12, -70, 0.2], ['beach.dock', sx(DOCK_Z - 12) + 5, DOCK_Z - 12, 0.1], ['beach.surf', sx(96) + 6, 96, 0.2],
    ['beach.south', sx(172) + 10, 172, 0.2],
    // the dunes and the back land
    ['dunes.north', sx(-120) + 48, -120, 1], ['grove.north', ZONE_MAX_X - 22, -150, 1], ['grove.east', ZONE_MAX_X - 14, -40, 1], ['grove.south', ZONE_MAX_X - 26, 130, 1],
    // the town
    ['town.end', STREET.x1 + 16, DOCK_Z - 16, 1], ['town.back', STREET.x0 + 36, DOCK_Z + 28, 1],
    // Palm Key
    ['palmkey.top', palm.at[0] + 3, palm.at[1] - 2, 1], ['palmkey.west', palm.at[0] - 26, palm.at[1] + 6, 0.2], ['palmkey.north', palm.at[0] + 4, palm.at[1] - 27, 0.2],
    // the wade to Reef Rock, and Reef Rock
    ['sandbar.mid', bar[0], bar[1], -0.7], ['reefrock.top', reef.at[0] + 2, reef.at[1] + 2, 1], ['reefrock.south', reef.at[0] - 4, reef.at[1] + 17, 0.1],
    // the grown block: the bank and Gull Key (these three fall back onto Reef Rock's shore if the zone is not grown)
    ['sandbank.mid', bank[0], bank[1], -0.8], ['gullkey.top', GULL_KEY.at[0], GULL_KEY.at[1], 0.8], ['gullkey.shore', GULL_KEY.at[0] - 9, GULL_KEY.at[1] + 6, 0.1],
  ];
}

let cache: { grown: boolean; finds: Find[] } | null = null;
/** Every piece, placed. */
export function zoneFinds(): Find[] {
  if (cache && cache.grown === zoneGrown()) return cache.finds;
  const a = arrivalSpawn().pos, reach = reachableFrom(a.x, a.z);
  const out: Find[] = [];
  const fits = (x: number, z: number, minY: number): boolean => {
    if (!inZoneAt(x, z) || deckAt(x, z) || !reach(x, z)) return false;
    if (z < ZONE_MIN_Z + 3 || z > ZONE_MAX_Z - 3 || x > ZONE_MAX_X - 3) return false;   // not on the zone's very edge
    if (surfaceY(x, z) < minY) return false;
    for (const s of ALL_SPOTS) if (Math.hypot(x - s.at[0], z - s.at[1]) < s.radius + FIND_OFF_SPOT_M) return false;
    for (const f of out) if (Math.hypot(x - f.x, z - f.z) < FIND_APART_M) return false;
    return true;
  };
  targets().forEach(([region, tx, tz, minY], bit) => {
    // the target, then rings round it, 2 m at a time out to 60 m: the first point that fits
    let at: [number, number] | null = fits(tx, tz, minY) ? [tx, tz] : null;
    for (let r = 2; !at && r <= 60; r += 2) {
      const n = Math.max(8, Math.round(r * 2));
      for (let k = 0; k < n && !at; k++) { const an = (k / n) * Math.PI * 2, x = tx + Math.cos(an) * r, z = tz + Math.sin(an) * r; if (fits(x, z, minY)) at = [x, z]; }
    }
    if (at) out.push({ id: `glass.${region}`, bit, x: at[0], y: surfaceY(at[0], at[1]), z: at[1], region });
  });
  cache = { grown: zoneGrown(), finds: out };
  return out;
}

// ── the save ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The found bits in a save (0 when the flag is absent or not a whole number in range). */
export function readFound(save: Pick<AdventureSave, 'story'>): number {
  const v = save.story.flags[GLASS_FLAG];
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 2 ** 30 ? v : 0;
}
export const hasFound = (mask: number, bit: number): boolean => Math.floor(mask / 2 ** bit) % 2 === 1;
/** How many of the zone's pieces a mask holds (bits for pieces the zone does not have now are not counted). */
export function foundCount(mask: number, finds: readonly Find[] = zoneFinds()): number {
  let n = 0;
  for (const f of finds) if (hasFound(mask, f.bit)) n++;
  return n;
}
/** The save with piece `bit` found, or null when it already was (or the bit is not a piece). */
export function withFound(save: AdventureSave, bit: number): AdventureSave | null {
  if (!Number.isInteger(bit) || bit < 0 || bit >= 30) return null;
  const mask = readFound(save);
  if (hasFound(mask, bit)) return null;
  return { ...save, story: { ...save.story, flags: { ...save.story.flags, [GLASS_FLAG]: mask + 2 ** bit } } };
}

/** The piece under the player (within FIND_PICK_M) that is not yet found, or null. */
export function findAt(x: number, z: number, mask: number, finds: readonly Find[] = zoneFinds(), pickM = FIND_PICK_M): Find | null {
  for (const f of finds) if (!hasFound(mask, f.bit) && Math.hypot(x - f.x, z - f.z) <= pickM) return f;
  return null;
}

export interface FindsUi { found: number; total: number; /** the last piece picked up this visit (its time), for the page's note */ last: { n: number; at: number } | null }
