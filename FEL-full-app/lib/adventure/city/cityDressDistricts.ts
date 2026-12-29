/**
 * LANTERNSIDE — THE OTHER TEN DISTRICTS, DRESSED AS DATA (quality pass 11, docs/PASS-LEDGER.md: audit Phase 11, "the other districts
 * dressed"). Pass 10 built the kit (cityDressKit.ts) and two districts (cityDressSpecs.ts). These are the ten that were left, each
 * one DistrictDressSpec: its own palette, a motif in words that comes from the district's name and what stands there (cityLayout's
 * mood line, cityBlocks' massing), rules placed with the keep-out on (`clear: true`), a phone cut on every rule that needs one, and
 * its own triangle caps. No builder code and no new piece kind: the kit's eighteen were enough.
 *
 *   market      Hearth Market       ember, brick and cream; awnings on every market row, stalls and lantern strings in the covered alleys
 *   yard        Lantern Line Yard   rail iron, signal red and green; a platform shelter between the rails, signal posts, yard lanterns
 *   soundcheck  Soundcheck Row      brick, magenta and cyan; string lights over the yard between the warehouses, amp stacks, mural bands
 *   commons     The Commons         cream stone, picnic red, leaf green; a cross of paths through every lawn, night lights, benches
 *   stormside   Stormside           wet greys and one cold blue; fence posts, bins, a cold lamp at each alley crossing (grey on purpose)
 *   dawnline    Dawnline Campus     glass blue, white and sunrise coral; a running loop round every lot, flag poles, a painted sunrise
 *   cedar       Cedar Steps         stone, moss and vermilion; a stepped path up every lot, stone lanterns in pairs, a gate at its foot
 *   harbor      Harborline          tarmac, hazard yellow, sodium orange; aisle lines and arrows, tall sodium lamps, mooring bollards
 *   skyfield    Skyfield            runway white, taxi yellow, wind-sock orange; taxi lines, low edge lights, wind socks
 *   highpine    Highpine Lift       timber, snow and lodge red; a snow trail with marker poles, log benches, a lit lodge canopy
 *
 * ONE switch for all of them: `city.dressAll` (cityDressSwitches.ts, ships 0). They are dressed only in the player's full ring, on a
 * desktop too (`reach: 'full'`), and the kit's cap is held by construction (cityDressKit.kitNearCapped).
 *
 * assumption: every colour, size, count and position here is a first guess from the layout's numbers. Nobody has seen any of it.
 * It is vertex-colour scenery built in code: not final art.
 */
import { CITY_STOPS, cityDistrictById, pieceRect, type CityCell } from './cityLayout';
import { ROAD_HALF } from './cityBlocks';
import type { DistrictDressSpec, DressPiece, DressRule, FootSpec, Pt, Spots } from './cityDressKit';

// ── small words the specs share (data helpers, no geometry) ─────────────────────────────────────────────────────────────────

const KNOB = 'city.dressAll';
type Ax = Pt['x'];
const at = (x: Ax, z: Ax): Pt => ({ x, z });
const row = (from: Pt, to: Pt, n: number): Spots => ({ row: { from, to, n, spread: 'ends' } });
const pair = (p: Pt, d: readonly [number, number], sides: readonly number[] = [-1, 1]): Spots => ({ pair: { at: p, d, sides } });
const cellsOf = (id: string): CityCell[] => (cityDistrictById(id)?.cells ?? []).map(([k, r]) => [k, r] as CityCell);
const stopOf = (id: string): readonly [number, number] => CITY_STOPS.find((s) => s.district === id)!.at;
/** A lot in map metres without cityBlocks.lotOf's call (the same numbers: the piece inside its streets). */
const lot = (k: number, r: number) => { const p = pieceRect(k, r); return { minX: p.minX + ROAD_HALF, maxX: p.maxX - ROAD_HALF, minZ: p.minZ + ROAD_HALF, maxZ: p.maxZ - ROAD_HALF }; };
type Lane = NonNullable<DistrictDressSpec['lanes']>[number];
/** Walk lines through every lot of a district: lines across the lot (at these metres from its north edge) and down it (from its west). */
const lotLanes = (cells: readonly CityCell[], across: readonly number[], down: readonly number[], half: number): Lane[] => cells.flatMap(([k, r]) => {
  const l = lot(k, r);
  return [
    ...across.map((dz): Lane => ({ a: [l.minX, l.minZ + dz], b: [l.maxX, l.minZ + dz], half })),
    ...down.map((dx): Lane => ({ a: [l.minX + dx, l.minZ], b: [l.minX + dx, l.maxZ], half })),
  ];
});
const FOOT: FootSpec = { w: 0.7, d: 0.7, dark: 0.36 };
const NONE = null;
/** The street set every district has in its own colours: a kerb round the lot, marks down the street, a crossing. */
const streets = (o: { kerb?: { w: number; h: number }; dash?: { n: number; lite: number; half: number; halfW: number }; cross?: { n: number; lite: number } }): DressRule[] => [
  ...(o.kerb ? [{ on: 'all', piece: { kind: 'kerb', w: o.kerb.w, h: o.kerb.h, col: 'kerb' } } as DressRule] : []),
  ...(o.dash ? [{ on: 'all', piece: { kind: 'laneDash', n: o.dash.n, inset: 3, half: o.dash.half, halfW: o.dash.halfW, y: 0.036, col: 'dash', streets: ['n', 'w'] }, lite: { n: o.dash.lite, streets: ['n'] } } as DressRule] : []),
  ...(o.cross ? [{ on: 'all', piece: { kind: 'crosswalk', n: o.cross.n, step: 1.5, start: 0.8, x0: 1, x1: 4.2, stripe: 0.7, y: 0.04, col: 'stripe' }, lite: { n: o.cross.lite, step: 2.4 } } as DressRule] : []),
];
/** A runner at every door; on a desktop a lantern each side too. */
const doorRule = (mat: string, pole: string, lamp: string, lanterns = true): DressRule => ({
  on: 'all', lite: { lanterns: NONE },
  piece: { kind: 'doorDress', mat: { w: 3, beyond: 1.4, y: 0.043, col: mat }, ...(lanterns ? { lanterns: { side: 4.3, out: 0.6, pole: { t: 0.12, h: 2.8 }, lamp: { s: 0.4, h: 0.5 }, cols: { pole, lamp }, foot: FOOT } } : {}) },
});
const awning = (faces: Extract<DressPiece, { kind: 'awning' }>['faces'], col: string, glow: string, o: { w?: number; y?: number; along?: number } = {}): DressPiece => {
  const w = o.w ?? 9, y = o.y ?? 3.6;
  return { kind: 'awning', faces, ...(o.along === undefined ? {} : { along: o.along }), out: 1.15, w, d: 2.3, y0: y, y1: y + 0.28, col, strip: { half: w / 2 - 0.3, y0: y - 0.18, y1: y - 0.03, out: 1.13, col: glow }, foot: { w: w + 0.4, d: 2.7, dark: 0.26 } };
};

// ── Hearth Market ───────────────────────────────────────────────────────────────────────────────────────────────────────────
// cityBlocks 'market': a 3 × 2 grid of rows with 5 m alleys: two down the lot (17.17 and 36.83 m from its west edge), one across (27 m).

const MK = {
  kerb: '#E3CFA9', dash: '#F0A63C', stripe: '#F6E6C8', runner: '#A8432B', iron: '#40332C', lamp: '#FFB85C', awnA: '#C9482E', awnB: '#E8C36A',
  counter: '#D4B88E', panel: '#7C4E36', canopy: '#B8572F', wire: '#33291F', ember: '#FF9A3D', pot: '#5A4A40', clock: '#E9C98A',
} as const;
const MK_CLOCK: readonly [number, number] = (() => { const l = lot(11, 10); return [l.minX + 27, l.minZ + 27] as const; })();
const MK_ALLEY = [17.17, 36.83] as const;
const mkStall = (face: 'n' | 's' | 'e' | 'w', canopy: string): DressPiece => ({
  kind: 'stall', face, along: 0.5, counter: { l: 2.6, d: 0.85, h: 1 }, panel: { t: 0.1, h: 2.3 }, canopy: { l: 3, d: 1.4, y0: 2.45, y1: 2.8, taper: 0.12 },
  strip: { y0: 2.26, y1: 2.4, col: 'lamp' }, cols: { counter: 'counter', panel: 'panel', canopy }, foot: { w: 3.2, d: 1.8, dark: 0.34 },
});
const mkString = (x: number, z: Ax): DressPiece => ({ kind: 'string', at: at(['min', x], z), axis: 'x', reach: 6.5, y: 4.6, n: 3, lamp: { s: 0.34, h: 0.42 }, cols: { wire: 'wire', lamp: 'lamp' } });
/** A hearth: a low iron bowl with a glowing top (the kit's lantern, short and wide). */
const mkHearth = (x: number): DressPiece => ({ kind: 'lantern', spots: pair(at(['min', x], ['min', 1.3]), [1.9, 0]), pole: { t: 0.5, h: 0.7 }, lamp: { s: 0.6, h: 0.36 }, cols: { pole: 'pot', lamp: 'ember', cap: 'pot' }, foot: { w: 0.9, d: 0.9, dark: 0.4 } });

export const MARKET_DRESS: DistrictDressSpec = {
  district: 'market', knob: KNOB, reach: 'full',
  identity: { palette: 'ember orange, brick red and cream over soot iron', motif: 'hearths and awnings: an awning on every market row, stalls and strings of lanterns in the covered alleys, a hearth bowl at each alley mouth, a clock face painted round the clock tower' },
  palette: MK, clear: true, lanes: lotLanes(cellsOf('market'), [27], MK_ALLEY, 1.2),
  maxTris: { mobile: 2500, desktop: 6400 },
  rules: [
    ...streets({ kerb: { w: 0.4, h: 0.15 }, dash: { n: 7, lite: 4, half: 0.4, halfW: 0.15 }, cross: { n: 5, lite: 3 } }),
    doorRule('runner', 'iron', 'lamp'),
    { on: ['blocks'], frame: 'each', suffix: ['00', '20'], piece: awning(['n'], 'awnA', 'lamp', { w: 8 }) },
    { on: ['blocks'], frame: 'each', suffix: ['10'], lite: false, piece: awning(['n'], 'awnB', 'lamp', { w: 8 }) },
    { on: ['blocks'], frame: 'each', suffix: ['01', '21'], lite: false, piece: awning(['s'], 'awnB', 'lamp', { w: 8 }) },
    { on: ['blocks'], frame: 'each', suffix: ['00'], piece: mkStall('e', 'canopy'), lite: { strip: NONE } },
    { on: ['blocks'], frame: 'each', suffix: ['21'], lite: false, piece: mkStall('w', 'awnA') },
    { on: ['blocks'], piece: mkString(MK_ALLEY[0], ['min', 12.25]) },
    { on: ['blocks'], lite: false, piece: mkString(MK_ALLEY[1], ['max', -12.25]) },
    { on: ['blocks'], piece: mkHearth(MK_ALLEY[0]), lite: { foot: NONE } },
    { on: ['blocks'], lite: false, piece: mkHearth(MK_ALLEY[1]) },
    // the clock tower's piece: twelve marks of a clock face in the paving round it
    { on: 'all', frame: { at: MK_CLOCK }, piece: { kind: 'rays', angles: [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330], r0: 5.6, r1: 7.6, w0: 0.22, w1: 0.22, y: 0.04, col: 'clock' }, lite: { angles: [0, 90, 180, 270] } },
  ],
};

// ── Lantern Line Yard ───────────────────────────────────────────────────────────────────────────────────────────────────────
// cityBlocks 'yard': four rails across the piece (8, 18, 28 and 38 m from the lot's north edge), a shed on the south of every other lot.

const YD = {
  kerb: '#9A9288', dash: '#D9B64C', stripe: '#CFC8BA', ballast: '#6A6259', iron: '#2E2C2A', lamp: '#FFD084', cap: '#1F1E1D', shelter: '#4B5A55', post: '#77716A',
  seat: '#6B4A32', seatBack: '#523825', sigPost: '#3A3836', sigBoard: '#C23B2E', sigBand: '#3FA65C', crate: '#8B6B45', crateTop: '#A9865A', eave: '#5C4A3E', glow: '#FFE3A6', runner: '#7F6A52',
} as const;
const ydLantern = (spots: Spots): DressPiece => ({ kind: 'lantern', spots, pole: { t: 0.14, h: 3.6 }, lamp: { s: 0.5, h: 0.6 }, cap: { s: 0.64, h: 0.18 }, cols: { pole: 'iron', lamp: 'lamp', cap: 'cap' }, foot: FOOT });

export const YARD_DRESS: DistrictDressSpec = {
  district: 'yard', knob: KNOB, reach: 'full',
  identity: { palette: 'rail iron and gravel with signal red, signal green and a sodium amber', motif: 'the Lantern Line: tall yard lanterns down the first rail, signal posts between the rails, a platform shelter with a bench, crates by the sheds' },
  palette: YD, clear: true,
  maxTris: { mobile: 1500, desktop: 3700 },
  rules: [
    ...streets({ kerb: { w: 0.4, h: 0.14 }, dash: { n: 5, lite: 3, half: 0.7, halfW: 0.12 }, cross: { n: 5, lite: 3 } }),
    doorRule('runner', 'iron', 'lamp'),
    // ballast between the rails
    { on: ['open', 'blocks'], piece: { kind: 'paving', x: [['min', 0.6], ['max', -0.6]], z: [['min', 10], ['min', 17.5]], y: 0.024, col: 'ballast' } },
    { on: ['open', 'blocks'], piece: { kind: 'paving', x: [['min', 0.6], ['max', -0.6]], z: [['min', 20], ['min', 27.5]], y: 0.024, col: 'ballast' } },
    { on: ['open', 'blocks'], lite: false, piece: { kind: 'paving', x: [['min', 0.6], ['max', -0.6]], z: [['min', 30], ['min', 37.5]], y: 0.024, col: 'ballast' } },
    { on: ['open', 'blocks'], piece: ydLantern(row(at(['min', 8], ['min', 4.4]), at(['max', -8], ['min', 4.4]), 3)), lite: { cap: NONE, spots: row(at(['min', 14], ['min', 4.4]), at(['max', -14], ['min', 4.4]), 2) } },
    // the platform shelter between the second and third rails (the kit's gate without turnstiles), a bench each side under it
    {
      on: ['open', 'blocks'],
      piece: { kind: 'gate', at: at(['mid', 0], ['min', 23.75]), w: 11, d: 3, y0: 2.9, y1: 3.12, postDx: 5, postT: 0.2, stiles: [], stile: { w: 0.4, d: 0.4, h: 1 }, strip: { half: 5.2, y0: 2.72, y1: 2.86, out: 1.52 }, cols: { canopy: 'shelter', post: 'post', stile: 'post', glow: 'glow' }, foot: { w: 11.4, d: 3.4, dark: 0.3 } },
    },
    { on: ['open', 'blocks'], lite: false, piece: { kind: 'bench', spots: pair(at(['mid', 0], ['min', 23.75]), [2.6, 0]), seat: { w: 0.55, l: 2, y0: 0.38, y1: 0.48 }, back: { off: 0.25, t: 0.08, y1: 0.95 }, cols: { seat: 'seat', back: 'seatBack' }, foot: { w: 1, d: 2.3, dark: 0.4 } } },
    // signal posts between the first and second rails: a red board, a green band
    { on: ['open', 'blocks'], lite: { spots: { at: at(['mid', 0], ['min', 13.75]) } }, piece: { kind: 'sign', spots: row(at(['min', 12], ['min', 13.75]), at(['max', -12], ['min', 13.75]), 2), post: { t: 0.16, h: 3.4 }, board: { w: 0.7, t: 0.12, y0: 2.5, y1: 3.3 }, band: { h: 0.22 }, cols: { post: 'sigPost', board: 'sigBoard', band: 'sigBand' }, foot: FOOT } },
    // crates on the open lots' south side; the sheds' eaves toward the rails
    { on: ['open'], lite: { spots: { at: at(['max', -7], ['max', -6]) } }, piece: { kind: 'planter', spots: pair(at(['mid', 0], ['max', -6]), [20, 0]), base: { s: 1.3, h: 0.9 }, bush: { s: 1, y1: 1.6, taper: 0.04 }, cols: { base: 'crate', bush: 'crateTop' }, foot: { w: 1.8, d: 1.8, dark: 0.4 } } },
    { on: ['blocks'], frame: 'each', suffix: ['shed'], piece: awning(['n'], 'eave', 'glow', { w: 12, y: 3.2 }) },
    { on: ['blocks'], frame: 'each', suffix: ['shed'], lite: false, piece: { kind: 'plinth', t: 0.2, h: 0.8, col: 'post' } },
  ],
};

// ── Soundcheck Row ──────────────────────────────────────────────────────────────────────────────────────────────────────────
// cityBlocks 'warehouses': two warehouses a lot, an 8 m yard across the lot between them (27 m from its north edge).

const SR = {
  kerb: '#B9A79C', dash: '#E84FA0', stripe: '#F2E4EA', runner: '#C2338A', neonA: '#FF4FB3', neonB: '#39D5E0', wire: '#241C24', bulb: '#FFE08A',
  amp: '#1E1B22', ampGrille: '#55505C', awn: '#5A2A7E', awnB: '#1F6F7A', post: '#3A3038', board: '#7C2BD0', band: '#F5D23C', iron: '#2B2530', lamp: '#FFC9E8',
} as const;
const srString = (x: number): DressPiece => ({ kind: 'string', at: at(['min', x], ['mid', 0]), axis: 'z', reach: 7.5, y: 5.4, n: 4, lamp: { s: 0.32, h: 0.4 }, cols: { wire: 'wire', lamp: 'bulb' } });
/** An amp stack: the kit's planter, a tall dark box with a grille block on top. */
const srAmps = (x: Ax, sides: readonly number[]): DressPiece => ({ kind: 'planter', spots: pair(at(x, ['mid', 0]), [0, 2.9], sides), base: { s: 0.9, h: 1.3 }, bush: { s: 0.8, y1: 1.9, taper: 0.05 }, cols: { base: 'amp', bush: 'ampGrille' }, foot: { w: 1.3, d: 1.3, dark: 0.42 } });

export const SOUNDCHECK_DRESS: DistrictDressSpec = {
  district: 'soundcheck', knob: KNOB, reach: 'full',
  identity: { palette: 'old brick and charcoal with magenta, violet and cyan neon and warm bulbs', motif: 'string lights over the yard between the warehouses, amp stacks against the walls, two mural bands painted down the yard, neon canopies over the studio doors, poster boards at the yard mouths' },
  palette: SR, clear: true, lanes: lotLanes(cellsOf('soundcheck'), [27], [], 1.4),
  maxTris: { mobile: 1700, desktop: 6800 },
  rules: [
    ...streets({ kerb: { w: 0.4, h: 0.15 }, dash: { n: 6, lite: 3, half: 0.6, halfW: 0.14 }, cross: { n: 5, lite: 3 } }),
    doorRule('runner', 'iron', 'lamp', false),
    { on: ['blocks'], piece: { kind: 'paving', x: [['min', 2], ['max', -2]], z: [['mid', -3.1], ['mid', -2.3]], y: 0.03, col: 'neonA' } },
    { on: ['blocks'], piece: { kind: 'paving', x: [['min', 2], ['max', -2]], z: [['mid', 2.3], ['mid', 3.1]], y: 0.03, col: 'neonB' } },
    { on: ['blocks'], piece: srString(27) },
    { on: ['blocks'], piece: srString(13.5) },
    { on: ['blocks'], lite: false, piece: srString(40.5) },
    { on: ['blocks'], piece: srAmps(['min', 7], [-1, 1]), lite: { spots: pair(at(['min', 7], ['mid', 0]), [0, 2.9], [-1]), foot: NONE } },
    { on: ['blocks'], lite: false, piece: srAmps(['max', -7], [-1, 1]) },
    { on: ['blocks'], frame: 'each', suffix: ['00'], piece: awning(['n'], 'awn', 'neonA', { w: 10, y: 4 }) },
    { on: ['blocks'], frame: 'each', suffix: ['01'], piece: awning(['s'], 'awnB', 'neonB', { w: 10, y: 4 }) },
    { on: ['blocks'], frame: 'each', suffix: ['00'], lite: false, piece: awning(['s'], 'awnB', 'neonB', { w: 6, y: 3.4, along: 0.3 }) },
    { on: ['blocks'], frame: 'each', suffix: ['01'], lite: false, piece: awning(['n'], 'awn', 'neonA', { w: 6, y: 3.4, along: 0.7 }) },
    { on: ['blocks'], lite: false, piece: { kind: 'sign', spots: pair(at(['min', 1.4], ['mid', 0]), [0, 2.9]), post: { t: 0.16, h: 2.9 }, board: { w: 1.2, t: 0.1, y0: 1.5, y1: 2.8 }, band: { h: 0.16 }, cols: { post: 'post', board: 'board', band: 'band' }, foot: FOOT } },
  ],
};

// ── The Commons ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
// cityBlocks 'park': a lawn on every lot with five big trees (seeded), a pavilion in the middle of every third lot.

const CM = {
  kerb: '#E6DDC8', dash: '#F3EFDF', stripe: '#FBF7EA', path: '#C9B48C', pathEdge: '#A8946E', runner: '#B99F73', iron: '#3D4A3C', lamp: '#FFF0B8', cap: '#2C352B',
  seat: '#A8322B', seatBack: '#84261F', pot: '#D9D2C0', flower: '#E86A8A', blanket: '#D8433B', blanketB: '#F4EFE2', shell: '#F1ECE0', glow: '#FFF6D2', stone: '#B4AC9A',
} as const;
const cmLantern = (spots: Spots): DressPiece => ({ kind: 'lantern', spots, pole: { t: 0.12, h: 3.2 }, lamp: { s: 0.5, h: 0.5 }, cap: { s: 0.6, h: 0.14 }, cols: { pole: 'iron', lamp: 'lamp', cap: 'cap' }, foot: FOOT });
const cmBench = (z: Ax, sides: readonly number[]): DressPiece => ({ kind: 'bench', spots: pair(at(['mid', 0], z), [2.4, 0], sides), seat: { w: 0.55, l: 2.2, y0: 0.38, y1: 0.48 }, back: { off: 0.25, t: 0.08, y1: 0.96 }, cols: { seat: 'seat', back: 'seatBack' }, foot: { w: 1, d: 2.5, dark: 0.38 } });
const cmFlowers = (z: Ax): DressPiece => ({ kind: 'planter', spots: pair(at(['mid', 0], z), [2.7, 0]), base: { s: 1.1, h: 0.5 }, bush: { s: 1, y1: 1.05, taper: 0.35 }, cols: { base: 'pot', bush: 'flower' }, foot: { w: 1.5, d: 1.5, dark: 0.36 } });

export const COMMONS_DRESS: DistrictDressSpec = {
  district: 'commons', knob: KNOB, reach: 'full',
  identity: { palette: 'cream stone and path gravel with picnic red, flower pink and a pale night light', motif: 'paths and picnics: a cross of gravel paths through every lawn, night lights on poles where the paths meet, red benches along them, flower boxes at the path ends, picnic blankets on the grass, a lit canopy on each pavilion' },
  palette: CM, clear: true, lanes: lotLanes(cellsOf('commons'), [27], [27], 1.5),
  maxTris: { mobile: 2300, desktop: 10600 },
  rules: [
    ...streets({ kerb: { w: 0.42, h: 0.14 }, dash: { n: 5, lite: 3, half: 0.5, halfW: 0.12 }, cross: { n: 5, lite: 3 } }),
    doorRule('runner', 'iron', 'lamp'),
    { on: ['open', 'blocks'], piece: { kind: 'paving', x: [['mid', -1.3], ['mid', 1.3]], z: [['min', 0.5], ['max', -0.5]], y: 0.026, col: 'path' } },
    { on: ['open', 'blocks'], piece: { kind: 'paving', x: [['min', 0.5], ['max', -0.5]], z: [['mid', -1.3], ['mid', 1.3]], y: 0.027, col: 'path' } },
    { on: ['open'], lite: false, piece: { kind: 'rays', at: at(['mid', 0], ['mid', 0]), angles: [45, 135, 225, 315], r0: 1.6, r1: 3.4, w0: 0.7, w1: 0.08, y: 0.03, col: 'pathEdge' } },
    { on: ['open'], piece: cmLantern(pair(at(['mid', 0], ['mid', 0]), [2.3, 2.3])), lite: { cap: NONE } },
    { on: ['open'], lite: false, piece: cmLantern(pair(at(['mid', 0], ['mid', 0]), [2.3, -2.3])) },
    { on: ['open', 'blocks'], piece: cmBench(['min', 11], [-1, 1]), lite: { spots: pair(at(['mid', 0], ['min', 11]), [2.4, 0], [-1]) } },
    { on: ['open', 'blocks'], lite: false, piece: cmBench(['max', -11], [-1, 1]) },
    { on: ['open', 'blocks'], piece: cmFlowers(['min', 2.4]), lite: { foot: NONE } },
    { on: ['open', 'blocks'], lite: false, piece: cmFlowers(['max', -2.4]) },
    // picnic blankets on the grass (paint)
    { on: ['open'], piece: { kind: 'paving', x: [['min', 11], ['min', 13.6]], z: [['max', -15], ['max', -12.8]], y: 0.022, col: 'blanket' } },
    { on: ['open'], lite: false, piece: { kind: 'paving', x: [['max', -14.6], ['max', -12]], z: [['min', 13], ['min', 15.2]], y: 0.022, col: 'blanketB' } },
    // the pavilions (the bandshell's kin): a lit canopy front and back, a stone foot, a night light each side of the front
    { on: ['blocks'], frame: 'each', suffix: ['pav'], piece: awning(['s'], 'shell', 'glow', { w: 12, y: 3.3 }) },
    { on: ['blocks'], frame: 'each', suffix: ['pav'], lite: false, piece: awning(['n'], 'shell', 'glow', { w: 12, y: 3.3 }) },
    { on: ['blocks'], frame: 'each', suffix: ['pav'], lite: false, piece: { kind: 'plinth', t: 0.2, h: 0.5, col: 'stone' } },
    { on: ['blocks'], frame: 'each', suffix: ['pav'], piece: cmLantern(pair(at(['mid', 0], ['max', 3]), [7.4, 0])), lite: { cap: NONE } },
  ],
};

// ── Stormside ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
// cityBlocks 'lowrise': four flats a lot, 7 m alleys in a cross through its middle. The mood line asks for grey until Chapter 2
// "plays the colour back", so this palette is grey on purpose, with one cold blue and one worn yellow.

const ST = {
  kerb: '#8E9399', dash: '#B9B4A0', stripe: '#A9ADB2', runner: '#5F6A78', puddle: '#4A5562', steel: '#9BA3AD', bin: '#3F4A44', binLid: '#56635C',
  awn: '#3D5A7A', awnB: '#566170', cold: '#CFE4FF', iron: '#33373C', cap: '#26292D', lamp: '#DCEBFF', box: '#C7B24A',
} as const;
const stPosts = (from: Pt, to: Pt, n: number): DressPiece => ({ kind: 'bollard', spots: row(from, to, n), s: 0.12, h: 2.2, taper: 0, col: 'steel' });
const stBin = (z: Ax, sides: readonly number[]): DressPiece => ({ kind: 'planter', spots: pair(at(['mid', 0], z), [2.5, 0], sides), base: { s: 1.2, h: 1.05 }, bush: { s: 1.2, y1: 1.2, taper: 0.08 }, cols: { base: 'bin', bush: 'binLid' }, foot: { w: 1.7, d: 1.7, dark: 0.44 } });
const ST_STOP = stopOf('stormside');

export const STORMSIDE_DRESS: DistrictDressSpec = {
  district: 'stormside', knob: KNOB, reach: 'full',
  identity: { palette: 'wet asphalt greys with one cold blue and one worn yellow', motif: 'chain-link and puddles: rows of fence posts along the alley walls, bins, puddles in the alley crossings, a cold lamp at each crossing, a yellow box painted at the bus stop; kept grey on purpose' },
  palette: ST, clear: true,
  maxTris: { mobile: 1700, desktop: 7300 },
  rules: [
    ...streets({ kerb: { w: 0.38, h: 0.13 }, dash: { n: 4, lite: 2, half: 0.9, halfW: 0.1 }, cross: { n: 4, lite: 3 } }),
    doorRule('runner', 'iron', 'lamp', false),
    { on: ['blocks'], piece: { kind: 'paving', x: [['mid', -2.4], ['mid', 1.2]], z: [['mid', -1], ['mid', 1.9]], y: 0.024, col: 'puddle' } },
    { on: ['blocks'], lite: false, piece: { kind: 'paving', x: [['mid', 0.6], ['mid', 2.6]], z: [['min', 9], ['min', 11.4]], y: 0.024, col: 'puddle' } },
    { on: ['blocks'], piece: stPosts(at(['min', 3], ['mid', -3.2]), at(['min', 21], ['mid', -3.2]), 5), lite: { spots: row(at(['min', 3], ['mid', -3.2]), at(['min', 21], ['mid', -3.2]), 3) } },
    { on: ['blocks'], lite: false, piece: stPosts(at(['max', -21], ['mid', 3.2]), at(['max', -3], ['mid', 3.2]), 5) },
    { on: ['blocks'], piece: stBin(['min', 8], [-1]) },
    { on: ['blocks'], lite: false, piece: stBin(['max', -8], [1]) },
    { on: ['blocks'], piece: { kind: 'lantern', spots: pair(at(['mid', 0], ['mid', 0]), [2.7, 2.7]), pole: { t: 0.12, h: 3.4 }, lamp: { s: 0.5, h: 0.22 }, cap: { s: 0.56, h: 0.1 }, cols: { pole: 'iron', lamp: 'cold', cap: 'cap' }, foot: FOOT }, lite: { cap: NONE, spots: pair(at(['mid', 0], ['mid', 0]), [2.7, 2.7], [-1]) } },
    { on: ['blocks'], frame: 'each', suffix: ['00'], piece: awning(['n'], 'awn', 'cold', { w: 8, y: 3.2 }) },
    { on: ['blocks'], frame: 'each', suffix: ['11'], lite: false, piece: awning(['s'], 'awnB', 'cold', { w: 8, y: 3.2 }) },
    // the bus stop: a yellow box on the road (paint)
    { on: 'all', frame: { at: ST_STOP }, piece: { kind: 'paving', x: [['mid', -3], ['mid', 3]], z: [['mid', -3], ['mid', -2.7]], y: 0.044, col: 'box' } },
    { on: 'all', frame: { at: ST_STOP }, piece: { kind: 'paving', x: [['mid', -3], ['mid', 3]], z: [['mid', 2.7], ['mid', 3]], y: 0.044, col: 'box' } },
    { on: 'all', frame: { at: ST_STOP }, piece: { kind: 'paving', x: [['mid', -3], ['mid', -2.7]], z: [['mid', -2.7], ['mid', 2.7]], y: 0.044, col: 'box' } },
    { on: 'all', frame: { at: ST_STOP }, piece: { kind: 'paving', x: [['mid', 2.7], ['mid', 3]], z: [['mid', -2.7], ['mid', 2.7]], y: 0.044, col: 'box' } },
  ],
};

// ── Dawnline Campus ─────────────────────────────────────────────────────────────────────────────────────────────────────────
// cityBlocks 'campus': a hall on the west of every lot (4..30 m across, 6..44 m down), a second block or a lawn on the east.

const DL = {
  kerb: '#EEF3F5', dash: '#FFB37A', stripe: '#FFFFFF', runner: '#F08A6A', track: '#C85A46', chalk: '#FBEDE6', sun: '#FFC857', sunB: '#FF9B6B',
  pole: '#C9D3DA', flagA: '#FF8E6E', flagB: '#6FC3E8', seat: '#DCE6EC', seatBack: '#9DB4C2', rack: '#8FA4B2', glass: '#BFE4F2', glow: '#FFF1D6',
  pot: '#F3F6F8', bush: '#63B36A', plinth: '#D5DEE4', iron: '#7E909C', lamp: '#FFE2B0',
} as const;
const dlBand = (x: readonly [Ax, Ax], z: readonly [Ax, Ax], col: string, y: number): DressPiece => ({ kind: 'paving', x, z, y, col });

export const DAWNLINE_DRESS: DistrictDressSpec = {
  district: 'dawnline', knob: KNOB, reach: 'full',
  identity: { palette: 'glass blue and clean white with sunrise coral, peach and gold', motif: 'the running loop and the sunrise: a track-red lane painted round every lot with a chalk line in it, a sunrise painted from the east edge, flag poles in coral and sky blue, a glass canopy on each hall, bike posts' },
  palette: DL, clear: true,
  maxTris: { mobile: 1800, desktop: 9800 },
  rules: [
    ...streets({ kerb: { w: 0.4, h: 0.14 }, dash: { n: 6, lite: 3, half: 0.6, halfW: 0.12 }, cross: { n: 5, lite: 3 } }),
    doorRule('runner', 'iron', 'lamp'),
    // the running loop (paint): four bands inside the kerb, a chalk line down the north and south ones
    { on: ['blocks', 'open'], piece: dlBand([['min', 0.8], ['max', -0.8]], [['min', 0.8], ['min', 2.6]], 'track', 0.024) },
    { on: ['blocks', 'open'], piece: dlBand([['min', 0.8], ['max', -0.8]], [['max', -2.6], ['max', -0.8]], 'track', 0.024) },
    { on: ['blocks', 'open'], piece: dlBand([['min', 0.8], ['min', 2.6]], [['min', 2.6], ['max', -2.6]], 'track', 0.024) },
    { on: ['blocks', 'open'], piece: dlBand([['max', -2.6], ['max', -0.8]], [['min', 2.6], ['max', -2.6]], 'track', 0.024) },
    { on: ['blocks', 'open'], lite: false, piece: dlBand([['min', 2.6], ['max', -2.6]], [['min', 1.64], ['min', 1.76]], 'chalk', 0.028) },
    { on: ['blocks', 'open'], lite: false, piece: dlBand([['min', 2.6], ['max', -2.6]], [['max', -1.76], ['max', -1.64]], 'chalk', 0.028) },
    // the sunrise: rays fanning west from the lot's east edge
    { on: ['blocks', 'open'], piece: { kind: 'rays', at: at(['max', -2.8], ['mid', -14]), angles: [225, 247.5, 270, 292.5, 315], r0: 0.8, r1: 4.6, w0: 0.5, w1: 0.06, y: 0.03, col: 'sun' }, lite: { angles: [225, 270, 315] } },
    { on: ['blocks', 'open'], lite: false, piece: { kind: 'rays', at: at(['max', -2.8], ['mid', -14]), angles: [236, 258.5, 281.5, 304], r0: 0.8, r1: 3, w0: 0.36, w1: 0.05, y: 0.03, col: 'sunB' } },
    { on: ['blocks', 'open'], lite: { spots: row(at(['min', 10], ['max', -4.2]), at(['max', -10], ['max', -4.2]), 3), foot: NONE }, piece: { kind: 'pole', spots: row(at(['min', 8], ['max', -4.2]), at(['max', -8], ['max', -4.2]), 4), t: 0.12, h: 5.4, col: 'pole', banner: { dx: 0.5, w: 0.84, d: 0.05, y0: 3.4, y1: 5.2, cols: ['flagA', 'flagB'] }, foot: FOOT } },
    { on: ['blocks'], frame: 'each', suffix: ['a'], piece: awning(['e'], 'glass', 'glow', { w: 8, y: 3.2, along: 0.24 }) },
    { on: ['blocks'], frame: 'each', suffix: ['a'], lite: false, piece: { kind: 'plinth', t: 0.2, h: 0.6, col: 'plinth' } },
    { on: ['blocks'], frame: 'each', suffix: ['a'], lite: { spots: pair(at(['max', 3], ['min', 5]), [0, 1.6], [1]) }, piece: { kind: 'bench', spots: pair(at(['max', 3], ['min', 5]), [0, 1.6]), seat: { w: 0.55, l: 2, y0: 0.38, y1: 0.48 }, back: { off: 0.25, t: 0.08, y1: 0.95 }, cols: { seat: 'seat', back: 'seatBack' }, foot: { w: 1, d: 2.3, dark: 0.34 } } },
    { on: ['blocks'], frame: 'each', suffix: ['a'], lite: false, piece: { kind: 'planter', spots: pair(at(['max', 1.2], ['min', 9.2]), [0, 5.2]), base: { s: 0.9, h: 0.5 }, bush: { s: 0.8, y1: 1.2, taper: 0.4 }, cols: { base: 'pot', bush: 'bush' }, foot: { w: 1.3, d: 1.3, dark: 0.34 } } },
    // bike posts along the north side, east of the hall
    { on: ['blocks'], lite: false, piece: { kind: 'bollard', spots: row(at(['min', 33], ['min', 4]), at(['min', 49], ['min', 4]), 5), s: 0.16, h: 0.9, taper: 0.1, col: 'rack' } },
  ],
};

// ── Cedar Steps ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
// cityBlocks 'grove': nine cedars a lot (seeded), a hall in the middle of every third lot (14..40 m across, 16..38 m down).

const CS = {
  kerb: '#A7A396', dash: '#C8C2B0', runner: '#8F8A7B', gravel: '#B7AF9C', step: '#8D897E', torii: '#C8442C', toriiPost: '#A83822', glow: '#FFE9C2',
  stone: '#77756D', paper: '#FFEED0', roof: '#4E4B45', seat: '#6A675F', seatBack: '#55524B', rock: '#5E625A', moss: '#5F8748', eave: '#6B3B2A', iron: '#44413C', lamp: '#FFE0A8',
} as const;
const csLantern = (z: Ax): DressPiece => ({ kind: 'lantern', spots: pair(at(['mid', 0], z), [2.5, 0]), pole: { t: 0.3, h: 1.1 }, lamp: { s: 0.46, h: 0.4 }, cap: { s: 0.74, h: 0.24 }, cols: { pole: 'stone', lamp: 'paper', cap: 'roof' }, foot: { w: 0.9, d: 0.9, dark: 0.38 } });
const csStep = (z: number): DressRule => ({ on: ['open', 'blocks'], piece: { kind: 'paving', x: [['mid', -1.7], ['mid', 1.7]], z: [['min', z], ['min', z + 0.6]], y: 0.032, col: 'step' } });

export const CEDAR_DRESS: DistrictDressSpec = {
  district: 'cedar', knob: KNOB, reach: 'full',
  identity: { palette: 'weathered stone and moss with one vermilion and a paper-lantern white', motif: 'stone steps and lanterns: a gravel path with stone steps up the middle of every lot, stone lanterns in pairs along it, a vermilion gate at its foot, mossy rocks, stepping stones down the gravel streets' },
  palette: CS, clear: true, lanes: lotLanes(cellsOf('cedar'), [], [27], 1.5),
  maxTris: { mobile: 2100, desktop: 7800 },
  rules: [
    { on: 'all', piece: { kind: 'kerb', w: 0.44, h: 0.12, col: 'kerb' } },
    // stepping stones down the middle of the gravel streets
    { on: 'all', piece: { kind: 'laneDash', n: 8, inset: 3, half: 0.5, halfW: 0.5, y: 0.036, col: 'dash', streets: ['n', 'w'] }, lite: { n: 4, streets: ['n'] } },
    doorRule('runner', 'iron', 'lamp'),
    { on: ['open', 'blocks'], piece: { kind: 'paving', x: [['mid', -1.2], ['mid', 1.2]], z: [['min', 0.5], ['max', -0.5]], y: 0.026, col: 'gravel' } },
    csStep(6), csStep(12), csStep(42), csStep(48),
    { ...csStep(18), on: ['open'], lite: false }, { ...csStep(24), on: ['open'], lite: false }, { ...csStep(30), on: ['open'], lite: false }, { ...csStep(36), on: ['open'], lite: false },
    // the gate at the foot of the path (the kit's gate without turnstiles)
    {
      on: ['open', 'blocks'],
      piece: { kind: 'gate', at: at(['mid', 0], ['max', -3.4]), w: 5.6, d: 0.5, y0: 3.5, y1: 3.86, postDx: 2.2, postT: 0.32, stiles: [], stile: { w: 0.3, d: 0.3, h: 1 }, strip: { half: 1.9, y0: 3.3, y1: 3.42, out: 0.27 }, cols: { canopy: 'torii', post: 'toriiPost', stile: 'toriiPost', glow: 'glow' }, foot: { w: 5.8, d: 1.2, dark: 0.3 } },
    },
    { on: ['open', 'blocks'], piece: csLantern(['max', -9]), lite: { cap: NONE } },
    { on: ['open', 'blocks'], lite: false, piece: csLantern(['min', 9]) },
    { on: ['open'], lite: false, piece: csLantern(['mid', 0]) },
    { on: ['open'], lite: false, piece: { kind: 'bench', spots: pair(at(['mid', 0], ['mid', -7]), [3.2, 0]), seat: { w: 0.6, l: 1.8, y0: 0.3, y1: 0.46 }, back: { off: 0.27, t: 0.1, y1: 0.6 }, cols: { seat: 'seat', back: 'seatBack' }, foot: { w: 1, d: 2.1, dark: 0.36 } } },
    { on: ['open', 'blocks'], lite: { spots: { at: at(['min', 7], ['max', -7]) } }, piece: { kind: 'planter', spots: pair(at(['mid', 0], ['max', -7]), [20, 0]), base: { s: 1.5, h: 0.5 }, bush: { s: 1.2, y1: 0.95, taper: 0.5 }, cols: { base: 'rock', bush: 'moss' }, foot: { w: 2, d: 2, dark: 0.36 } } },
    // the halls: a deep eave to the path, and to the north on a desktop (no stone foot: the path runs to the hall's door)
    { on: ['blocks'], frame: 'each', suffix: ['hall'], piece: awning(['s'], 'eave', 'glow', { w: 12, y: 3.3 }) },
    { on: ['blocks'], frame: 'each', suffix: ['hall'], lite: false, piece: awning(['n'], 'eave', 'glow', { w: 12, y: 3.3 }) },
  ],
};

// ── Harborline ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
// cityBlocks 'docks': container stacks in three rows (4..10, 20..26 and 36..42 m down the lot), aisles between them (15 and 31 m).

const HB = {
  kerb: '#8B8D8E', dash: '#F2C230', stripe: '#E4E6E8', runner: '#5C6770', hazard: '#F5B921', arrow: '#F0EEE6', iron: '#2A2D31', sodium: '#FFA43A', cap: '#1D2023',
  moor: '#3A3E44', post: '#555B63', board: '#1F5E8A', band: '#F7D046', drum: '#B4462E', drumTop: '#8C3421', lamp: '#FFC27A',
} as const;
const hbLamp = (x: number, z: number): DressPiece => ({ kind: 'lantern', spots: { at: at(['min', x], ['min', z]) }, pole: { t: 0.18, h: 5.4 }, lamp: { s: 0.8, h: 0.28 }, cap: { s: 0.9, h: 0.12 }, cols: { pole: 'iron', lamp: 'sodium', cap: 'cap' }, foot: { w: 1, d: 1, dark: 0.4 } });
const hbLine = (z: number): DressRule => ({ on: ['blocks', 'open'], piece: { kind: 'paving', x: [['min', 1], ['max', -1]], z: [['min', z - 0.16], ['min', z + 0.16]], y: 0.03, col: 'hazard' } });
const hbArrow = (z: number, lite: false | undefined): DressRule => ({ on: ['blocks', 'open'], ...(lite === false ? { lite } : {}), piece: { kind: 'rays', at: at(['min', 5], ['min', z]), angles: [235, 305], r0: 0, r1: 2.2, w0: 0.28, w1: 0.28, y: 0.032, col: 'arrow' } });

export const HARBOR_DRESS: DistrictDressSpec = {
  district: 'harbor', knob: KNOB, reach: 'full',
  identity: { palette: 'tarmac and steel with hazard yellow, sodium orange and one dock blue', motif: 'hazard paint and sodium lights: a yellow line and a white arrow down each aisle between the container rows, tall sodium lamps, mooring bollards along the south side, oil drums, numbered boards (no words)' },
  palette: HB, clear: true,
  maxTris: { mobile: 1300, desktop: 5800 },
  rules: [
    ...streets({ kerb: { w: 0.4, h: 0.14 }, dash: { n: 6, lite: 3, half: 0.8, halfW: 0.12 }, cross: { n: 5, lite: 3 } }),
    doorRule('runner', 'iron', 'lamp'),
    hbLine(15), hbLine(31), hbArrow(15, undefined), hbArrow(31, false),
    { on: ['blocks', 'open'], piece: hbLamp(18, 11.4), lite: { cap: NONE } },
    { on: ['blocks', 'open'], lite: false, piece: hbLamp(36, 27.4) },
    { on: ['blocks', 'open'], piece: { kind: 'bollard', spots: row(at(['min', 7], ['max', -1.4]), at(['max', -7], ['max', -1.4]), 5), s: 0.5, h: 0.6, taper: 0.3, col: 'moor', foot: FOOT }, lite: { foot: NONE, spots: row(at(['min', 7], ['max', -1.4]), at(['max', -7], ['max', -1.4]), 3) } },
    { on: ['blocks', 'open'], lite: false, piece: { kind: 'sign', spots: { at: at(['min', 1.7], ['min', 31]) }, post: { t: 0.18, h: 3 }, board: { w: 1.2, t: 0.1, y0: 1.9, y1: 2.9 }, band: { h: 0.2 }, cols: { post: 'post', board: 'board', band: 'band' }, foot: FOOT } },
    { on: ['blocks', 'open'], lite: false, piece: { kind: 'planter', spots: pair(at(['max', -2.4], ['min', 15]), [0, 1.3]), base: { s: 0.7, h: 0.9 }, bush: { s: 0.7, y1: 0.96, taper: 0.2 }, cols: { base: 'drum', bush: 'drumTop' }, foot: { w: 1, d: 1, dark: 0.4 } } },
  ],
};

// ── Skyfield ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// cityBlocks 'airfield': open grass; the runway crosses row 3 (17..37 m down each of its lots); a tower and a hangar.

const SF = {
  kerb: '#C9D2C2', dash: '#F4D03F', runner: '#9FB3C4', taxi: '#F6D84A', bar: '#F9F9F4', mark: '#FDFDF8', mast: '#D6DADF', sockA: '#FF7A2E', sockB: '#FFF4E8',
  stub: '#5B6570', blue: '#8FC8FF', post: '#7C8794', board: '#C7372F', band: '#FBE27A', plinth: '#AEB4BB', iron: '#69727C', lamp: '#DDEEFF',
} as const;
const SF_RUNWAY: CityCell[] = cellsOf('skyfield').filter(([, r]) => r === 3);
/** A low edge light: the kit's lantern, ankle high, no cap. */
const sfLights = (spots: Spots): DressPiece => ({ kind: 'lantern', spots, pole: { t: 0.1, h: 0.34 }, lamp: { s: 0.3, h: 0.22 }, cols: { pole: 'stub', lamp: 'blue', cap: 'stub' } });
const sfSock = (p: Pt): DressPiece => ({ kind: 'pole', spots: { at: p }, t: 0.12, h: 5.2, col: 'mast', banner: { dx: 0.72, w: 1.3, d: 0.16, y0: 4.5, y1: 4.96, cols: ['sockA', 'sockB'] }, foot: FOOT });

export const SKYFIELD_DRESS: DistrictDressSpec = {
  district: 'skyfield', knob: KNOB, reach: 'full',
  identity: { palette: 'runway white and taxi yellow over grass, wind-sock orange, a pale blue edge light', motif: 'big sky, low paint: a taxi line and a hold bar across every lot, low blue edge lights along it, wind socks on tall masts, centre marks and edge lights down the runway, red marker boards (no words)' },
  palette: SF, clear: true,
  maxTris: { mobile: 1300, desktop: 8200 },
  rules: [
    { on: 'all', piece: { kind: 'kerb', w: 0.3, h: 0.08, col: 'kerb' } },
    { on: 'all', piece: { kind: 'laneDash', n: 5, inset: 4, half: 1.2, halfW: 0.1, y: 0.036, col: 'dash', streets: ['n', 'w'] }, lite: { n: 3, streets: ['n'] } },
    doorRule('runner', 'iron', 'lamp'),
    // every lot off the runway: the taxi line, a hold bar, edge lights, wind socks, a marker board
    { on: ['open', 'blocks'], except: SF_RUNWAY, piece: { kind: 'paving', x: [['mid', -0.2], ['mid', 0.2]], z: [['min', 0.4], ['max', -0.4]], y: 0.03, col: 'taxi' } },
    { on: ['open', 'blocks'], except: SF_RUNWAY, piece: { kind: 'paving', x: [['mid', -4], ['mid', 4]], z: [['min', 3], ['min', 3.5]], y: 0.031, col: 'bar' } },
    { on: ['open', 'blocks'], except: SF_RUNWAY, piece: sfLights(row(at(['mid', 2], ['min', 7]), at(['mid', 2], ['max', -7]), 4)), lite: { spots: row(at(['mid', 2], ['min', 13]), at(['mid', 2], ['max', -13]), 2) } },
    { on: ['open', 'blocks'], except: SF_RUNWAY, lite: false, piece: sfLights(row(at(['mid', -2], ['min', 7]), at(['mid', -2], ['max', -7]), 4)) },
    { on: ['open', 'blocks'], except: SF_RUNWAY, piece: sfSock(at(['min', 9], ['min', 9])) },
    { on: ['open', 'blocks'], except: SF_RUNWAY, lite: false, piece: sfSock(at(['max', -9], ['max', -9])) },
    { on: ['open', 'blocks'], except: SF_RUNWAY, lite: false, piece: { kind: 'sign', spots: { at: at(['mid', -7], ['min', 3.2]) }, post: { t: 0.14, h: 1.5 }, board: { w: 1.1, t: 0.1, y0: 0.7, y1: 1.4 }, band: { h: 0.14 }, cols: { post: 'post', board: 'board', band: 'band' }, foot: FOOT } },
    // the runway's lots: centre marks, edge lights just off both edges
    { on: ['open', 'blocks'], cells: SF_RUNWAY, piece: { kind: 'paving', x: [['min', 5], ['min', 21]], z: [['mid', -0.45], ['mid', 0.45]], y: 0.044, col: 'mark' } },
    { on: ['open', 'blocks'], cells: SF_RUNWAY, piece: { kind: 'paving', x: [['max', -21], ['max', -5]], z: [['mid', -0.45], ['mid', 0.45]], y: 0.044, col: 'mark' } },
    { on: ['open', 'blocks'], cells: SF_RUNWAY, piece: sfLights(row(at(['min', 6], ['min', 16]), at(['max', -6], ['min', 16]), 4)), lite: { spots: row(at(['min', 12], ['min', 16]), at(['max', -12], ['min', 16]), 2) } },
    { on: ['open', 'blocks'], cells: SF_RUNWAY, piece: sfLights(row(at(['min', 6], ['max', -16]), at(['max', -6], ['max', -16]), 4)), lite: { spots: row(at(['min', 12], ['max', -16]), at(['max', -12], ['max', -16]), 2) } },
    // the tower: a foot (the hangar stands across a street, so the rule would leave most of its foot out: it gets none)
    { on: ['blocks'], frame: 'each', suffix: ['tower'], lite: false, piece: { kind: 'plinth', t: 0.25, h: 0.7, col: 'plinth' } },
  ],
};

// ── Highpine Lift ───────────────────────────────────────────────────────────────────────────────────────────────────────────
// cityBlocks 'lift': the base station on the south lots (10..44 m across, 10..32 m down), pines on the others, a pylon in the east lots.

const HP = {
  kerb: '#8A6A48', dash: '#EEF4F6', stripe: '#F7FAFB', runner: '#DCE8EC', snow: '#F2F7F9', pole: '#6B4E34', flagA: '#D23C2E', flagB: '#F5F2EA',
  log: '#7B5638', logBack: '#5E4129', pile: '#93693F', pileTop: '#B08A5C', lodge: '#B2322A', amber: '#FFCB7A', timber: '#5A4330', iron: '#4A3A2C', lamp: '#FFD79A', cap: '#3B2D22',
} as const;
const hpLantern = (spots: Spots): DressPiece => ({ kind: 'lantern', spots, pole: { t: 0.16, h: 2.4 }, lamp: { s: 0.46, h: 0.5 }, cap: { s: 0.62, h: 0.2 }, cols: { pole: 'iron', lamp: 'lamp', cap: 'cap' }, foot: FOOT });

export const HIGHPINE_DRESS: DistrictDressSpec = {
  district: 'highpine', knob: KNOB, reach: 'full',
  identity: { palette: 'dark timber and snow white with a lodge red and a warm window amber', motif: 'the trail up: a snow trail through every lot with red and white marker poles, log benches beside it, lanterns at the trail head, a lit lodge canopy and a wood pile at the base station' },
  palette: HP, clear: true, lanes: lotLanes(cellsOf('highpine'), [], [22.5], 1.2),
  maxTris: { mobile: 1500, desktop: 2800 },
  rules: [
    ...streets({ kerb: { w: 0.44, h: 0.16 }, dash: { n: 5, lite: 3, half: 0.6, halfW: 0.14 }, cross: { n: 4, lite: 3 } }),
    doorRule('runner', 'iron', 'lamp'),
    { on: ['open', 'blocks'], piece: { kind: 'paving', x: [['min', 21.4], ['min', 23.6]], z: [['min', 0.5], ['max', -0.5]], y: 0.026, col: 'snow' } },
    { on: ['open', 'blocks'], lite: { spots: row(at(['min', 20.4], ['min', 6]), at(['min', 20.4], ['max', -6]), 2), foot: NONE }, piece: { kind: 'pole', spots: row(at(['min', 20.4], ['min', 6]), at(['min', 20.4], ['max', -6]), 4), t: 0.1, h: 2.7, col: 'pole', banner: { dx: 0.3, w: 0.5, d: 0.05, y0: 2.1, y1: 2.6, cols: ['flagA', 'flagB'] }, foot: { w: 0.5, d: 0.5, dark: 0.32 } } },
    { on: ['open', 'blocks'], lite: { spots: { at: at(['min', 24.5], ['max', -14]) } }, piece: { kind: 'bench', spots: row(at(['min', 24.5], ['min', 5]), at(['min', 24.5], ['max', -14]), 2), seat: { w: 0.6, l: 2.2, y0: 0.3, y1: 0.5 }, back: { off: 0.26, t: 0.1, y1: 0.8 }, cols: { seat: 'log', back: 'logBack' }, foot: { w: 1, d: 2.5, dark: 0.36 } } },
    { on: ['open', 'blocks'], piece: hpLantern(pair(at(['min', 22.5], ['max', -3]), [2.3, 0])), lite: { cap: NONE } },
    { on: ['open'], lite: false, piece: { kind: 'planter', spots: { at: at(['max', -7], ['max', -7]) }, base: { s: 1.5, h: 0.8 }, bush: { s: 1.3, y1: 1.25, taper: 0.3 }, cols: { base: 'pile', bush: 'pileTop' }, foot: { w: 2, d: 2, dark: 0.38 } } },
    // the base station: a lodge canopy with a warm strip over its south face, a timber foot, a wood pile by the door
    { on: ['blocks'], frame: 'each', suffix: ['station'], piece: awning(['s'], 'lodge', 'amber', { w: 12, y: 3.3 }) },
    { on: ['blocks'], frame: 'each', suffix: ['station'], lite: false, piece: { kind: 'plinth', t: 0.25, h: 0.7, col: 'timber' } },
    { on: ['blocks'], frame: 'each', suffix: ['station'], lite: false, piece: { kind: 'planter', spots: pair(at(['mid', 0], ['max', 1.6]), [9, 0]), base: { s: 1.5, h: 0.8 }, bush: { s: 1.3, y1: 1.25, taper: 0.3 }, cols: { base: 'pile', bush: 'pileTop' }, foot: { w: 2, d: 2, dark: 0.38 } } },
  ],
};

/** The ten districts of pass 11, in the order of cityLayout's list. */
export const DISTRICT_DRESS_11: readonly DistrictDressSpec[] = [
  MARKET_DRESS, YARD_DRESS, SOUNDCHECK_DRESS, COMMONS_DRESS, STORMSIDE_DRESS, DAWNLINE_DRESS, CEDAR_DRESS, HARBOR_DRESS, SKYFIELD_DRESS, HIGHPINE_DRESS,
];
