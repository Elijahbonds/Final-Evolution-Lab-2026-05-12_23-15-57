// VENUE STRUCTURES (venue pass, 2026-12-17) — what is BUILT round each venue, as data. venueStructureBuild.ts draws it.
//
// The prop sets hold kit models: trees, flags, stands. Several places had none (the cage, the foundry, the pit, the fight rooftop,
// the dome, the sandlot), and the rest had no buildings, no seats, no reason to be there. Each kind below is a small thing a real
// place of that sort has, built in code with a surface (kitSurfaces), no download. Scenery only: no colliders, never pickable.
//
// Metres in the venue's frame. At yaw 0 a piece's front faces +z; a spot with no yaw faces the middle of the venue.
// `far` spots are left out on a phone.
import { feel } from '@/lib/feel-panel/feel';

/** venue.structuresV1: 1 = the built scenery stands; 0 = the venues before 2026-12-17. */
export const VENUE_STRUCTURES_V1 = 1;
export const structuresOn = (): boolean => feel('venue.structuresV1', VENUE_STRUCTURES_V1) >= 0.5;

export type StructureKind =
  | 'tank' | 'hvac' | 'stairhouse' | 'neon' | 'mast' | 'building'
  | 'lantern' | 'torii' | 'storehouse' | 'bamboo' | 'boulder' | 'log' | 'bell'
  | 'screen' | 'truss' | 'speakers' | 'crates' | 'container' | 'furnace' | 'chimney' | 'pipes' | 'barrels' | 'arcade'
  | 'wallbars' | 'mats' | 'highbar' | 'hallwall' | 'scoreboard' | 'bench' | 'flood' | 'adboard' | 'kiosk' | 'cage'
  | 'lifeguard' | 'umbrella' | 'boardrack' | 'lighthouse' | 'clubhouse' | 'cactus' | 'ferris' | 'meshfence'
  | 'lift' | 'cabin' | 'catchnet';

export interface StructureSpot { kind: StructureKind; x: number; z: number; yaw: number; k: number; v: number; far: boolean }
interface Opt { yaw?: number; k?: number; v?: number; far?: boolean }
const at = (kind: StructureKind, x: number, z: number, o: Opt = {}): StructureSpot => ({
  kind, x, z, yaw: o.yaw ?? Math.atan2(-x, -z), k: o.k ?? 1, v: o.v ?? Math.abs(Math.round(x * 3 + z)) % 4, far: o.far ?? false,
});
/** The same piece on both sides of x = 0. */
const pair = (kind: StructureKind, x: number, z: number, o: Opt = {}): StructureSpot[] => [at(kind, -x, z, o), at(kind, x, z, o.yaw === undefined ? o : { ...o, yaw: -o.yaw })];
const row = (kind: StructureKind, from: [number, number], to: [number, number], n: number, o: Opt = {}): StructureSpot[] =>
  Array.from({ length: n }, (_, i) => { const t = n === 1 ? 0.5 : i / (n - 1); return at(kind, from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, o); });

/** A piece's half-footprint at k = 1, metres: what the clearances are measured with. */
export const STRUCTURE_R: Record<StructureKind, number> = {
  tank: 2, hvac: 1.6, stairhouse: 2.4, neon: 3, mast: 0.6, building: 6,
  lantern: 0.7, torii: 3.2, storehouse: 3.4, bamboo: 2, boulder: 1.4, log: 1.8, bell: 1.8,
  screen: 4, truss: 6, speakers: 1.1, crates: 1.4, container: 3.2, furnace: 3, chimney: 1.4, pipes: 3, barrels: 1.2, arcade: 0.6,
  wallbars: 1.6, mats: 1.4, highbar: 1.6, hallwall: 0.4, scoreboard: 5, bench: 2, flood: 1.2, adboard: 2.5, kiosk: 1.8, cage: 3.5,
  lifeguard: 1.6, umbrella: 1.3, boardrack: 1.5, lighthouse: 2.6, clubhouse: 6, cactus: 0.8, ferris: 2.5, meshfence: 3,
  lift: 1, cabin: 3.4, catchnet: 4,
};

const rooftopGear = (r: number): StructureSpot[] => [
  at('tank', -r - 3, -r - 4, { k: 1.1 }), at('stairhouse', r + 2, -r - 4), at('hvac', -r, -r * 0.4), at('hvac', r, -r * 0.65), at('hvac', r, r * 0.7),
  at('mast', -r - 1, r * 0.7), at('neon', 0, -r - 8, { k: 1.3, v: 0 }), at('neon', -r - 8, -r * 0.2, { v: 1, far: true }), at('neon', r + 8, r * 0.2, { v: 2, far: true }),
  at('tank', r + 9, -r - 11, { far: true }),
];

export const VENUE_STRUCTURES: Record<string, StructureSpot[]> = {
  // ── courts ──
  'night-rooftop': rooftopGear(17),
  'canopy-court': [
    ...pair('boulder', 15, -11, { k: 1.2 }), at('boulder', -15.5, 7, { k: 1.5 }), at('boulder', 15, 1, { k: 0.9 }),
    at('log', -15, -2, { yaw: 1.3 }), at('log', 15.5, 10, { yaw: 1.9 }), at('storehouse', -22, -28, { v: 1, k: 1.1 }),
    ...pair('boulder', 24, -14, { k: 2.4, far: true }), at('lantern', -13.5, -17), at('lantern', 13.5, -17),
  ],
  'loc:blossom': [
    ...pair('lantern', 14, -16), ...pair('lantern', 14, 9), at('torii', 0, -31, { k: 1.5, yaw: 0 }), at('storehouse', -22, -27, { v: 0 }), ...pair('bench', 15.5, -5),
    at('boulder', 17, -20, { k: 1.3 }), at('boulder', -17, 4, { k: 1 }), ...row('bamboo', [18, 0], [18, 12], 4, { yaw: -Math.PI / 2, far: true }),
  ],
  'venice-court': [...pair('kiosk', 22, -17), ...pair('bench', 19, 8), at('bench', -18.5, -14)],
  'look:court_carnival:home': [at('ferris', 25, -40, { k: 1.4, yaw: 0 }), ...pair('kiosk', 15, -22), at('kiosk', -24, -26), at('kiosk', 24, 18, { far: true })],

  // ── the shrine: everything outside the widest fight floor (15 m) ──
  'dojo': [
    ...pair('lantern', 8, -17.5), ...pair('lantern', 8, 18), ...pair('lantern', 17.5, 3), at('torii', 0, 24, { k: 1.4, yaw: Math.PI }),
    at('storehouse', -24, -13), at('storehouse', 24, -15, { v: 1 }), at('bell', 22, 14), ...row('bamboo', [-20, 6], [-20, 18], 4, { yaw: Math.PI / 2 }),
    at('boulder', -18, -19, { k: 1.4 }), at('boulder', 18.5, 20, { k: 1.2 }), at('boulder', 20, -2, { k: 0.9 }),
  ],
  // ── fight arenas that stood in nothing ──
  'arena:cage': [
    at('truss', 0, -19, { k: 1.4 }), at('truss', 0, 19, { k: 1.4 }), at('screen', 0, -24, { v: 0 }), at('screen', 0, 24, { v: 1 }), ...pair('speakers', 12, -18.5), ...pair('speakers', 12, 18.5),
    at('container', -22, -8, { yaw: 0.1 }), at('container', 22, 9, { yaw: -0.15 }), at('neon', -24, 10, { v: 3 }), at('neon', 24, -10, { v: 2 }), at('crates', -18.5, 1), at('crates', 18.5, -1), at('barrels', 18, -14),
  ],
  'arena:foundry': [
    ...pair('furnace', 13, -24), ...pair('chimney', 26, -30, { k: 1.3, far: true }), ...pair('pipes', 23, 2, { yaw: Math.PI / 2 }), at('barrels', -20, -11), at('barrels', 20, 12), at('barrels', -20.5, 13),
    at('crates', 20.5, -11), at('container', -25, 20, { yaw: 0.5 }), at('furnace', 0, 25, { v: 1 }), at('building', 0, -40, { k: 1.6, v: 2, far: true }),
  ],
  'arena:pit': [
    ...pair('flood', 20, -20), ...pair('flood', 20, 20), at('screen', 0, -27, { v: 0 }), at('scoreboard', 0, 27, { v: 1 }), ...row('adboard', [-12, -18.5], [12, -18.5], 4, { yaw: 0 }), ...row('adboard', [-12, 18.5], [12, 18.5], 4, { yaw: Math.PI }),
    ...pair('speakers', 18.5, -8), at('barrels', 19, 6), at('crates', -19, 7),
  ],
  'arena:rooftop': rooftopGear(18.5),
  // ── halls and stages ──
  'gym': [
    at('hallwall', -19, 0, { k: 2 }), at('hallwall', 19, 0, { k: 2 }), at('hallwall', 0, -24, { k: 2 }), ...row('wallbars', [-18, -9], [-18, 9], 4, { yaw: Math.PI / 2 }),
    at('scoreboard', 0, -23, { k: 0.7, v: 2 }), at('mats', 14.5, -16), at('mats', -14.5, -17, { v: 1 }), at('highbar', -9, -18.5, { yaw: 0 }), at('highbar', 9, -18.5, { yaw: 0, v: 1 }), ...pair('bench', 14.5, 5),
  ],
  'look:dance:home': [...pair('speakers', 14, -15), at('truss', 0, -18, { k: 1.3 }), at('truss', 0, 18, { k: 1.3 }), ...pair('crates', 17, 8), at('neon', -20, 0, { v: 3 }), at('neon', 20, 0, { v: 1 })],
  'look:dance:neon-club': [at('screen', 0, -21, { v: 0 }), at('screen', 0, 21, { v: 1 }), ...pair('speakers', 14, -16), ...pair('speakers', 14, 16), at('truss', 0, -17, { k: 1.3 }), at('truss', 0, 17, { k: 1.3 }), at('neon', -19, 0, { v: 2 }), at('neon', 19, 0, { v: 3 })],
  'look:brain_brawl:arcade-night': [...row('arcade', [-14, -8], [-14, 4], 7, { yaw: Math.PI / 2 }), ...row('arcade', [14, -8], [14, 4], 7, { yaw: -Math.PI / 2 }), ...pair('neon', 16, -14)],
  'look:brain_brawl:studio-day': [...pair('truss', 15, -13, { yaw: 0.6 }), ...pair('speakers', 14, -9), ...pair('crates', 15, 1)],

  // ── fields ──
  'ballpark': [
    at('scoreboard', 0, 54, { k: 2, v: 0, yaw: Math.PI }), ...row('adboard', [-22, 43], [22, 43], 7, { yaw: Math.PI, k: 1.1 }), ...pair('bench', 23.5, 3, { k: 1.2 }), ...pair('flood', 46, 28, { k: 1.4 }), at('flood', 0, 58, { k: 1.4, far: true }),
    at('cage', -35, -18, { yaw: 0.4 }), ...pair('kiosk', 14, -32), at('kiosk', 0, -34),
  ],
  'look:derby:sandlot': [
    ...row('building', [-34, -44], [34, -44], 5, { yaw: 0, k: 1.2 }), ...row('building', [-30, 64], [30, 64], 4, { yaw: Math.PI, k: 1.4, far: true }), ...row('meshfence', [-25, -18], [25, -18], 9, { yaw: 0 }),
    ...pair('bench', 22, 2), at('container', -36, -6, { yaw: 0.2 }), at('barrels', 33, -8), at('crates', 31, -12), ...row('meshfence', [-30, 48], [30, 48], 11, { yaw: Math.PI }),
  ],
  'look:derby:night-dome': [...pair('flood', 44, -12, { k: 1.5 })],
  'gridiron': [
    at('scoreboard', 0, 56, { k: 2, v: 1, yaw: Math.PI }), ...pair('flood', 38, -8, { k: 1.4 }), ...pair('flood', 38, 48, { k: 1.4 }), ...pair('bench', 26, 24, { k: 1.2 }), ...pair('bench', 26, 16, { k: 1.2 }),
    ...row('adboard', [-17, 48.5], [17, 48.5], 6, { yaw: Math.PI, k: 1.1 }), ...pair('kiosk', 33, -14), ...pair('speakers', 25.5, 33),
  ],
  'look:football_rush:dome-night': [
    at('screen', 0, 58, { k: 2, v: 0, yaw: Math.PI }), ...row('truss', [0, 49], [0, 49], 1, { k: 3, yaw: Math.PI }), ...pair('flood', 38, -6, { k: 1.4 }), ...pair('flood', 38, 48, { k: 1.4 }),
    ...row('adboard', [-17, 47], [17, 47], 6, { yaw: Math.PI, k: 1.1 }), ...pair('bench', 25.5, 22, { k: 1.2 }), ...pair('speakers', 25.5, 34),
  ],
  'look:penalty:home': [...row('adboard', [-15, 15.2], [15, 15.2], 6, { yaw: Math.PI })],
  'look:penalty:street-cage': [
    ...row('meshfence', [-18, 15], [18, 15], 7, { yaw: Math.PI, k: 1.3 }), ...row('building', [-18, 27], [18, 27], 3, { yaw: Math.PI }), ...pair('container', 22, 19, { yaw: 0.1 }), ...pair('barrels', 14, 18),
  ],
  'links': [
    at('clubhouse', -36, -36), at('bench', -18.5, -36), at('kiosk', 19, -40), at('lighthouse', 50, 74, { k: 1.5 }), at('adboard', 17, -37, { v: 2 }),
    at('boulder', 34, -28, { k: 1.8 }), at('boulder', -36, 18, { k: 1.4 }), at('boulder', 38, 46, { k: 2 }),
  ],
  'look:golf_loop:desert': [
    ...row('cactus', [-26, -30], [-30, 60], 6), ...row('cactus', [27, -22], [31, 66], 6), ...row('cactus', [-44, 76], [44, 80], 7, { k: 1.3, far: true }), at('clubhouse', -38, -34, { v: 1 }),
    at('boulder', -38, 6, { k: 3 }), at('boulder', 40, 30, { k: 3.6 }), at('boulder', -46, 52, { k: 4 }), at('boulder', 30, -30, { k: 2 }), at('boulder', 10, 88, { k: 4, far: true }), at('boulder', -24, 92, { k: 5, far: true }), at('bench', -18, -36),
  ],

  // ── coast and street ──
  'beach-court': [at('lifeguard', -19, -17), at('lifeguard', 40, -24, { far: true }), at('umbrella', -20, -6, { v: 0 }), at('umbrella', 20, -8, { v: 1 }), at('umbrella', 22, 6, { v: 2 }), at('umbrella', -21, 5, { v: 3 }), at('boardrack', 18, -15), at('kiosk', -22, 20), at('boardrack', -18, 21)],
  'beach-bowl': [...pair('lifeguard', 28, -3), ...row('umbrella', [-26, 38], [-26, 46], 2), ...row('umbrella', [26, 38], [26, 46], 2), at('boardrack', -14, 52), at('kiosk', 12, 54), at('lifeguard', 0, 58), at('scoreboard', 0, 66, { k: 1.8, v: 1, yaw: Math.PI })],
  'beach-pitch': [...row('umbrella', [-16, 17], [16, 17], 5), at('boardrack', -9, 20), at('boardrack', 10, 20), ...row('adboard', [-10, 14.6], [10, 14.6], 4, { yaw: Math.PI })],
  'surf-break': [at('lifeguard', 14, 136, { yaw: Math.PI }), at('lifeguard', -62, 137, { yaw: Math.PI }), at('boardrack', -17, 137, { yaw: Math.PI }), at('boardrack', 22, 143, { yaw: Math.PI }), at('kiosk', 14, 148, { yaw: Math.PI }), at('kiosk', -22, 149, { yaw: Math.PI }),
    ...row('umbrella', [-78, 134], [-34, 135], 4), ...row('umbrella', [38, 135], [80, 134], 4)],
  // authored for the old 36 m half-width; the loader spreads it with the park
  'skatepark': [
    at('container', -43, -20, { yaw: 0.1 }), at('container', 43, -22, { yaw: -0.1 }), at('crates', -39, -14), at('barrels', 39, -14), ...row('building', [-30, -50], [30, -50], 4, { yaw: 0 }), at('building', 54, -8, { yaw: -Math.PI / 2, far: true }), at('building', 54, 30, { yaw: -Math.PI / 2, far: true }),
    at('kiosk', -41, 13), ...pair('bench', 38.5, 8), at('bench', -38.5, -5), at('flood', -40, 38), at('flood', 40, 38), at('neon', 0, 43, { v: 0, yaw: Math.PI }),
  ],

  // ── snow: the loader drops these on the slope and pushes them out with the run's width ──
  'slope': [
    ...row('lift', [-33, 10], [-33, 610], 11, { yaw: 0 }), at('cabin', -28, -8), at('cabin', 29, 6, { v: 1 }), at('cabin', -30, 628, { v: 1, yaw: Math.PI }), at('cabin', 30, 632, { yaw: Math.PI }),
    ...row('catchnet', [-18.4, 90], [-18.4, 570], 7, { yaw: Math.PI / 2 }), ...row('catchnet', [18.4, 130], [18.4, 530], 6, { yaw: -Math.PI / 2 }),
    at('boulder', -27, 240, { k: 2 }), at('boulder', 28, 320, { k: 2.4 }), at('boulder', -28, 480, { k: 2.2, far: true }), ...pair('flood', 24, 606, { k: 1.1 }),
  ],
  'bigair-run': [...row('lift', [-33, 14], [-33, -150], 4, { yaw: 0 }), at('cabin', 30, 10), at('cabin', -30, -168, { yaw: 0, v: 1 }), ...row('catchnet', [-15, -30], [-15, -120], 4, { yaw: Math.PI / 2 }), ...row('catchnet', [15, -30], [15, -120], 4, { yaw: -Math.PI / 2 }), ...pair('flood', 18, -145)],
};

/** Pure: which built sets stand round a venue: its prop set's, its fight arena's, its court location's, its picked place's. */
export function structureKeys(o: { propSet?: string | null; arenaId?: string; locationId?: string; modeId?: string; lookId?: string }): string[] {
  const keys = [o.propSet ?? '', o.arenaId ? `arena:${o.arenaId}` : '', o.locationId ? `loc:${o.locationId}` : '', o.modeId && o.lookId ? `look:${o.modeId}:${o.lookId}` : ''];
  return [...new Set(keys)].filter((k) => k && VENUE_STRUCTURES[k]?.length);
}
