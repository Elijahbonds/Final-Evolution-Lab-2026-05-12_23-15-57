/**
 * LANTERNSIDE — THE DRESSED DISTRICTS, AS DATA (quality pass 10, docs/PASS-LEDGER.md). Each district is one DistrictDressSpec for the
 * kit (cityDressKit.ts): a palette, a motif in words, and rules. Pass 11 adds a district by adding a spec here, a switch row and a
 * line in DRESS_SPECS; no builder code (docs/FEEL-PANEL.md, "quality pass 10", has the steps).
 *
 *   FLOODLIGHT_DRESS   Floodlight Hill, pass 7's dressing re-expressed (cityDress.ts): the same vertices in the same order, held by
 *                      cityDressKit.test.ts. Blue and floodlight gold over concrete; banners and ticket gates.
 *   CROSSROADS_DRESS   Crossroads Court, the district a first visit lands in (cityLayout FIRST_STOP: the square) and the middle of
 *                      the map. Warm stone, terracotta, amber and teal; LANTERNS (posts round the fountain and at every gate, strings
 *                      over the alleys) and a COMPASS (rays in the paving from the fountain, a star in every crossing).
 *
 * assumption: every colour, size and position in CROSSROADS_DRESS is a first guess. Nobody has seen any of it.
 */
import { CITY_STOPS, FOUNTAIN, GATE_ARCHES, MAP_STONE, cityDistrictById, type CityCell } from './cityLayout';
import { isSquarePiece, lotOf } from './cityBlocks';
import { cityDistrictDressedOn } from './cityDress';
import { cityDressAllOn, cityDressCrossroadsOn, cityDressKitOn } from './cityDressSwitches';
import { richCityOn } from './richCity';   // lane/rich-city: art.richCity 1 draws Crossroads Court itself
import { DISTRICT_DRESS_11 } from './cityDressDistricts';   // quality pass 11: the other ten districts
import type { DistrictDressSpec, DressPiece, DressRule, FootSpec, Pt } from './cityDressKit';

// ── Floodlight Hill (pass 7's numbers, unchanged) ───────────────────────────────────────────────────────────────────────────

const FH = {
  kerb: '#C4C8CE', dash: '#E9D38A', stripe: '#E8E6DF', paveA: '#A9AEB6', paveB: '#8F959E', pole: '#6B7480', bannerA: '#5B8BD9', bannerB: '#F2B134',
  canopy: '#3E4A5C', post: '#8A929C', stile: '#C9CED4', seat: '#9C6B3F', seatBack: '#7E5531', planter: '#7B8087', bush: '#3F7A45',
  awning: '#4D78C0', plinth: '#565D68', glow: '#FFF3C4',
} as const;

export const FLOODLIGHT_DRESS: DistrictDressSpec = {
  district: 'floodlight', knob: 'city.districtDressed',
  identity: { palette: 'the district blue and a floodlight gold over neutral concrete', motif: 'banners on poles, ticket gates, awnings over the venue doors' },
  palette: FH, clear: false,
  maxTris: { mobile: 2200, desktop: 7000 },   // pass 7's DRESS_MAX_TRIS
  rules: [
    // streets, on every piece
    { on: 'all', piece: { kind: 'kerb', w: 0.36, h: 0.14, col: 'kerb' } },
    { on: 'all', piece: { kind: 'laneDash', n: 6, inset: 4, half: 1.5, halfW: 0.12, y: 0.035, col: 'dash', streets: ['n', 'w'] }, lite: { streets: ['n'] } },
    { on: 'all', piece: { kind: 'crosswalk', n: 5, step: 1.9, start: 1, x0: 1, x1: 3.6, stripe: 0.6, y: 0.04, col: 'stripe' }, lite: { n: 4, step: 2.5 } },
    // the empty concourses
    { on: ['open'], piece: { kind: 'paving', x: [['mid', -3], ['mid', 3]], z: [['min', 0.4], ['max', -0.4]], y: 0.025, col: 'paveA' } },
    { on: ['open'], piece: { kind: 'paving', x: [['min', 0.4], ['mid', -3]], z: [['mid', -2], ['mid', 2]], y: 0.025, col: 'paveB' } },
    { on: ['open'], piece: { kind: 'paving', x: [['mid', 3], ['max', -0.4]], z: [['mid', -2], ['mid', 2]], y: 0.025, col: 'paveB' } },
    {
      on: ['open'], lite: { spots: { row: { from: { x: ['min', 0], z: ['min', 3] }, to: { x: ['max', 0], z: ['min', 3] }, n: 2, spread: 'cells' } } },
      piece: {
        kind: 'pole', spots: { row: { from: { x: ['min', 0], z: ['min', 3] }, to: { x: ['max', 0], z: ['min', 3] }, n: 4, spread: 'cells' } }, t: 0.14, h: 6.2, col: 'pole',
        banner: { dx: 0.55, w: 0.9, d: 0.06, y0: 3.3, y1: 5.9, cols: ['bannerB', 'bannerA'] }, foot: { w: 0.7, d: 0.7, dark: 0.4 },
      },
    },
    {
      on: ['open'], lite: { stiles: [-1.6, 1.6] },
      piece: {
        kind: 'gate', at: { x: ['mid', 0], z: ['max', -9] }, w: 9, d: 2.6, y0: 2.95, y1: 3.2, postDx: 4.2, postT: 0.22, stiles: [-2.6, 0, 2.6], stile: { w: 0.5, d: 1.1, h: 1.15 },
        strip: { half: 4.4, y0: 2.78, y1: 2.94, out: 1.32 }, cols: { canopy: 'canopy', post: 'post', stile: 'stile', glow: 'glow' }, foot: { w: 9.6, d: 3.2, dark: 0.3 },
      },
    },
    {
      on: ['open'], lite: { spots: { pair: { at: { x: ['mid', 0], z: ['mid', 8] }, d: [5.2, 0], sides: [-1] } } },
      piece: { kind: 'bench', spots: { pair: { at: { x: ['mid', 0], z: ['mid', 8] }, d: [5.2, 0], sides: [-1, 1] } }, seat: { w: 0.55, l: 2.1, y0: 0.36, y1: 0.46 }, back: { off: 0.25, t: 0.08, y1: 0.95 }, cols: { seat: 'seat', back: 'seatBack' }, foot: { w: 1, d: 2.4, dark: 0.42 } },
    },
    {
      on: ['open'], lite: { spots: { pair: { at: { x: ['mid', 0], z: ['mid', -8] }, d: [5.2, 0], sides: [1] } } },
      piece: { kind: 'planter', spots: { pair: { at: { x: ['mid', 0], z: ['mid', -8] }, d: [5.2, 0], sides: [-1, 1] } }, base: { s: 1.5, h: 0.6 }, bush: { s: 1.3, y1: 1.55, taper: 0.45 }, cols: { base: 'planter', bush: 'bush' }, foot: { w: 1.9, d: 1.9, dark: 0.42 } },
    },
    // the venues' entrances
    { on: ['venue'], frame: 'each', suffix: ['venue'], piece: { kind: 'awning', faces: ['n', 's'], out: 1.3, w: 12, d: 2.6, y0: 3.4, y1: 3.7, col: 'awning', strip: { half: 5.6, y0: 3.22, y1: 3.38, out: 1.28, col: 'glow' }, foot: { w: 12.4, d: 3, dark: 0.28 } } },
    { on: ['venue'], frame: 'each', suffix: ['venue'], lite: false, piece: { kind: 'plinth', t: 0.2, h: 1, col: 'plinth' } },
  ],
};

// ── Crossroads Court ────────────────────────────────────────────────────────────────────────────────────────────────────────

const XR = {
  kerb: '#D8C9AE', stud: '#F2C14E', stripe: '#F3E9D2', inlay: '#B9A27E', ray: '#C4704A', rayB: '#E2B45A', runner: '#B5563A',
  iron: '#3B3F45', cap: '#2B2E33', lamp: '#FFC66E', seat: '#8A5A3A', seatBack: '#6E452B', pot: '#A6553B', bush: '#4E7F56',
  trunk: '#5E4634', leafA: '#4C8A55', leafB: '#6BA368', awning: '#B5462F', awningB: '#2F6F73', counter: '#C9B79C', panel: '#7A5A44',
  stone: '#8C7E6E', teal: '#2F6F73', amber: '#F2C14E',
} as const;

const XR_DISTRICT = 'crossroads';
const xrCells = (): CityCell[] => (cityDistrictById(XR_DISTRICT)?.cells ?? []).map(([k, r]) => [k, r] as CityCell);
const SQUARE_CELLS = xrCells().filter(([k, r]) => isSquarePiece(k, r));
const kMin = Math.min(...SQUARE_CELLS.map((c) => c[0])), kMax = Math.max(...SQUARE_CELLS.map((c) => c[0]));
const rMin = Math.min(...SQUARE_CELLS.map((c) => c[1])), rMax = Math.max(...SQUARE_CELLS.map((c) => c[1]));
const sq = (f: (k: number, r: number) => boolean): CityCell[] => SQUARE_CELLS.filter(([k, r]) => f(k, r));
/** The square's outer sides, by piece (its inner lines are stone, not streets). */
const SQ_N = sq((_, r) => r === rMin), SQ_S = sq((_, r) => r === rMax), SQ_W = sq((k) => k === kMin), SQ_E = sq((k) => k === kMax);
/** The blocks whose north or west street is the square's own edge (stone to the line: no studs, no crossing there). */
const BELOW_SQUARE: CityCell[] = SQUARE_CELLS.filter(([, r]) => r === rMax).map(([k, r]) => [k, r + 1] as CityCell);
const EAST_OF_SQUARE: CityCell[] = SQUARE_CELLS.filter(([k]) => k === kMax).map(([k, r]) => [k + 1, r] as CityCell);
/** The Tall Screen's piece (cityBlocks: one tower on the west of its lot, the east of the lot open). */
const TALL: CityCell[] = [[13, 6]];
const XR_STOP = CITY_STOPS.find((s) => s.district === XR_DISTRICT)!.at;

const FOOT_POST: FootSpec = { w: 0.7, d: 0.7, dark: 0.38 };
const LANTERN = { pole: { t: 0.12, h: 3 }, lamp: { s: 0.44, h: 0.56 }, cap: { s: 0.56, h: 0.16 }, cols: { pole: 'iron', lamp: 'lamp', cap: 'cap' } } as const;
const lantern = (spots: Extract<DressPiece, { kind: 'lantern' }>['spots']): DressPiece => ({ kind: 'lantern', spots, ...LANTERN, foot: FOOT_POST });
/** A phone's lantern has no cap. */
const NO_CAP = { cap: null } as const;
const TREE: Omit<Extract<DressPiece, { kind: 'tree' }>, 'spots'> = {
  kind: 'tree', trunk: { t: 0.32, h: 2.4 }, col: 'trunk', planter: { s: 1.5, h: 0.5, col: 'pot' }, foot: { w: 2.4, d: 2.4, dark: 0.36 },
  crowns: [{ s: 3, y0: 2.2, y1: 4.4, taper: 0.3, col: 'leafA' }, { s: 2, y0: 4.1, y1: 5.7, taper: 0.55, col: 'leafB' }],
};
const TREE_LITE = { planter: null, crowns: [{ s: 2.8, y0: 2.2, y1: 5, taper: 0.5, col: 'leafA' }] };
const BOLLARD = { kind: 'bollard', s: 0.34, h: 0.85, taper: 0.25, col: 'stone' } as const;
const BENCH = { kind: 'bench', seat: { w: 0.55, l: 2.2, y0: 0.38, y1: 0.48 }, back: { off: 0.25, t: 0.08, y1: 0.98 }, cols: { seat: 'seat', back: 'seatBack' }, foot: { w: 1, d: 2.5, dark: 0.4 } } as const;
const at = (x: Pt['x'], z: Pt['z']): Pt => ({ x, z });
const row = (from: Pt, to: Pt, n: number) => ({ row: { from, to, n, spread: 'ends' as const } });

/** The walk lines the square keeps clear of furniture: from the stop to the Map Stone, and a spoke from the fountain's apron to
 *  each gate and to the middle of each side of the square. */
const APRON = 13, SPOKE = 1.5;
const spoke = (deg: number, r1: number) => { const a = (deg * Math.PI) / 180; return { a: [FOUNTAIN.x + Math.sin(a) * APRON, FOUNTAIN.z - Math.cos(a) * APRON] as const, b: [FOUNTAIN.x + Math.sin(a) * r1, FOUNTAIN.z - Math.cos(a) * r1] as const, half: SPOKE }; };
const GATE_DEG = GATE_ARCHES.map((a) => (a.yaw * 180) / Math.PI);
/** The alleys' middle lines in every block (cityBlocks' 2 × 2 grid leaves a cross of 8 m alleys through the lot's middle). */
const alleyLanes = (): NonNullable<DistrictDressSpec['lanes']> => xrCells().filter(([k, r]) => !isSquarePiece(k, r) && !TALL.some((t) => t[0] === k && t[1] === r)).flatMap(([k, r]) => {
  const l = lotOf(k, r), cx = (l.minX + l.maxX) / 2, cz = (l.minZ + l.maxZ) / 2;
  return [{ a: [l.minX, cz] as const, b: [l.maxX, cz] as const, half: SPOKE }, { a: [cx, l.minZ] as const, b: [cx, l.maxZ] as const, half: SPOKE }];
});
export const CROSSROADS_LANES: NonNullable<DistrictDressSpec['lanes']> = [
  { a: [XR_STOP[0], XR_STOP[1]], b: [MAP_STONE.x, MAP_STONE.z + 3], half: SPOKE },
  ...GATE_DEG.map((d) => spoke(d, 46)),
  spoke(90, 60), spoke(180, 30), spoke(270, 60),
  ...alleyLanes(),
];

const gateRules: DressRule[] = GATE_ARCHES.map((a) => ({
  // a lantern each side of the arch, outside its posts (3 m) and its ring
  on: 'all', frame: { at: [a.x, a.z] }, lite: NO_CAP, piece: lantern({ pair: { at: at(['mid', 0], ['mid', 0]), d: [Math.cos(a.yaw) * 5.2, Math.sin(a.yaw) * 5.2], sides: [-1, 1] } }),
}));

export const CROSSROADS_DRESS: DistrictDressSpec = {
  district: XR_DISTRICT, knob: 'city.dressCrossroads',
  identity: { palette: 'warm stone, terracotta, amber and teal', motif: 'lanterns (posts round the fountain and at each gate, strings over the alleys) and a compass (rays in the paving, a star in every crossing)' },
  palette: XR, clear: true, lanes: CROSSROADS_LANES,
  maxTris: { mobile: 2500, desktop: 10500 },
  rules: [
    // ── streets: a warm kerb round every block (cut at doors), amber studs down the middle of the street, a wide crossing, a star in the crossing
    { on: ['blocks'], piece: { kind: 'kerb', w: 0.42, h: 0.16, col: 'kerb' } },
    { on: ['blocks'], except: BELOW_SQUARE, piece: { kind: 'laneDash', n: 9, inset: 3, half: 0.45, halfW: 0.16, y: 0.036, col: 'stud', streets: ['n'] }, lite: { n: 5 } },
    { on: ['blocks'], except: EAST_OF_SQUARE, piece: { kind: 'laneDash', n: 9, inset: 3, half: 0.45, halfW: 0.16, y: 0.036, col: 'stud', streets: ['w'] }, lite: { n: 5 } },
    { on: ['blocks'], except: BELOW_SQUARE, piece: { kind: 'crosswalk', n: 6, step: 1.5, start: 0.8, x0: 1, x1: 4.4, stripe: 0.7, y: 0.04, col: 'stripe' }, lite: { n: 4, step: 2.3 } },
    { on: ['blocks'], frame: 'piece', piece: { kind: 'rays', at: at(['min', 0], ['min', 0]), angles: [0, 90, 180, 270], r0: 0.5, r1: 3.6, w0: 0.8, w1: 0.05, y: 0.038, col: 'ray' } },
    { on: ['blocks'], frame: 'piece', lite: false, piece: { kind: 'rays', at: at(['min', 0], ['min', 0]), angles: [45, 135, 225, 315], r0: 0.5, r1: 2.2, w0: 0.5, w1: 0.05, y: 0.038, col: 'rayB' } },
    // ── every door: a terracotta runner from its foot to its ring, a lantern each side
    { on: 'all', piece: { kind: 'doorDress', mat: { w: 3.2, beyond: 1.5, y: 0.043, col: 'runner' }, lanterns: { side: 3.7, out: 0.6, pole: LANTERN.pole, lamp: LANTERN.lamp, cols: { pole: 'iron', lamp: 'lamp' }, foot: FOOT_POST } }, lite: { lanterns: null } },
    // ── the blocks: an awning over each tower's street door, a stall and a string of lanterns in the alleys, planters at the alley mouths
    { on: ['blocks'], frame: 'each', suffix: ['00', '10'], piece: { kind: 'awning', faces: ['n'], out: 1.2, w: 9, d: 2.4, y0: 4.2, y1: 4.5, col: 'awning', strip: { half: 4.2, y0: 4.02, y1: 4.18, out: 1.18, col: 'lamp' }, foot: { w: 9.4, d: 2.8, dark: 0.26 } } },
    { on: ['blocks'], frame: 'each', suffix: ['01', '11'], lite: false, piece: { kind: 'awning', faces: ['s'], out: 1.2, w: 9, d: 2.4, y0: 4.2, y1: 4.5, col: 'awningB', strip: { half: 4.2, y0: 4.02, y1: 4.18, out: 1.18, col: 'lamp' }, foot: { w: 9.4, d: 2.8, dark: 0.26 } } },
    { on: ['blocks'], frame: 'each', suffix: ['00'], piece: { kind: 'stall', face: 'e', along: 0.5, counter: { l: 2.8, d: 1, h: 1 }, panel: { t: 0.1, h: 2.3 }, canopy: { l: 3.2, d: 1.7, y0: 2.3, y1: 2.7, taper: 0.12 }, strip: { y0: 2.12, y1: 2.26, col: 'lamp' }, cols: { counter: 'counter', panel: 'panel', canopy: 'awningB' }, foot: { w: 3.4, d: 2, dark: 0.34 } }, lite: { strip: null } },
    { on: ['blocks'], frame: 'each', suffix: ['11'], lite: false, piece: { kind: 'stall', face: 'w', along: 0.5, counter: { l: 2.8, d: 1, h: 1 }, panel: { t: 0.1, h: 2.3 }, canopy: { l: 3.2, d: 1.7, y0: 2.3, y1: 2.7, taper: 0.12 }, strip: { y0: 2.12, y1: 2.26, col: 'lamp' }, cols: { counter: 'counter', panel: 'panel', canopy: 'awning' }, foot: { w: 3.4, d: 2, dark: 0.34 } } },
    { on: ['blocks'], except: TALL, piece: { kind: 'string', at: at(['mid', 0], ['min', 11.5]), axis: 'x', reach: 7, y: 5.2, n: 4, lamp: { s: 0.36, h: 0.44 }, cols: { wire: 'cap', lamp: 'lamp' } } },
    { on: ['blocks'], except: TALL, lite: false, piece: { kind: 'string', at: at(['mid', 0], ['max', -11.5]), axis: 'x', reach: 7, y: 5.2, n: 4, lamp: { s: 0.36, h: 0.44 }, cols: { wire: 'cap', lamp: 'lamp' } } },
    { on: ['blocks'], except: TALL, lite: false, piece: { kind: 'string', at: at(['min', 11.5], ['mid', 0]), axis: 'z', reach: 7, y: 5.2, n: 4, lamp: { s: 0.36, h: 0.44 }, cols: { wire: 'cap', lamp: 'lamp' } } },
    { on: ['blocks'], except: TALL, lite: false, piece: { kind: 'string', at: at(['max', -11.5], ['mid', 0]), axis: 'z', reach: 7, y: 5.2, n: 4, lamp: { s: 0.36, h: 0.44 }, cols: { wire: 'cap', lamp: 'lamp' } } },
    { on: ['blocks'], except: TALL, piece: { kind: 'planter', spots: { pair: { at: at(['mid', 0], ['min', 1.4]), d: [3.4, 0], sides: [-1, 1] } }, base: { s: 1, h: 0.55 }, bush: { s: 0.9, y1: 1.4, taper: 0.4 }, cols: { base: 'pot', bush: 'bush' }, foot: { w: 1.4, d: 1.4, dark: 0.4 } } },
    { on: ['blocks'], except: TALL, lite: false, piece: { kind: 'planter', spots: { pair: { at: at(['mid', 0], ['max', -1.4]), d: [3.4, 0], sides: [-1, 1] } }, base: { s: 1, h: 0.55 }, bush: { s: 0.9, y1: 1.4, taper: 0.4 }, cols: { base: 'pot', bush: 'bush' }, foot: { w: 1.4, d: 1.4, dark: 0.4 } } },
    { on: ['blocks'], except: TALL, lite: false, piece: { kind: 'planter', spots: { pair: { at: at(['min', 1.4], ['mid', 0]), d: [0, 3.4], sides: [-1, 1] } }, base: { s: 1, h: 0.55 }, bush: { s: 0.9, y1: 1.4, taper: 0.4 }, cols: { base: 'pot', bush: 'bush' }, foot: { w: 1.4, d: 1.4, dark: 0.4 } } },
    { on: ['blocks'], except: TALL, lite: false, piece: { kind: 'planter', spots: { pair: { at: at(['max', -1.4], ['mid', 0]), d: [0, 3.4], sides: [-1, 1] } }, base: { s: 1, h: 0.55 }, bush: { s: 0.9, y1: 1.4, taper: 0.4 }, cols: { base: 'pot', bush: 'bush' }, foot: { w: 1.4, d: 1.4, dark: 0.4 } } },
    // ── the Tall Screen's piece: a marquee in two halves on the tower's face to the square (the screen's own walk-up is between them), a plinth, a pocket garden on the open east of the lot
    { on: ['blocks'], cells: TALL, frame: 'each', suffix: ['tall'], piece: { kind: 'awning', faces: ['w'], along: 0.2, out: 1.5, w: 14, d: 3, y0: 5.6, y1: 6, col: 'awningB', strip: { half: 6.7, y0: 5.4, y1: 5.58, out: 1.48, col: 'lamp' }, foot: { w: 14.4, d: 3.4, dark: 0.26 } } },
    { on: ['blocks'], cells: TALL, frame: 'each', suffix: ['tall'], piece: { kind: 'awning', faces: ['w'], along: 0.8, out: 1.5, w: 14, d: 3, y0: 5.6, y1: 6, col: 'awningB', strip: { half: 6.7, y0: 5.4, y1: 5.58, out: 1.48, col: 'lamp' }, foot: { w: 14.4, d: 3.4, dark: 0.26 } } },
    { on: ['blocks'], cells: TALL, frame: 'each', suffix: ['tall'], lite: false, piece: { kind: 'plinth', t: 0.25, h: 1.1, col: 'stone' } },
    { on: ['blocks'], cells: TALL, piece: { kind: 'paving', x: [['min', 32], ['max', -2]], z: [['min', 4], ['max', -4]], y: 0.026, col: 'inlay' } },
    { on: ['blocks'], cells: TALL, piece: { ...TREE, spots: row(at(['max', -8], ['min', 10]), at(['max', -8], ['max', -10]), 3) }, lite: { ...TREE_LITE, spots: row(at(['max', -8], ['min', 14]), at(['max', -8], ['max', -14]), 2) } },
    { on: ['blocks'], cells: TALL, piece: { ...BENCH, spots: row(at(['min', 38], ['min', 16]), at(['min', 38], ['max', -16]), 2) }, lite: false },
    // ── the square: an inlaid band and bollards along its outer sides, trees and lanterns down its west and east
    { on: ['plaza'], cells: SQ_N, piece: { kind: 'paving', x: [['min', 0], ['max', 0]], z: [['min', 1.4], ['min', 2.6]], y: 0.04, col: 'inlay' } },
    { on: ['plaza'], cells: SQ_S, piece: { kind: 'paving', x: [['min', 0], ['max', 0]], z: [['max', -2.6], ['max', -1.4]], y: 0.04, col: 'inlay' } },
    { on: ['plaza'], cells: SQ_W, piece: { kind: 'paving', x: [['min', 1.4], ['min', 2.6]], z: [['min', 0], ['max', 0]], y: 0.04, col: 'inlay' } },
    { on: ['plaza'], cells: SQ_E, piece: { kind: 'paving', x: [['max', -2.6], ['max', -1.4]], z: [['min', 0], ['max', 0]], y: 0.04, col: 'inlay' } },
    { on: ['plaza'], cells: SQ_N, piece: { ...BOLLARD, spots: row(at(['min', 7], ['min', 0.5]), at(['max', -7], ['min', 0.5]), 6) }, lite: { spots: row(at(['min', 7], ['min', 0.5]), at(['max', -7], ['min', 0.5]), 3) } },
    { on: ['plaza'], cells: SQ_S, piece: { ...BOLLARD, spots: row(at(['min', 7], ['max', -0.5]), at(['max', -7], ['max', -0.5]), 6) }, lite: { spots: row(at(['min', 7], ['max', -0.5]), at(['max', -7], ['max', -0.5]), 3) } },
    { on: ['plaza'], cells: SQ_W, piece: { ...BOLLARD, spots: row(at(['min', 0.5], ['min', 7]), at(['min', 0.5], ['max', -7]), 6) }, lite: { spots: row(at(['min', 0.5], ['min', 7]), at(['min', 0.5], ['max', -7]), 3) } },
    { on: ['plaza'], cells: SQ_E, piece: { ...BOLLARD, spots: row(at(['max', -0.5], ['min', 7]), at(['max', -0.5], ['max', -7]), 6) }, lite: { spots: row(at(['max', -0.5], ['min', 7]), at(['max', -0.5], ['max', -7]), 3) } },
    { on: ['plaza'], cells: SQ_W, piece: { ...TREE, spots: row(at(['min', 9], ['min', 11]), at(['min', 9], ['max', -11]), 3) }, lite: { ...TREE_LITE, spots: row(at(['min', 9], ['min', 17]), at(['min', 9], ['max', -17]), 2) } },
    { on: ['plaza'], cells: SQ_E, piece: { ...TREE, spots: row(at(['max', -9], ['min', 11]), at(['max', -9], ['max', -11]), 3) }, lite: { ...TREE_LITE, spots: row(at(['max', -9], ['min', 17]), at(['max', -9], ['max', -17]), 2) } },
    { on: ['plaza'], cells: SQ_W, piece: lantern(row(at(['min', 9], ['min', 19]), at(['min', 9], ['max', -19]), 2)), lite: { ...NO_CAP, foot: null, spots: { at: at(['min', 9], ['mid', 0]) } } },
    { on: ['plaza'], cells: SQ_E, piece: lantern(row(at(['max', -9], ['min', 19]), at(['max', -9], ['max', -19]), 2)), lite: { ...NO_CAP, foot: null, spots: { at: at(['max', -9], ['mid', 0]) } } },
    // ── the fountain: a compass in the paving, a runner to each gate, four lanterns, two benches (people stand east and west)
    { on: 'all', frame: { at: [FOUNTAIN.x, FOUNTAIN.z] }, piece: { kind: 'rays', angles: [45, 135, 225, 315], r0: FOUNTAIN.r + 3, r1: 30, w0: 1.2, w1: 0.12, y: 0.04, col: 'ray' } },
    { on: 'all', frame: { at: [FOUNTAIN.x, FOUNTAIN.z] }, piece: { kind: 'rays', angles: [90, 180, 270], r0: FOUNTAIN.r + 3, r1: 20, w0: 0.9, w1: 0.1, y: 0.04, col: 'rayB' } },
    { on: 'all', frame: { at: [FOUNTAIN.x, FOUNTAIN.z] }, piece: { kind: 'rays', angles: GATE_DEG, r0: FOUNTAIN.r + 3, r1: 38.5, w0: 1.6, w1: 1.6, y: 0.042, col: 'runner' } },
    { on: 'all', frame: { at: [FOUNTAIN.x, FOUNTAIN.z] }, piece: lantern({ ring: { r: 14, angles: [45, 135, 225, 315] } }), lite: NO_CAP },
    { on: 'all', frame: { at: [FOUNTAIN.x, FOUNTAIN.z] }, piece: { ...BENCH, spots: { ring: { r: FOUNTAIN.r + 2.4, angles: [0, 180] } } } },
    // ── the gates and the Map Stone: lanterns each side; the stop: an arrival mat with a star, two district signs
    ...gateRules,
    { on: 'all', frame: { at: [MAP_STONE.x, MAP_STONE.z] }, lite: NO_CAP, piece: lantern({ pair: { at: at(['mid', 0], ['mid', 0]), d: [3.4, 0], sides: [-1, 1] } }) },
    { on: 'all', frame: { at: [MAP_STONE.x, MAP_STONE.z] }, piece: { kind: 'paving', x: [['mid', -3], ['mid', 3]], z: [['mid', -2], ['mid', 8]], y: 0.04, col: 'inlay' } },
    { on: 'all', frame: { at: [XR_STOP[0], XR_STOP[1]] }, piece: { kind: 'paving', x: [['mid', -2.6], ['mid', 2.6]], z: [['mid', -2.6], ['mid', 2.6]], y: 0.042, col: 'runner' } },
    { on: 'all', frame: { at: [XR_STOP[0], XR_STOP[1]] }, piece: { kind: 'rays', angles: [0, 90, 180, 270], r0: 0.3, r1: 2.3, w0: 0.6, w1: 0.04, y: 0.046, col: 'amber' } },
    { on: 'all', frame: { at: [XR_STOP[0], XR_STOP[1]] }, lite: false, piece: { kind: 'sign', spots: { pair: { at: at(['mid', 0], ['mid', 4]), d: [10.5, 0], sides: [-1, 1] } }, post: { t: 0.2, h: 3.2 }, board: { w: 1.3, t: 0.12, y0: 2, y1: 3.1 }, band: { h: 0.2 }, cols: { post: 'iron', board: 'teal', band: 'amber' }, foot: FOOT_POST } },
  ],
};

// ── the registry ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Every district the kit can dress, and when it does: Floodlight Hill has pass 7's own builder, so the kit draws it only with
 *  city.dressKit on; a district added after it has no other builder, so its own switch is enough. */
export const DRESS_SPECS: ReadonlyArray<{ spec: DistrictDressSpec; on: () => boolean }> = [
  { spec: FLOODLIGHT_DRESS, on: () => cityDistrictDressedOn() && cityDressKitOn() },
  { spec: CROSSROADS_DRESS, on: () => cityDressCrossroadsOn() },
];
/** quality pass 11: every district that has a spec, pass 10's two first (Floodlight Hill, Crossroads Court, then the ten). */
export const ALL_DRESS_SPECS: readonly DistrictDressSpec[] = [FLOODLIGHT_DRESS, CROSSROADS_DRESS, ...DISTRICT_DRESS_11];
/** The specs whose switches are on now. quality pass 11 (city.dressAll, ships 0 = the lines above decide alone): with it on, every
 *  district that has a spec is drawn by the kit; Floodlight Hill only if pass 7's own builder is not drawing it (its switch on
 *  without city.dressKit), so it is never drawn twice. */
export function dressSpecsOn(): DistrictDressSpec[] {
  const on = (f: () => boolean): boolean => { try { return f(); } catch { return false; } };
  const rich = on(richCityOn), mine = DRESS_SPECS.filter((d) => on(d.on) && !(rich && d.spec === CROSSROADS_DRESS)).map((d) => d.spec);
  if (!on(cityDressAllOn)) return mine;
  return ALL_DRESS_SPECS.filter((s) => !(rich && s === CROSSROADS_DRESS)).filter((s) => mine.includes(s) || (s === FLOODLIGHT_DRESS ? !on(cityDistrictDressedOn) : true));
}
