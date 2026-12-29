/**
 * HOMES AND BUILDINGS: the rest of the kinds (lane/homes-cities; plan section 10, slice 7): five more places with an inside, three open ones,
 * and four ways to travel by. Built like every template (a BuildDoc) and shown on Nexus's Buildings shelf (`homes.nexus`, ships 0); none
 * stands in the city yet: where one goes is the owner's to say.
 * A road, a strip, a ramp and a dock carry what the travel lane reads (lib/adventure/travel/templates.ts `TravelPiece`): `waysOf` hands
 * it over, in the world's metres, wherever the template stands. Pure. Every place is a first-cut layout ([TUNE]).
 */
import { cloneBuild, emptyBuild, type BuildDoc, type BuildSocket, type BuildUse, type Turn } from './doc';
import type { PartKind, ThingKind } from './catalog';
import { cityTemplate as T, type BuildingTemplate } from './cityTemplates';
import type { TravelPiece } from '@/lib/adventure/travel/templates';
import { turnXZ } from './plan';

type Row = readonly [k: ThingKind, x: number, z: number, t?: Turn, col?: number, y?: number];
interface Ground { id: string; use: BuildUse; size: [number, number]; trim: number; /** what lies on each square (null: bare ground) */ tile(x: number, z: number): readonly [PartKind, number] | null; /** a fence round it, with gates at these squares of the front */ fence?: { col: number; gates: readonly number[] }; things: readonly Row[]; sockets?: ReadonlyArray<Omit<BuildSocket, 'id'>> }

/** An open place: no house, only ground and what stands on it. */
function ground(g: Ground, o: Pick<BuildingTemplate, 'name' | 'line' | 'opens'>): BuildingTemplate {
  let made: BuildDoc | null = null;
  const make = (): BuildDoc => {
    const d = emptyBuild(`city.${g.id}`, g.use, g.size), [W, D] = g.size; let n = 0; const id = (b: string) => `${b}.${++n}`;
    d.template = g.id; d.trim = g.trim;
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { const t = g.tile(x, z); if (t) d.parts.push({ id: id('g'), p: t[0], c: [x, 0, z], t: 0, m: 0, col: t[1] }); }
    if (g.fence) { const { col, gates } = g.fence; for (let x = 0; x < W; x++) { d.parts.push({ id: id('y'), p: 'fence', c: [x, 0, 0], t: 2, m: 0, col }); d.parts.push({ id: id('y'), p: gates.includes(x) ? 'gate' : 'fence', c: [x, 0, D - 1], t: 0, m: 0, col }); } for (let z = 0; z < D; z++) for (const [x, t] of [[0, 3], [W - 1, 1]] as const) d.parts.push({ id: id('y'), p: 'fence', c: [x, 0, z], t, m: 0, col }); }
    for (const [k, x, z, t = 0, col = 0, y = 0] of g.things) d.items.push({ id: id('i'), k, at: [x, y, z], t, col });
    for (const s of g.sockets ?? []) d.sockets.push({ ...s, id: id('s') });
    return d;
  };
  return { id: g.id, use: g.use, ...o, folk: [], make: () => cloneBuild((made ??= make())) };
}
const DAY = ['morning', 'midday', 'evening'] as const;

// ── with an inside (10 to 16 m across; the front wall stands one square back from the street) ──
const ARCADE = T({
  id: 'arcade', use: 'arcade', w: 6, d: 5, floors: 1, wall: { m: 0, col: 9 }, front: { m: 0, col: 9 }, trim: 23, floor: { m: 2, col: 12 }, roof: { kind: 'flat', col: 3 },
  fronts: [['shop_window', 'shop_window', 'shop_door', 'shop_window', 'shop_window', 'shop_window']],
  things: [...[-5.25, -4.25, -3.25, -2.25, -1.25].map((x, i): Row => ['arcade_cab', x, -5.5, 0, [5, 11, 14, 3, 9][i]]), ...[-3.5, -2.5, -1.5].map((z, i): Row => ['arcade_cab', 5.5, z, 3, [6, 13, 2][i]]), ['arcade_cab', -5.5, -3.25, 1, 23], ['arcade_cab', -5.5, -2.25, 1, 16],
    ['shop_counter', 3.25, -5.25, 0, 11], ['big_screen', 0.5, -5.5, 0, 22], ['stool', 0, -1, 0, 5], ['cafe_table', 0.75, -1, 0, 18], ['stool', 1.5, -1, 0, 5], ['sofa', -4.5, 1.5, 1, 9], ['rug', -2.5, 1.5, 0, 8]],
}, { name: 'Arcade', line: 'Cabinets down both walls and a big screen to share.', opens: [{ label: 'Brain Brawl', href: '/play/brain-brawl', game: true }, { label: 'All games', href: '/play' }], folk: [{ who: 'keeper', at: [3.25, -4.2], yaw: 0, when: DAY }, { who: 'regular', at: [-3.25, -4.4], yaw: Math.PI, when: ['evening'] }] });
const CLINIC = T({
  id: 'clinic', use: 'clinic', w: 5, d: 5, floors: 1, wall: { m: 0, col: 1 }, front: { m: 0, col: 13 }, trim: 14, floor: { m: 1, col: 1 }, roof: { kind: 'hip', col: 6 },
  fronts: [['wall_wide', 'wall_wide', 'shop_door', 'wall_wide', 'wall_wide']],
  things: [['exam_bed', -3.75, -4.5, 0, 14], ['exam_bed', -1.5, -4.5, 0, 14], ['desk', 2.5, -5.25, 0, 18], ['chair', 2.5, -4.25, 2, 14], ['mirror', 4.75, -3, 3, 1], ['training_mat', 3, -1.5, 0, 14], ['dumbbells', 4.5, -0.75, 3, 22], ['chair', -4.5, 0.5, 1, 14], ['chair', -4.5, 1.5, 1, 14], ['coffee_table', -3.25, 1, 1, 18], ['plant', -4.5, 3.25, 0, 4], ['shop_counter', 2.75, 1.5, 0, 14]],
}, { name: 'Recovery room', line: 'Stretch, rest, and learn how to look after yourself.', opens: [{ label: 'Look up an exercise', href: '/train/library' }, { label: 'Learn', href: '/learn' }], folk: [{ who: 'keeper', at: [2.75, 0.9], yaw: 0, when: DAY }] });
const GARAGE = T({
  id: 'garage', use: 'garage', w: 6, d: 5, floors: 1, wall: { m: 2, col: 21 }, front: { m: 1, col: 22 }, trim: 23, floor: { m: 3, col: 21 }, roof: { kind: 'flat', col: 5 },
  fronts: [['shop_window', 'shop_window', 'shop_door', 'shop_window', 'shop_window', 'wall']],
  things: [['workbench', -4.25, -5.5, 0, 11], ['workbench', -1.75, -5.5, 0, 5], ['tyre_stack', 0.5, -5.25, 0, 22], ['tyre_stack', 1.5, -5.25, 0, 22], ['lockers', 4, -5.5, 0, 5], ['ball_rack', -5.5, -1, 1, 11], ['shelf', 5.5, -1, 3, 14], ['bike_rack', -3.5, 5, 0, 11], ['bike_rack', 3.5, 5, 0, 14], ['shop_counter', 2.75, 1.5, 0, 22], ['stool', -1.5, -4.25, 0, 5], ['tyre_stack', -5.25, 3, 0, 22]],
}, { name: 'Ride garage', line: 'Boards, bikes and the bench they are mended on.', opens: [{ label: 'Skate', href: '/play/skateboard', game: true }], folk: [{ who: 'keeper', at: [-1.75, -4.8], yaw: Math.PI, when: DAY }] });
const SCHOOL = T({
  id: 'school', use: 'school', w: 8, d: 6, floors: 2, wall: { m: 2, col: 4 }, front: { m: 2, col: 4 }, trim: 1, floor: { m: 0, col: 18 }, roof: { kind: 'hip', col: 1 },
  fronts: [['wall_wide', 'wall_wide', 'wall_wide', 'shop_door', 'wall_wide', 'wall_wide', 'wall_wide', 'wall_wide'], ['wall_window', 'wall_window', 'wall_window', 'wall_window', 'wall_window', 'wall_window', 'wall_window', 'wall_window']], sideWindow: 'wall_window',
  things: [['chalkboard', -5, -6.5, 0, 18], ['chalkboard', 5, -6.5, 0, 18], ['desk', 0, -6.25, 0, 18], ...[-6, -4].flatMap((x) => [-3.75, -1.75, 0.25].map((z): Row => ['school_desk', x, z, 2, 11])), ...[3.5, 5.5].flatMap((x) => [-3.75, -1.75, 0.25].map((z): Row => ['school_desk', x, z, 2, 16])), ['shelf', 7.5, -4, 3, 18], ['shelf', 7.5, -2.5, 3, 18], ['lockers', -7.5, -2, 1, 5], ['plant', 7, 3, 0, 4], ['notice_board', -4, 3.75, 2, 18]],
}, { name: 'School', line: 'Two rooms of desks and a play on the board.', opens: [{ label: 'Learn', href: '/learn' }, { label: 'Brain Brawl', href: '/play/brain-brawl', game: true }], folk: [{ who: 'keeper', at: [-5, -5.6], yaw: 0, when: ['morning', 'midday'] }] });
const ROOF: BuildingTemplate = (() => {
  const base = T({ id: 'rooftop', use: 'rooftop', w: 6, d: 5, floors: 2, wall: { m: 3, col: 20 }, front: { m: 3, col: 20 }, trim: 0, floor: { m: 1, col: 2 }, roof: { kind: 'flat', col: 4 },
    fronts: [['shop_window', 'shop_window', 'shop_door', 'shop_window', 'shop_window', 'shop_window'], ['wall_flowerbox', 'wall_wide', 'wall_wide', 'wall_wide', 'wall_wide', 'wall_flowerbox']], sideWindow: 'wall_window',
    things: [['coffee_bar', 3, -4.25, 0, 14], ['long_table', -3.25, -1.5, 1, 18], ['plant', -5.25, 3.25, 0, 4], ['mail_lockers', -4.5, -5.75, 0, 23]] },
  { name: 'Rooftop house', line: 'A terrace on top, with room to land beside the parasols.', opens: [{ label: 'Open the music page', href: '/play/music' }], folk: [{ who: 'keeper', at: [3, -5.25], yaw: 0, when: DAY }] });
  const y = 6.26, up: Row[] = [['parasol', -4, -4, 0, 6], ['parasol', -4, 1.5, 0, 14], ['garden', -1, -5, 0, 18], ['bush', 5, -5, 0, 7], ['bush', 5, 3, 0, 6], ['yard_bench', -4, -1.25, 1, 1]];
  let made: BuildDoc | null = null;
  return { ...base, make: () => cloneBuild((made ??= (() => { const d = base.make(); up.forEach(([k, x, z, t = 0, col = 0], i) => d.items.push({ id: `up.${i}`, k, at: [x, y, z], t, col })); d.sockets.push({ id: 'up.land', kind: 'land', at: [2, y, -1], t: 0, r: 2.5 }); return d; })())) };
})();

// ── open places ──
const MARKET = ground({ id: 'market', use: 'market', size: [9, 7], trim: 18, tile: () => ['kerb', 2],
  things: [...[-6, -2.5, 2.5, 6].map((x, i): Row => ['market_stall', x, -4, 0, [5, 14, 3, 16][i]]), ...[-6, 6].map((x, i): Row => ['market_stall', x, 1.5, 0, [11, 6][i]]), ['yard_bench', -1.5, 1.5, 0, 18], ['yard_bench', 1.5, 1.5, 0, 18], ['tree', 0, -0.5, 0, 16], ['street_lamp', -8, 5.5, 0, 22], ['street_lamp', 8, 5.5, 0, 22], ['notice_board', 3, 5.25, 0, 18]] },
{ name: 'Market', line: 'Six stalls round a tree.', opens: [] });
const COURT = ground({ id: 'court', use: 'courthouse', size: [9, 14], trim: 22, tile: () => ['runway', 21], fence: { col: 11, gates: [4] },
  things: [['hoop', 0, -10.5, 0, 11], ['hoop', 0, 10.5, 2, 5], ['bleachers', -7.25, -3, 1, 11], ['bleachers', -7.25, 0, 1, 11], ['bleachers', -7.25, 3, 1, 11], ['yard_bench', 7.75, -3, 3, 18], ['ball_rack', 8, 0, 3, 22], ['street_lamp', 8, -12.5, 0, 22], ['street_lamp', -8, 12.5, 0, 22]] },
{ name: 'Neighborhood court', line: 'Two hoops, a few rows to watch from, the gate always open.', opens: [{ label: 'Play Ones', href: '/play/onevone', game: true }, { label: 'Threes contest', href: '/play/threepoint', game: true }] });

// ── ways to travel by: end one against the next to go further ──
const ROAD = ground({ id: 'road', use: 'road', size: [6, 12], trim: 22, tile: (x) => (x === 0 || x === 5 ? ['kerb', 20] : x === 2 ? ['road_line', 0] : ['road', 0]), things: [['street_lamp', -5, -8, 0, 22], ['street_lamp', 5, 0, 0, 22], ['street_lamp', -5, 8, 0, 22]], sockets: [{ kind: 'ride', at: [0, 0, 0], t: 0, r: 4, len: 24 }] },
  { name: 'Road', line: 'Twenty-four metres of street with its pavements.', opens: [] });
const STRIP = ground({ id: 'strip', use: 'strip', size: [9, 20], trim: 5, tile: (x, z) => (x === 0 || x === 8 ? null : z === 0 || z === 19 ? ['runway_bars', 0] : x === 4 ? ['runway_line', 0] : ['runway', 0]), things: [['windsock', -8, 14, 0, 5]], sockets: [{ kind: 'land', at: [0, 0, 0], t: 0, r: 7, len: 40 }] },
  { name: 'Landing strip', line: 'Forty metres to come down on, and a sock to read the wind by.', opens: [] });
const RAMP = ground({ id: 'ramp', use: 'ramp', size: [3, 6], trim: 23, tile: () => ['road', 0], things: [['ramp', 0, -1, 0, 18]], sockets: [{ kind: 'ride', at: [0, 0, -1], t: 2, r: 1.5, len: 5 }] },
  { name: 'Launch ramp', line: 'On at the foot, off the lip a metre and a half up.', opens: [] });
const DOCK = ground({ id: 'dock', use: 'dock', size: [5, 10], trim: 18, tile: (x, z) => (x === 1 || x === 2 || (z < 2 && x < 5) ? ['deck', 18] : null), things: [['bollard', 4.25, -9.25, 0, 5], ['bollard', -4.25, -9.25, 0, 5], ['yard_bench', -2.5, 3, 1, 18], ['street_lamp', -2.5, 8.5, 0, 22]], sockets: [{ kind: 'moor', at: [-1, 0, 0], t: 2, r: 2, len: 20 }] },
  { name: 'Dock', line: 'Boards out over the water, with a head to tie up to.', opens: [] });

export const MORE_TEMPLATES: readonly BuildingTemplate[] = [ARCADE, CLINIC, GARAGE, SCHOOL, ROOF, MARKET, COURT, ROAD, STRIP, RAMP, DOCK];

/** The rise of the ramp piece (scripts/homes-kit/build_kit.py `ramp`): straight, foot at its +z end. */
export const RAMP_M = { w: 3, d: 5, h: 1.5 } as const;
/** What travel reads from a building standing at (x, y, z), turned `yaw` (radians, 0 = as drawn) and sized `s`. */
export function waysOf(d: BuildDoc, at: readonly [number, number, number], yaw = 0, s = 1, id: string = d.id): TravelPiece[] {
  const c = Math.cos(yaw), q = Math.sin(yaw), put = (p: readonly [number, number, number]): [number, number, number] => [at[0] + (p[0] * c + p[2] * q) * s, at[1] + p[1] * s, at[2] + (p[2] * c - p[0] * q) * s], out: TravelPiece[] = [];
  const kind = (k: BuildSocket): TravelPiece['kind'] | null => (k.kind === 'land' ? (k.len ? 'strip' : null) : k.kind === 'moor' ? 'dock' : k.kind === 'ride' ? (d.use === 'ramp' ? 'ramp' : 'road') : null);
  for (const k of d.sockets) { const w = kind(k); if (w) out.push({ id: `${id}.${k.id}`, kind: w, at: put(k.at), yaw: yaw + (k.t * Math.PI) / 2, length: (k.len ?? 2 * k.r) * s, width: 2 * k.r * s, ...(w === 'ramp' ? { rise: RAMP_M.h * s } : {}) }); }
  return out;
}
/** The way a socket points, as a step on the ground (for a check, or an arrow in an editor). */
export const socketDir = (t: Turn): [number, number] => turnXZ(0, 1, t);
