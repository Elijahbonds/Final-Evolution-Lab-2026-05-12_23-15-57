/**
 * HOMES AND BUILDINGS: the finished homes you can start from (lane/homes-cities). A template is a function that makes a BuildDoc, so it
 * obeys the same rules as a home you built (homes.test.ts holds each to them), and you can change every bit of it afterwards.
 * Pure. Every place is a first-cut layout ([TUNE]).
 */
import { cloneBuild, emptyBuild, type BuildDoc, type BuildItem, type Turn } from './doc';
import type { PartKind, ThingKind } from './catalog';
import { rimEdges, roofsFor } from './plan';

type Row = readonly [k: ThingKind, x: number, z: number, t?: Turn, col?: number];
interface Plan {
  id: string; name: [number, number]; words: string; line: string;
  /** Floor rectangles (squares): x, z, w, d. */
  rooms: ReadonlyArray<readonly [number, number, number, number]>;
  floor: { m: number; col: number }; wall: { m: number; col: number }; trim: number;
  roof: { kind: 'gable' | 'hip' | 'flat'; col: number };
  /** Walls that are not plain: `x,z,t` → which part. */
  walls: Readonly<Record<string, PartKind>>; doorCol: number;
  gateX: number; fence: number; paths: ReadonlyArray<readonly [number, number]>;
  inside: readonly Row[]; yard: readonly Row[];
  /** Small things on a thing: [kind, the index of what it stands on in `inside`, y, dx, dz, col]. */
  small?: ReadonlyArray<readonly [ThingKind, number, number, number, number, number]>;
}

function make(p: Plan): BuildDoc {
  const d = emptyBuild(`home.${p.id}`, 'home', [16, 14]);
  d.template = p.id; d.name = p.name; d.trim = p.trim;
  let n = 0;
  const id = (b: string) => `${b}.${++n}`;
  const seen = new Set<string>();
  for (const [x0, z0, w, h] of p.rooms) for (let z = z0; z < z0 + h; z++) for (let x = x0; x < x0 + w; x++) {
    if (seen.has(`${x},${z}`)) continue;
    seen.add(`${x},${z}`); d.parts.push({ id: id('f'), p: 'floor', c: [x, 0, z], t: 0, ...p.floor });
  }
  for (const r of rimEdges(d, 0)) { const kind = p.walls[`${r.c[0]},${r.c[2]},${r.t}`] ?? 'wall'; d.parts.push({ id: id('w'), p: kind, c: r.c, t: r.t, m: p.wall.m, col: kind === 'wall_door' ? p.doorCol : p.wall.col }); }
  const [W, D] = d.size;
  for (let x = 0; x < W; x++) { d.parts.push({ id: id('y'), p: 'fence', c: [x, 0, 0], t: 2, m: 0, col: p.fence }); d.parts.push({ id: id('y'), p: x === p.gateX ? 'gate' : 'fence', c: [x, 0, D - 1], t: 0, m: 0, col: p.fence }); }
  for (let z = 0; z < D; z++) { d.parts.push({ id: id('y'), p: 'fence', c: [0, 0, z], t: 3, m: 0, col: p.fence }); d.parts.push({ id: id('y'), p: 'fence', c: [W - 1, 0, z], t: 1, m: 0, col: p.fence }); }
  for (const [x, z] of p.paths) d.parts.push({ id: id('p'), p: 'path', c: [x, 0, z], t: 0, m: 3, col: 20 });
  const put = ([k, x, z, t = 0, col]: Row): BuildItem => { const i: BuildItem = { id: id('i'), k, at: [x, 0, z], t, col: col ?? 0 }; d.items.push(i); return i; };
  const ins = p.inside.map(put); p.yard.forEach(put);
  for (const [k, on, y, dx, dz, col] of p.small ?? []) { const u = ins[on]; d.items.push({ id: id('i'), k, at: [u.at[0] + dx, y, u.at[2] + dz], t: 0, col, on: u.id }); }
  d.roofs = roofsFor(d, p.roof);
  return d;
}

const COTTAGE: Plan = {
  id: 'cottage', name: [0, 1], words: 'Lantern Cottage', line: 'One warm room, a yard with a hoop and a bed of flowers.',
  rooms: [[5, 3, 6, 5]], floor: { m: 0, col: 18 }, wall: { m: 0, col: 0 }, trim: 19, roof: { kind: 'gable', col: 0 },
  walls: { '5,7,0': 'wall_flowerbox', '6,7,0': 'wall_shutters', '8,7,0': 'wall_door', '10,7,0': 'wall_wide', '10,6,1': 'wall_window', '5,5,3': 'wall_window', '5,3,3': 'wall_window', '7,3,2': 'wall_wide', '8,3,2': 'wall_window' },
  doorCol: 14, gateX: 8, fence: 1, paths: [[8, 8], [8, 9], [8, 10], [8, 11], [8, 12], [8, 13]],
  inside: [
    ['kitchen', -4.75, -7.5, 0, 13], ['stove', -3.25, -7.5, 0, 0], ['fridge', -2.25, -7.5, 0, 3], ['table', -3.75, -5, 0, 18], ['chair', -4.25, -4.25, 2, 4], ['chair', -3.25, -4.25, 2, 4],
    ['music', -0.5, -7.5, 0, 18], ['plant', 5.25, -7.25, 0, 4], ['rug', 3.25, -5.25, 0, 6], ['sofa', 3.25, -3.5, 2, 14], ['coffee_table', 3.25, -5.25, 0, 18], ['trophy_wall', 3.25, -7.5, 0, 12],
    ['bed', -4.75, -0.25, 1, 11], ['nightstand', -5.5, -1.75, 1, 18], ['wardrobe', -2.25, 1.5, 2, 13], ['lamp_floor', 1.25, -4.25, 0, 22], ['gym', 4.5, 0.5, 3, 11], ['partner_bed', -1, -1.75, 0, 10], ['shelf', 5.5, -4.5, 3, 19],
  ],
  small: [['lamp_table', 13, 0.54, 0, 0, 13], ['trophy_cup', 3, 0.77, 0.5, 0, 23]],
  yard: [
    ['hoop', 13.75, 9, 3, 11], ['garden', -10, 7, 0, 18], ['garden', -10, 9.5, 0, 18], ['yard_bench', -13.5, 8.25, 1, 18], ['mailbox', 3.5, 13, 0, 5], ['bike_rack', 5.5, 3.75, 0, 11],
    ['bush', -4, 3.25, 0, 7], ['bush', -2, 3.25, 0, 23], ['tree', -13, -11, 0], ['tree', 12, -11, 0], ['tree', -13.25, 12.25, 0], ['bush', 13, -7, 0, 6], ['parasol', -9.5, -3, 0, 6], ['bush', -13, 1, 0, 7],
  ],
};

const COURTYARD: Plan = {
  id: 'courtyard', name: [2, 9], words: 'Sunset Villa', line: 'Two wings round a sunny corner, white walls and a flat roof.',
  rooms: [[4, 3, 8, 4], [9, 7, 3, 3]], floor: { m: 1, col: 2 }, wall: { m: 0, col: 1 }, trim: 11, roof: { kind: 'flat', col: 4 },
  walls: { '6,6,0': 'wall_wide', '7,6,0': 'wall_door', '4,6,0': 'wall_wide', '10,9,0': 'wall_wide', '9,8,3': 'wall_window', '11,5,1': 'wall_window', '11,8,1': 'wall_window', '4,4,3': 'wall_window', '5,3,2': 'wall_window', '8,3,2': 'wall_window' },
  doorCol: 14, gateX: 7, fence: 1, paths: [[7, 7], [7, 8], [7, 9], [7, 10], [7, 11], [7, 12], [7, 13]],
  inside: [
    ['kitchen', -6.75, -7.5, 0, 11], ['stove', -5.25, -7.5, 0, 1], ['fridge', -4.25, -7.5, 0, 1], ['table', -5.75, -4.5, 0, 18], ['chair', -6.25, -3.75, 2, 11], ['chair', -5.25, -3.75, 2, 11],
    ['rug', 1.5, -4.75, 0, 10], ['sofa', 1.5, -3.75, 2, 10], ['coffee_table', 1.5, -5, 0, 18], ['trophy_wall', 1, -7.5, 0, 11], ['music', 4, -7.5, 0, 18], ['plant', 7.25, -7.25, 0, 4], ['lamp_floor', -2.75, -7.25, 0, 22],
    ['bed', 6.75, 4.75, 2, 13], ['nightstand', 5.25, 5.5, 2, 18], ['wardrobe', 7.5, 1, 3, 1], ['gym', 5.75, -3.5, 3, 14], ['partner_bed', -1.75, -3, 0, 13],
  ],
  small: [['lamp_table', 14, 0.54, 0, 0, 6]],
  yard: [
    ['hoop', -13.75, 6, 1, 14], ['garden', 12, 9, 0, 18], ['garden', 12, 6.5, 0, 18], ['parasol', 1.25, 3.5, 0, 14], ['mailbox', 0.5, 13, 0, 11], ['bike_rack', 5, 9, 0, 11], ['yard_bench', 8.75, 12.5, 2, 18],
    ['tree', -13, -11, 0], ['tree', 13, -11, 0], ['bush', -4.75, 0.75, 0, 6], ['bush', 1.25, 0.75, 0, 7], ['tree', 13, 12.5, 0],
  ],
};

/** One big brick room over the water's side of things: training down one end, sleep down the other. */
const LOFT: Plan = {
  id: 'loft', name: [1, 4], words: 'Harbor Loft', line: 'One long brick room: a gym at one end, a bed at the other, a long table between.',
  rooms: [[4, 3, 8, 5]], floor: { m: 0, col: 19 }, wall: { m: 2, col: 4 }, trim: 22, roof: { kind: 'flat', col: 5 },
  walls: { '4,7,0': 'wall_wide', '5,7,0': 'wall_wide', '6,7,0': 'wall_wide', '8,7,0': 'wall_door', '10,7,0': 'wall_wide', '11,7,0': 'wall_wide', '4,5,3': 'wall_wide', '11,4,1': 'wall_window', '11,6,1': 'wall_window', '7,3,2': 'wall_window' },
  doorCol: 23, gateX: 8, fence: 22, paths: [[8, 8], [8, 9], [8, 10], [8, 11], [8, 12], [8, 13]],
  inside: [
    ['gym', -6.25, -6.5, 0, 5], ['dumbbells', -4.25, -7.5, 0, 22], ['punch_bag', -6.75, -3.5, 1, 5], ['ball_rack', -7.5, -1.25, 1, 22], ['kitchen', -2.25, -7.5, 0, 21], ['stove', -0.75, -7.5, 0, 22], ['fridge', 0.25, -7.5, 0, 1], ['table', -1.5, -4.75, 0, 19], ['chair', -2, -4, 2, 22], ['chair', -1, -4, 2, 22],
    ['trophy_wall', 2.5, -7.5, 0, 22], ['rug', 2.5, -4.75, 0, 3], ['coffee_table', 2.5, -4.75, 0, 19], ['sofa', 2.5, -3, 2, 21], ['bed', 6.5, -6.5, 0, 12], ['nightstand', 5.25, -7.5, 0, 19], ['wardrobe', 7.5, -2, 3, 19], ['music', -7.5, 0.75, 1, 19], ['armchair', -5.25, 0.75, 3, 4], ['lamp_floor', 4.25, -3, 0, 22], ['partner_bed', -3, -1, 0, 21], ['shelf', 4.5, 1.5, 2, 19], ['plant', 7.25, 1.25, 0, 4],
  ],
  small: [['lamp_table', 15, 0.54, 0, 0, 3]],
  yard: [
    ['hoop', 13.75, 7.5, 3, 5], ['garden', -11, 6, 0, 19], ['garden', -11, 8.5, 0, 19], ['bike_rack', 5.5, 3.75, 0, 22], ['yard_bench', -4.5, 3.75, 0, 22], ['mailbox', 3.5, 13, 0, 22], ['parasol', -5.5, 8.5, 0, 3], ['tree', -13, -11, 0], ['tree', 13, -11, 0], ['bush', -13, 1, 0, 23], ['tree', -13.25, 12.25, 0],
  ],
};
/** Two rooms round a corner of flowers, for whoever is outside most of the day. */
const GARDEN: Plan = {
  id: 'garden', name: [3, 0], words: 'Garden House', line: 'A green-roofed house with more garden than walls, and a bench to sit in it.',
  rooms: [[4, 3, 5, 4], [9, 5, 3, 4]], floor: { m: 0, col: 18 }, wall: { m: 1, col: 13 }, trim: 1, roof: { kind: 'hip', col: 2 },
  walls: { '4,6,0': 'wall_flowerbox', '5,6,0': 'wall_wide', '7,6,0': 'wall_door', '9,8,0': 'wall_flowerbox', '10,8,0': 'wall_wide', '11,8,0': 'wall_flowerbox', '4,4,3': 'wall_window', '6,3,2': 'wall_window', '11,6,1': 'wall_wide', '9,7,3': 'wall_window' },
  doorCol: 3, gateX: 7, fence: 1, paths: [[7, 7], [7, 8], [7, 9], [7, 10], [7, 11], [7, 12], [7, 13]],
  inside: [
    ['kitchen', -6.75, -7.5, 0, 15], ['stove', -5.25, -7.5, 0, 1], ['fridge', -4.25, -7.5, 0, 13], ['table', -5.75, -4.75, 0, 18], ['chair', -6.25, -4, 2, 3], ['chair', -5.25, -4, 2, 3], ['trophy_wall', -1, -7.5, 0, 18], ['music', 1.5, -5, 3, 18], ['rug', -1, -4.75, 0, 16], ['armchair', -2, -3.25, 2, 16], ['armchair', 0, -3.25, 2, 16], ['partner_bed', -5, -1, 0, 13], ['plant', -7.25, -1, 0, 4],
    ['bed', 6.75, -2.75, 0, 15], ['nightstand', 5.25, -3.5, 0, 18], ['wardrobe', 7.5, 1, 3, 1], ['gym', 4, 2.25, 1, 16], ['lamp_floor', 7.25, 3.25, 0, 22],
  ],
  small: [['lamp_table', 14, 0.54, 0, 0, 7]],
  yard: [
    ['garden', -5, 4, 0, 18], ['garden', -8, 4, 0, 18], ['garden', -11, 4, 0, 18], ['garden', -5, 7, 0, 18], ['garden', -8, 7, 0, 18], ['garden', -11, 7, 0, 18], ['yard_bench', -8, 10, 2, 1], ['hoop', 13.75, 8, 3, 16], ['mailbox', 0.5, 13, 0, 16], ['bike_rack', 5, 6.5, 0, 16], ['parasol', 1, 7, 0, 13],
    ['bush', -3, 1.25, 0, 7], ['bush', -6, 1.25, 0, 23], ['bush', 10, 1, 0, 7], ['tree', -13, -11, 0], ['tree', 0, -11.5, 0], ['tree', 13, -11, 0], ['tree', -13.25, 12, 0],
  ],
};

/** An open plot: the fence, the gate and a first square of floor with a door, so there is always a way in. */
const OPEN: Plan = {
  id: 'open', name: [9, 2], words: 'Open plot', line: 'One small room and a lot of grass. Build the rest yourself.',
  rooms: [[7, 6, 2, 2]], floor: { m: 0, col: 18 }, wall: { m: 1, col: 1 }, trim: 18, roof: { kind: 'hip', col: 1 },
  walls: { '8,7,0': 'wall_door', '7,7,0': 'wall_window' }, doorCol: 4, gateX: 8, fence: 18, paths: [[8, 8], [8, 9], [8, 10], [8, 11], [8, 12], [8, 13]], inside: [], yard: [],
};

export interface HomeTemplate { id: string; name: string; line: string; make(): BuildDoc }
const T = (p: Plan): HomeTemplate => { let made: BuildDoc | null = null; return { id: p.id, name: p.words, line: p.line, make: () => cloneBuild((made ??= make(p))) }; };
export const HOME_TEMPLATES: readonly HomeTemplate[] = [T(COTTAGE), T(COURTYARD), T(LOFT), T(GARDEN), T(OPEN)];
export const homeTemplate = (id: string): HomeTemplate => HOME_TEMPLATES.find((t) => t.id === id) ?? HOME_TEMPLATES[0];
/** The home everyone starts with. */
export const starterHome = (): BuildDoc => HOME_TEMPLATES[0].make();
