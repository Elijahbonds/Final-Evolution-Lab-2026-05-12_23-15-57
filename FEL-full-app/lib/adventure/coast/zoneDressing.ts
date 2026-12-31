/**
 * THE COAST'S RICHER GROUND — open-world pass, phase 4 (lane/open-world-2): environments.
 *
 * Phase A dressed the zone with one palm every 13 m and painted the ground by height alone: every beach is the same beach.
 * This adds, behind ONE knob (`coast.richGround`, ships 0 = the zone as shipped):
 *
 *   the ground's colour   (no triangles: the terrain's vertex colours, zoneView) — the sand and the grass vary across the
 *                         land, a tide line where the wet sand ends, worn paths between the places the quests send you, the
 *                         sandbar's and the sandbank's crests paler through the water so the wading line reads, and dark reef
 *                         patches in the shallows round Reef Rock.
 *   more dressing         from the SAME seven Kenney models the zone already loads (no new file, no new texture; a model
 *                         may be drawn from a place it was not before: a draw or two). Mostly bushes and rocks, 60 to 80
 *                         triangles each (a palm is 190): undergrowth behind the dunes, a grove on the back land, scree
 *                         round Reef Rock, brush on Gull Key, and tall marker rocks down both wading lines (drawn in the
 *                         LOD ring: you see the way from afar).
 *
 * Everything keeps clear of the decks, the town, the street, every spot and every creature's home. Props are not solid
 * (zoneWorld stands on the terrain), so nothing here can block a walk.
 *
 * Pure: no Babylon. zoneLayout's `zoneProps()` is untouched, so the phone budget guard (scripts/coast-zone-budget-tests.ts)
 * still measures the shipped zone; this file's own cost is measured in zoneDressing.test.ts.
 */

import { onCoastPlot } from './coastPlotOn';   // lane/homes-cities
import {
  BRIDGE_Z, DECKS, DOCK_Z, GULL_KEY, ISLANDS, SANDBANK, SANDBAR, ZONE_MAX_X, ZONE_MAX_Z, ZONE_MIN_Z, deckAt, hash01, inZoneAt, islandShoreR,
  mainlandShoreX, pieceAt, pieceKey, terrainY, zoneGrown, zoneIslands, zoneProps, type Island, type PropPlace,
} from './zoneLayout';
import { ALL_SPOTS, HOUSES, MARKET, STREET } from './zoneTown';
import { ZONE_CREATURES } from './zoneCreatures';

/** coast.richGround: 1 = the richer ground colour and the extra dressing (new, unseen); 0 = the zone as shipped. */
export const COAST_RICH_GROUND = 1;

// ── where dressing may stand ─────────────────────────────────────────────────────────────────────────────────────────

/** Margins (m): how far dressing keeps from a wall, a spot's ring, a creature's home. [TUNE] */
export const CLEAR = { house: 2.5, spot: 2.5, home: 3, street: 1.5, deck: 5 } as const;

/** May a prop stand at (x, z)? Not on or beside a deck, in town, on the street, in a spot's ring or on a creature's home. */
export function dressingClear(x: number, z: number): boolean {
  if (!inZoneAt(x, z) || onCoastPlot(x, z, 1)) return false;
  if (deckAt(x, z) || Math.abs(z - DOCK_Z) < CLEAR.deck || Math.abs(z - BRIDGE_Z) < CLEAR.deck - 1) return false;
  for (const h of HOUSES) if (x > h.minX - CLEAR.house && x < h.maxX + CLEAR.house && z > h.minZ - CLEAR.house && z < h.maxZ + CLEAR.house) return false;
  if (Math.abs(x - MARKET.x) < MARKET.halfWidth + CLEAR.house && z > MARKET.z - 4 && z < MARKET.z + 8) return false;   // the wall, the awnings, the stalls
  if (x > STREET.x0 - 2 && x < STREET.x1 + 2 && Math.abs(z - STREET.z) < STREET.halfWidth + CLEAR.street) return false;
  for (const s of ALL_SPOTS) if (Math.hypot(x - s.at[0], z - s.at[1]) < s.radius + CLEAR.spot) return false;
  for (const c of ZONE_CREATURES) if (Math.hypot(x - c.home[0], z - c.home[1]) < CLEAR.home) return false;
  return true;
}

// ── the paths ────────────────────────────────────────────────────────────────────────────────────────────────────────

export type Pt = readonly [x: number, z: number];
const bridge = DECKS[1], palm = ISLANDS[0], reefIsl = ISLANDS[1];
const spot = (id: string): Pt => { const s = ALL_SPOTS.find((x) => x.id === id)!; return s.at; };

/** The worn ways between the places: drawn as paler, packed sand on dry land (the water covers the rest). */
export function zonePaths(): Pt[][] {
  const out: Pt[][] = [
    // the beach: the surf break, the dock's landing, the bridge's landing, the beach net
    [spot('surf.break'), [mainlandShoreX(DOCK_Z) + 10, DOCK_Z + 6], [mainlandShoreX(DOCK_Z) + 10, DOCK_Z - 6], [bridge.maxX - 2, BRIDGE_Z + 3], spot('volley.net')],
    // Palm Key: off the bridge, over the hill, to the tee and down to the sandbar
    [[bridge.minX + 1, BRIDGE_Z], [palm.at[0], palm.at[1]], spot('golf.tee')],
    [[palm.at[0], palm.at[1]], SANDBAR.from],
    // Reef Rock: up from the sandbar, and across to the sandbank
    [SANDBAR.to, [reefIsl.at[0], reefIsl.at[1]], SANDBANK.from],
  ];
  if (zoneGrown()) out.push([SANDBANK.to, [GULL_KEY.at[0], GULL_KEY.at[1]]]);
  return out;
}

function segDist(x: number, z: number, a: Pt, b: Pt): number {
  const vx = b[0] - a[0], vz = b[1] - a[1], l2 = vx * vx + vz * vz;
  const t = l2 > 0 ? Math.min(1, Math.max(0, ((x - a[0]) * vx + (z - a[1]) * vz) / l2)) : 0;
  return Math.hypot(x - (a[0] + vx * t), z - (a[1] + vz * t));
}
let pathsCache: { grown: boolean; paths: Pt[][] } | null = null;
/** Metres from (x, z) to the nearest path. */
export function pathDist(x: number, z: number): number {
  if (!pathsCache || pathsCache.grown !== zoneGrown()) pathsCache = { grown: zoneGrown(), paths: zonePaths() };
  let d = Infinity;
  for (const p of pathsCache.paths) for (let i = 0; i + 1 < p.length; i++) d = Math.min(d, segDist(x, z, p[i], p[i + 1]));
  return d;
}
/** Metres from (x, z) to the nearer wading line's centre (the sandbar; the sandbank while the zone is grown). */
export function wadeDist(x: number, z: number): number {
  const a = segDist(x, z, SANDBAR.from, SANDBAR.to);
  return zoneGrown() ? Math.min(a, segDist(x, z, SANDBANK.from, SANDBANK.to)) : a;
}

// ── the ground's colour ──────────────────────────────────────────────────────────────────────────────────────────────

/** Look numbers, all [TUNE] and all unseen: the owner's eye is the judge. */
export const GROUND_LOOK = {
  /** how much the sand and the grass vary across the land (± a share of brightness) */
  vary: 0.07,
  /** the tide line: the wet band's top (m), how dark the band is, how pale the wrack line above it */
  tideY: 0.35, tideDark: 0.1, wrackPale: 0.06,
  /** a path: its half-width (m), its soft edge (m), how far it pulls the ground to packed sand */
  pathHalf: 1.6, pathEdge: 1.8, pathMix: 0.55,
  /** the wading lines: how far the crest is lifted toward pale sand through the water */
  wadeMix: 0.35,
  /** reef patches: how dark, and how far out from Reef Rock's shore they reach (m) */
  reefDark: 0.22, reefReach: 34,
} as const;
const PACKED = { r: 0.93, g: 0.86, b: 0.7 }, PALE = { r: 0.95, g: 0.9, b: 0.74 }, DRY_GRASS = { r: 0.62, g: 0.7, b: 0.34 };

/** A smooth, fixed field in [−1, 1] (no generator: the same ground every load). */
export function groundNoise(x: number, z: number): number {
  return (Math.sin(x / 9.3 + Math.sin(z / 7.1) * 1.3) * Math.sin(z / 11.7 + Math.sin(x / 5.9) * 0.9) + 0.5 * Math.sin(x / 3.7 + z / 4.3)) / 1.5;
}
const mix = (c: { r: number; g: number; b: number }, to: { r: number; g: number; b: number }, t: number): void => {
  c.r += (to.r - c.r) * t; c.g += (to.g - c.g) * t; c.b += (to.b - c.b) * t;
};
const soft = (e0: number, e1: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

/**
 * The richer colour, laid over the shipped one (`c`, changed in place and returned). `fine` = a 2 m mesh: the narrow things
 * (the tide line, the paths) are only painted there; an 8 m mesh would catch them as a row of dots.
 */
export function enrichGround<T extends { r: number; g: number; b: number }>(c: T, y: number, x: number, z: number, fine: boolean): T {
  const L = GROUND_LOOK, n = groundNoise(x, z);
  if (y >= L.tideY) {
    // the land: the sand and the grass vary; the high grass has dry patches
    const k = 1 + L.vary * n;
    c.r *= k; c.g *= k; c.b *= k;
    if (y > 2.2 && n > 0.25) mix(c, DRY_GRASS, Math.min(0.45, (n - 0.25) * 0.9));
  }
  if (fine) {
    // the tide line: the wet band darker toward its top, a pale line of wrack just above it
    if (y > 0 && y < L.tideY) { const k = 1 - L.tideDark * soft(0, L.tideY, y); c.r *= k; c.g *= k; c.b *= k; }
    else if (y >= L.tideY && y < L.tideY + 0.14) mix(c, PALE, L.wrackPale * 4 * (0.5 + 0.5 * n));
    if (y >= L.tideY) {
      const t = 1 - soft(L.pathHalf, L.pathHalf + L.pathEdge, pathDist(x, z));
      if (t > 0) mix(c, PACKED, L.pathMix * t);
    }
  }
  if (y < -0.2) {
    // through the water: the wading lines paler on their crests; reef patches round Reef Rock
    if (y > -1.4) { const t = 1 - soft(SANDBAR.halfFlat - 1, SANDBAR.halfFlat + 3, wadeDist(x, z)); if (t > 0) mix(c, PALE, L.wadeMix * t); }
    const dx = x - reefIsl.at[0], dz = z - reefIsl.at[1], out = Math.hypot(dx, dz) - islandShoreR(reefIsl, dx, dz);
    if (out > 2 && out < L.reefReach && y > -5 && wadeDist(x, z) > SANDBAR.halfFlat + 3) {
      const patch = soft(0.15, 0.55, groundNoise(x * 1.9 + 40, z * 1.9 - 17));
      const k = 1 - L.reefDark * patch * (1 - soft(L.reefReach - 10, L.reefReach, out));
      c.r *= k; c.g *= k * 1.02; c.b *= k;
    }
  }
  c.r = Math.min(1, Math.max(0, c.r)); c.g = Math.min(1, Math.max(0, c.g)); c.b = Math.min(1, Math.max(0, c.b));
  return c;
}

// ── the extra dressing ───────────────────────────────────────────────────────────────────────────────────────────────

/** No extra prop stands closer than this to a shipped prop, or to another extra one (m). [TUNE] */
export const APART = { shipped: 2.5, own: 1.8 } as const;
/** How far apart the marker rocks stand down a wading line (m), and how far off its centre. [TUNE] */
export const MARKER = { everyM: 18, offM: 7.5, scale: 2.6 } as const;

let richCache: { grown: boolean; props: PropPlace[] } | null = null;
/** The extra props (the same seven models), each on the terrain under it and tagged with its piece. */
export function richProps(): PropPlace[] {
  if (richCache && richCache.grown === zoneGrown()) return richCache.props;
  const out: PropPlace[] = [];
  const shipped = zoneProps();
  /** `lo`/`hi`: the terrain heights this prop may stand at (a palm is not planted in the wet sand). */
  const put = (model: string, x: number, z: number, yaw: number, scale: number, lo: number, hi = Infinity): void => {
    if (!dressingClear(x, z)) return;
    const y = terrainY(x, z);
    if (y < lo || y > hi) return;
    for (const q of shipped) if (Math.abs(q.x - x) < APART.shipped && Math.hypot(q.x - x, q.z - z) < APART.shipped) return;
    for (const q of out) if (Math.abs(q.x - x) < APART.own && Math.hypot(q.x - x, q.z - z) < APART.own) return;
    const [i, j] = pieceAt(x, z);
    out.push({ model, x, y, z, yaw, scale, piece: pieceKey(i, j) });
  };
  const S = 400;   // this file's own hash stream, clear of zoneLayout's

  // the mainland: undergrowth behind the dune palms, brush on the grass, pebbles on the wet sand, a grove on the back land
  for (let z = ZONE_MIN_Z + 6, k = 0; z < ZONE_MAX_Z - 6; z += 9, k++) {
    const sx = mainlandShoreX(z);
    if (k % 3 === 1) put('palmShort', sx + 36 + hash01(k, 1, S) * 12, z + (hash01(k, 2, S) - 0.5) * 7, hash01(k, 3, S) * 6.28, 3.2 + hash01(k, 4, S) * 1.2, 1.6);
    put('bush', sx + 44 + hash01(k, 5, S) * 22, z + (hash01(k, 6, S) - 0.5) * 8, hash01(k, 7, S) * 6.28, 3.2 + hash01(k, 8, S) * 1.6, 2.2);
    if (k % 2 === 1) put('bush', sx + 74 + hash01(k, 9, S) * 30, z + (hash01(k, 10, S) - 0.5) * 8, hash01(k, 11, S) * 6.28, 4 + hash01(k, 12, S) * 2, 2.6);
    if (k % 3 === 0) put(hash01(k, 13, S) < 0.5 ? 'rockA' : 'rockC', sx + 1 + hash01(k, 14, S) * 5, z + (hash01(k, 15, S) - 0.5) * 6, hash01(k, 16, S) * 6.28, 1.1 + hash01(k, 17, S) * 0.9, -0.2, 0.6);
    // the grove: tall palms far back (drawn in the LOD ring: the skyline behind the town)
    if (k % 5 === 2) put(hash01(k, 18, S) < 0.5 ? 'palmTall' : 'palmBend', Math.min(ZONE_MAX_X - 6, sx + 92 + hash01(k, 19, S) * 22), z + (hash01(k, 20, S) - 0.5) * 8, hash01(k, 21, S) * 6.28, 4.6 + hash01(k, 22, S) * 1.4, 2.8);
  }

  // the islands
  zoneIslands().forEach((isl, n) => {
    const ring = (r0: number, r1: number, count: number, pick: (k: number) => string, scale: (k: number) => number, lo: number, hi = Infinity, c = 0) => {
      for (let k = 0; k < count; k++) {
        const a = (k / count) * Math.PI * 2 + hash01(n, k, S + 1 + c) * 0.5 + 0.2;
        const dx = Math.cos(a), dz = Math.sin(a);
        const r = islandShoreR(isl, dx, dz) - r0 - hash01(n, k, S + 2 + c) * (r1 - r0);
        put(pick(k), isl.at[0] + dx * r, isl.at[1] + dz * r, hash01(n, k, S + 3 + c) * 6.28, scale(k), lo, hi);
      }
    };
    if (isl.id === 'palmkey') {
      ring(15, 27, 12, (k) => (k % 4 === 1 ? 'palmShort' : 'bush'), (k) => 3.4 + hash01(n, k, S + 4) * 1.4, 1.4);
      ring(1, 5, 9, (k) => (k % 2 ? 'rockC' : 'rockA'), (k) => 1 + hash01(n, k, S + 5) * 0.8, -0.2, 0.7, 10);
    } else if (isl.id === 'reefrock') {
      // scree: small rocks from the waterline up the slope, a little brush on top
      ring(0, 9, 14, (k) => (k % 2 ? 'rockA' : 'rockC'), (k) => 1.2 + hash01(n, k, S + 6) * 1.3, -0.3);
      ring(12, 18, 5, () => 'bush', () => 3.2, 2, Infinity, 20);
    } else {
      ring(5, 10, 6, (k) => (k % 3 === 2 ? 'palmShort' : 'bush'), (k) => 3 + hash01(n, k, S + 7) * 1, 0.9);
      ring(0, 3, 5, () => 'rockC', (k) => 1 + hash01(n, k, S + 8) * 0.7, -0.3, 0.7, 30);
    }
  });

  // the wading lines: tall marker rocks down both sides, alternating (in the water: you walk the pale crest between them)
  const lines = zoneGrown() ? [SANDBAR, SANDBANK] : [SANDBAR];
  lines.forEach((ln, n) => {
    const [ax, az] = ln.from, [bx, bz] = ln.to, len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
    for (let d = MARKER.everyM / 2, k = 0; d < len; d += MARKER.everyM, k++) {
      const side = k % 2 ? 1 : -1;
      const x = ax + ux * d - uz * MARKER.offM * side, z = az + uz * d + ux * MARKER.offM * side;
      put('rockTall', x, z, hash01(n, k, S + 9) * 6.28, MARKER.scale + hash01(n, k, S + 10) * 0.5, -2.4, -0.3);
    }
  });

  richCache = { grown: zoneGrown(), props: out };
  return out;
}

/** The island a point stands on (inside its waterline), or null. */
export function islandAt(x: number, z: number): Island | null {
  for (const isl of zoneIslands()) { const dx = x - isl.at[0], dz = z - isl.at[1]; if (Math.hypot(dx, dz) < islandShoreR(isl, dx, dz)) return isl; }
  return null;
}
