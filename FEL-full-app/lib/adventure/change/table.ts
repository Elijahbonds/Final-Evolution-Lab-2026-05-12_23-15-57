/**
 * WHAT MAGIC DOES TO THE WORLD, as one table (lane/world-change; docs/WORLD-CHANGE-PLAN.md §2).
 *
 * Eight elements and a heavy slam against nine materials. A cell names ONE result (`Op`). lane/magic-fx draws the spell; this lane
 * keeps and draws what stays behind.
 *
 * `wild` places use the results below. `soft` places (the city, Venice, any town) go through SOFT_OF, which has no hole, no wall, no
 * fire and nothing broken: ice, puddles, plants, light, chalk marks. The test holds the whole soft table to that.
 *
 * Pure: no Babylon, no clock, no randomness. First cuts [TUNE].
 */
import { ELEMENTS, type Element } from '@/lib/babylon/adventure/contracts';

export const MATERIALS = ['ground', 'sand', 'rock', 'wood', 'plants', 'water', 'ice', 'metal', 'grey'] as const;
export type Material = (typeof MATERIALS)[number];
/** What struck: an element, or a heavy body blow with none (a slam, a dive landing). */
export type Source = Element | 'slam';
export const SOURCES: readonly Source[] = [...ELEMENTS, 'slam'];

/** Results kept as stamps (state.ts). */
export const STAMP_KINDS = ['crater', 'wall', 'ramp', 'pillar', 'floe', 'scorch', 'bare', 'glaze', 'puddle', 'bloom', 'sway', 'charge', 'dim', 'chalk'] as const;
export type StampKind = (typeof STAMP_KINDS)[number];
/** The rest act on what is there. `raise` becomes a wall (standing), a ramp (running) or a pillar (in the air): cast.ts. */
export type Op = StampKind | 'raise' | 'melt' | 'sweep' | 'break' | 'wake' | 'restore' | 'ripple' | 'none';

type Row = Readonly<Record<Material, Op>>;
const row = (ground: Op, sand: Op, rock: Op, wood: Op, plants: Op, water: Op, ice: Op, metal: Op, grey: Op): Row =>
  ({ ground, sand, rock, wood, plants, water, ice, metal, grey });

export const WILD: Readonly<Record<Source, Row>> = {
  //             ground     sand      rock      wood      plants    water     ice       metal     grey land
  fire:      row('scorch', 'scorch', 'scorch', 'break',  'bare',   'none',   'melt',   'scorch', 'none'),
  water:     row('puddle', 'puddle', 'puddle', 'puddle', 'bloom',  'ripple', 'floe',   'puddle', 'puddle'),
  earth:     row('raise',  'raise',  'raise',  'break',  'raise',  'raise',  'melt',   'none',   'raise'),
  wind:      row('sweep',  'sweep',  'sweep',  'none',   'sway',   'ripple', 'sweep',  'none',   'sweep'),
  lightning: row('scorch', 'scorch', 'scorch', 'break',  'bare',   'charge', 'melt',   'wake',   'none'),
  ice:       row('glaze',  'glaze',  'glaze',  'glaze',  'glaze',  'floe',   'floe',   'glaze',  'glaze'),
  light:     row('bloom',  'bloom',  'bloom',  'bloom',  'bloom',  'none',   'none',   'wake',   'restore'),
  shadow:    row('dim',    'dim',    'dim',    'dim',    'dim',    'dim',    'dim',    'dim',    'none'),
  slam:      row('crater', 'crater', 'break',  'break',  'crater', 'ripple', 'melt',   'none',   'crater'),
};

/** The same result where people live. */
export const SOFT_OF: Readonly<Record<Op, Op>> = {
  crater: 'chalk', raise: 'chalk', wall: 'chalk', ramp: 'chalk', pillar: 'chalk', scorch: 'chalk', bare: 'sway', break: 'none', dim: 'none',
  floe: 'floe', glaze: 'glaze', puddle: 'puddle', bloom: 'bloom', sway: 'sway', charge: 'charge', chalk: 'chalk',
  melt: 'melt', sweep: 'sweep', wake: 'wake', restore: 'restore', ripple: 'ripple', none: 'none',
};

/** wild: every result. soft: where people live. still: nothing changes (a home, the hub, a ranked match). */
export type PlaceClass = 'wild' | 'soft' | 'still';

/** A cast this strong (0..1) also opens the ground. [TUNE] */
export const HEAVY_FORCE = 0.8;
const HEAVY_BREAKS: ReadonlySet<Source> = new Set<Source>(['fire', 'lightning', 'light', 'shadow', 'slam']);
const OPEN_GROUND: ReadonlySet<Material> = new Set<Material>(['ground', 'sand', 'plants', 'grey']);

/** Every result of `src` landing on `mat` in a place, strongest first. */
export function resultOf(src: Source, mat: Material, place: PlaceClass, force = 0.5): Op[] {
  if (place === 'still') return [];
  const main = WILD[src][mat], out: Op[] = [];
  if (main !== 'crater' && force >= HEAVY_FORCE && HEAVY_BREAKS.has(src) && OPEN_GROUND.has(mat)) out.push('crater');
  if (main !== 'none') out.push(main);
  if (place === 'wild') return out;
  const soft: Op[] = [];
  for (const o of out) { const s = SOFT_OF[o]; if (s !== 'none' && !soft.includes(s)) soft.push(s); }
  return soft;
}
