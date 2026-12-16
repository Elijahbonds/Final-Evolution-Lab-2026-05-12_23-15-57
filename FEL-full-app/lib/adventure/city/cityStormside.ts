/**
 * LANTERNSIDE, PHASE 7 — Stormside's six story places (lane/city-c7; docs/WORLD-LOCATIONS-SPEC.md §3.3, §6 phase 7; the owner's
 * card 2026-12-08: Stormside is the childhood neighbourhood, Chapter 2's Stormside Courts).
 *
 *   where    round the Stormside stop (352, 256), on the district's first blocks: the First Court, the School Yard and the Block
 *            Court on lots whose lowrise block `city.stormside` clears (cityRestoreLinks.STORMSIDE_CLEARED: the far mesh loses those
 *            blocks, the walk world their solids); the Corner Store and the Stoop on the street faces of two blocks that stay; the
 *            Fence is the gap in the Block Court's west fence. Your Place and the Bus Stop keep their dark arches (phase 1, core),
 *            and every other arch stays where it was (cityArches computes the slots as if Stormside were not built).
 *   drawn    NEAR ONLY, like lane/city-c5's sports places: the far mesh is at its shared cap (4,492 of 4,500 triangles over C1), so
 *            nothing of the six is in it (their arches' boxes leave it: −240 triangles, and the cleared blocks −40). Their courts,
 *            fences, fronts and windows are one small vertex-colour mesh of their own (cityRestoreView), built only from the
 *            places on the near pieces. Not solid (C3's rule): a fence, a façade.
 *   drained  "Grey and storm-dimmed until Chapter 2 plays the colour back" (§2.2) — each place's own two states (§3.3's cards):
 *              the First Court   the court grey and cracked, the rim bent low, no net        → its paint back, the rim up, the net
 *              the School Yard   the gate chained shut, grey tarmac                           → the gate open, chalk games on the ground
 *              the Corner Store  shutters down, the awning rolled up                          → open: the window lit, the striped awning,
 *                                                                                               the fruit crate, the radio on the sill
 *              the Stoop         every window shut                                            → the windows lit, a speaker on the sill,
 *                                                                                               a washing line
 *              the Block Court   a rain-dark court, its lights off                            → its paint, the lights on
 *              the Fence         the wall in the gap                                          → the wall sunk to a kerb
 *            A drained place draws FEWER pieces than its restored one (a phone only ever draws less for the grey: env-restore's
 *            rule; cityStormside.test holds it per place).
 *   cards    C4a's arts card (an ArtsDoor: its games one tap each, its drained line, "Go inside" for the Corner Store's room from the
 *            shared interior kit). A drained door always opens its game (owner pick 3). No Chapter 2 content is invented: the First
 *            Court's card offers the 1v1 it has today, not the chapter that is not built.
 *
 * Pure: no Babylon. Every number is a first-cut layout size ([TUNE]), not a tuned feel number.
 */

import type { Building, Patch } from './cityBlocks';
import { RIM_HEIGHT_M } from '@/lib/babylon/core/courtDims';   // the rim's height (courtDims.hu.test keeps the literal out)
import { cityPieces } from './cityBlocks';
import { DOORS_OFF, courtHoops, courtPaint, doorFrame, type DoorsOn } from './cityDoors';
import type { ArtsDoor } from './cityArts';
import type { ArtsCard } from './cityArtsLinks';
import type { RoomSpec } from './interior/roomKit';
import type { RoomDoor } from './interior/cityRooms';
import { CH02_BEAT_FLAGS, CH02_DONE, relitChapterLine } from './cityRestoreLinks';

export type StormKind = 'firstcourt' | 'schoolyard' | 'cornerstore' | 'stoop' | 'blockcourt' | 'fence';

/** A Stormside place: C4a's arts door (so the page's arts card shows it), plus what it is and whether it is drawn drained. */
export interface StormDoor extends ArtsDoor { kind: StormKind }

/** Its gold ring shows only within this many metres of the player (C4a's ARTS_RING_SHOW_M rule), the nearest one only. [TUNE] */
export const STORM_RING_SHOW_M = 24;

const CH2 = relitChapterLine('sts.firstcourt')!;

/** The six cards (§3.3). The routes are the spec card's, each page's own; a game names its mode as the shelf does. */
export const STORM_CARDS: ReadonlyArray<ArtsCard & { kind: StormKind }> = [
  {
    id: 'sts.firstcourt', kind: 'firstcourt', name: 'The First Court', district: 'stormside', look: 'stand', room: false,
    line: 'A small cracked park court behind chain-link: one rim, a bench. Where you first played.',
    opens: [{ mode: 'hoops1v1', label: 'Ones', href: '/play/onevone' }],
    unlock: CH02_BEAT_FLAGS.firstCourt, drained: CH2,
    colors: { frame: '#9AA1A8', awning: '#3F6E8A', lit: '#E8622A' },
  },
  {
    id: 'sts.schoolyard', kind: 'schoolyard', name: 'Stormside School Yard', district: 'stormside', look: 'stand', room: false,
    line: 'A tarmac yard with a handball wall and two hoops at different heights.',
    opens: [{ mode: 'hoops3v3', label: 'Threes', href: '/play/threevthree' }],
    unlock: CH02_BEAT_FLAGS.schoolYard, drained: CH2,
    colors: { frame: '#9AA1A8', awning: '#B8432E', lit: '#F2C14E' },
  },
  {
    id: 'sts.cornerstore', kind: 'cornerstore', name: 'The Corner Store', district: 'stormside', look: 'door', room: true,
    line: 'A shop front with a striped awning and a crate of fruit.',
    note: 'The kitchen page keeps its own rules for under-18s.',
    opens: [{ label: 'Your list and today\'s meals', href: '/kitchens/fuel' }, { label: 'Today\'s drill', href: '/train/today-drill' }],
    unlock: CH02_BEAT_FLAGS.schoolYard, drained: CH2,
    colors: { frame: '#5A4636', awning: '#C8473A', lit: '#FFE2A0' },
  },
  {
    id: 'sts.stoop', kind: 'stoop', name: 'The Stoop', district: 'stormside', look: 'door', room: false,
    line: 'Front steps under open windows: the Cypher on the street.',
    opens: [{ mode: 'dance', label: 'The Cypher', href: '/play/dance' }],
    unlock: CH02_DONE, drained: CH2,
    colors: { frame: '#6E6A66', awning: '#7A3FA0', lit: '#FFD58A' },
  },
  {
    id: 'sts.blockcourt', kind: 'blockcourt', name: 'The Block Court', district: 'stormside', look: 'stand', room: false,
    line: 'The district\'s bigger court, with lights and a little stand. Evening runs.',
    opens: [{ mode: 'hoops3v3', label: 'Threes', href: '/play/threevthree' }, { mode: 'hoops1v1', label: 'Ones', href: '/play/onevone' }],
    unlock: CH02_BEAT_FLAGS.blockCourt, drained: CH2,
    colors: { frame: '#9AA1A8', awning: '#3F7FA3', lit: '#FFF3C4' },
  },
  {
    // `assumption:` the coach referral page (/profile/referrals, verified adults) is a 404 while its server switch is off and the
    // city's card flags do not carry that switch, so the Fence offers the join only (§3.3: "everyone else sees only the join")
    id: 'sts.fence', kind: 'fence', name: 'The Fence', district: 'stormside', look: 'stand', room: false,
    line: 'The gap in the fence where a friend once stood. Bring a friend onto the court.',
    opens: [{ label: 'Join a friend\'s game', href: '/join' }],
    unlock: CH02_DONE, drained: CH2,
    colors: { frame: '#7A7E84', awning: '#4E7E40', lit: '#E8D9A8' },
  },
];

// ── where they stand ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** The cleared lots (cityRestoreLinks.STORMSIDE_CLEARED): each block's grid cell in its piece's 2 × 2 (cityBlocks `lowrise`). */
export const FIRST_COURT = { minX: 294.6, maxX: 315.8, minZ: 198.4, maxZ: 220.4, gate: 304, gateHalf: 1.6, cx: 304.8, baseZ: 218.6 } as const;
export const SCHOOL_YARD = { minX: 323.8, maxX: 346.6, minZ: 227.8, maxZ: 250.6, gate: 336, gateHalf: 1.6 } as const;
export const BLOCK_COURT = { minX: 358.6, maxX: 410.6, minZ: 227.8, maxZ: 250.6, cx: 384, cz: 239.2, gate: 384, gateHalf: 1.6, gapZ: 239.2, gapHalf: 1.6 } as const;
/** The blocks whose street faces two places stand on (kept): the Corner Store on the south face of (7, 10)'s south-west block,
 *  the Stoop on the north face of (8, 10)'s north-west block. */
export const STORE_BLOCK = 'city.7.10.01';
export const STOOP_BLOCK = 'city.8.10.00';

const blockRect = (id: string): Building => {
  const b = cityPieces(DOORS_OFF).flatMap((p) => p.buildings).find((q) => q.id === id);
  if (!b) throw new Error(`cityStormside: no block ${id}`);
  return b;
};

/** Where each one's ring, way back and face are (the ring in the street, 2.5–3 m off its gate or front). */
function placeOf(kind: StormKind): Pick<StormDoor, 'x' | 'z' | 'onWall' | 'ring' | 'back' | 'face'> {
  switch (kind) {
    case 'firstcourt': { const C = FIRST_COURT; return { x: C.gate, z: C.minZ, onWall: false, ring: [C.gate, C.minZ - 2.6], back: [C.gate, C.minZ - 9], face: [C.gate, C.minZ + 10] }; }
    case 'schoolyard': { const C = SCHOOL_YARD; return { x: C.gate, z: C.maxZ, onWall: false, ring: [C.gate, C.maxZ + 2.9], back: [C.gate, C.maxZ + 8.6], face: [C.gate, C.maxZ - 10] }; }
    case 'blockcourt': { const C = BLOCK_COURT; return { x: C.gate, z: C.maxZ, onWall: false, ring: [C.gate, C.maxZ + 2.9], back: [C.gate, C.maxZ + 8.6], face: [C.gate, C.maxZ - 11] }; }
    case 'fence': { const C = BLOCK_COURT; return { x: C.minX, z: C.gapZ, onWall: false, ring: [C.minX - 4.2, C.gapZ], back: [C.minX - 9.4, C.gapZ], face: [C.minX + 6, C.gapZ] }; }
    case 'cornerstore': { const b = blockRect(STORE_BLOCK), x = (b.minX + b.maxX) / 2; return { x, z: b.maxZ, onWall: true, ring: [x, b.maxZ + 3.4], back: [x, b.maxZ + 9.2], face: [x, b.maxZ - 4] }; }
    case 'stoop': { const b = blockRect(STOOP_BLOCK), x = (b.minX + b.maxX) / 2; return { x, z: b.minZ, onWall: true, ring: [x, b.minZ - 3.6], back: [x, b.minZ - 9], face: [x, b.minZ + 6] }; }
  }
}

const cache = new Map<string, StormDoor[]>();
/** Stormside's six with these switches (none unless `city.stormside` is on); `stormDrained` names the ones drawn drained. */
export function cityStormDoors(o: DoorsOn): readonly StormDoor[] {
  if (!o.stormside) return [];
  const drained = new Set(o.stormDrained ?? []);
  const key = [...drained].sort().join(',');
  const hit = cache.get(key);
  if (hit) return hit;
  const out = STORM_CARDS.map((c) => ({ ...c, ...placeOf(c.kind), isDrained: drained.has(c.id) }));
  cache.set(key, out);
  return out;
}
export const stormDoorById = (id: string | null | undefined, o: DoorsOn): StormDoor | undefined => (id ? cityStormDoors(o).find((d) => d.id === id) : undefined);
/** The piece a place's pieces stand on (the near rule: drawn while that piece is in the near rings). */
export const stormPieceOf = (d: Pick<StormDoor, 'ring'>): readonly [number, number] => [Math.floor((d.ring[0] + 160) / 64), Math.floor((d.ring[1] + 448) / 64)];

// ── what is drawn (near only) ────────────────────────────────────────────────────────────────────────────────────────────

const box = (id: string, x0: number, x1: number, z0: number, z1: number, y0: number, h: number, wall: string, roof = wall): Building =>
  ({ id, minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1), y0, h, wall, roof, windows: false, open: true });
const patch = (minX: number, maxX: number, minZ: number, maxZ: number, color: string, y: number): Patch => ({ minX, maxX, minZ, maxZ, color, y });

const LINK = '#9AA1A8', LINK_DIM = '#7C8288', POST_EVERY = 6.4, FENCE_H = 3;   // posts every 6.4 m (3.2 measured 1,960 near triangles for the six)

/** A chain-link run along x (at z) or along z (at x): posts every few metres, a top and a bottom rail. `gaps`: open spans. */
function chainLink(id: string, axis: 'x' | 'z', at: number, from: number, to: number, gaps: ReadonlyArray<readonly [number, number]>, c = LINK): Building[] {
  const out: Building[] = [];
  const spans: Array<[number, number]> = [];
  let s = from;
  for (const [g0, g1] of [...gaps].sort((a, b) => a[0] - b[0])) { if (g0 > s) spans.push([s, g0]); s = Math.max(s, g1); }
  if (to > s) spans.push([s, to]);
  const seg = (a0: number, a1: number, y0: number, h: number, t: number, i: string): Building =>
    axis === 'x' ? box(`${id}.${i}`, a0, a1, at - t, at + t, y0, h, c) : box(`${id}.${i}`, at - t, at + t, a0, a1, y0, h, c);
  spans.forEach(([a0, a1], j) => {
    const n = Math.max(1, Math.round((a1 - a0) / POST_EVERY));
    for (let i = 0; i <= n; i++) { const p = a0 + ((a1 - a0) * i) / n; out.push(seg(p - 0.05, p + 0.05, 0, FENCE_H, 0.05, `post${j}.${i}`)); }
    out.push(seg(a0, a1, FENCE_H - 0.06, FENCE_H, 0.03, `top${j}`), seg(a0, a1, 0.12, 0.18, 0.03, `foot${j}`));
  });
  return out;
}

/** A hoop facing along ±z (`dir` +1 = the rim toward +z), at `rimY` (a bent rim hangs lower and tilted out). */
function hoopZ(id: string, x: number, z: number, dir: 1 | -1, rimY: number, net: boolean, rim = '#E8622A'): Building[] {
  const board = z + dir * 1.2, r = z + dir * 1.45;
  const out = [
    box(`${id}.pole`, x - 0.12, x + 0.12, z - 0.12, z + 0.12, 0, rimY + 0.5, '#3A3D44'),
    box(`${id}.board`, x - 0.9, x + 0.9, board - 0.05, board + 0.05, rimY - 0.15, rimY + 0.95, '#F2F2F2', '#E0E0E0'),
    box(`${id}.rim`, x - 0.23, x + 0.23, r - 0.23, r + 0.23, rimY - 0.04, rimY, rim),
  ];
  if (net) out.push(box(`${id}.net`, x - 0.18, x + 0.18, r - 0.18, r + 0.18, rimY - 0.48, rimY - 0.04, '#F4F4F4'));
  return out;
}
/** A hoop facing along ±x (the School Yard's, on its west side). */
function hoopX(id: string, x: number, z: number, rimY: number): Building[] {
  const board = x + 1.2, r = x + 1.45;
  return [
    box(`${id}.pole`, x - 0.12, x + 0.12, z - 0.12, z + 0.12, 0, rimY + 0.5, '#3A3D44'),
    box(`${id}.board`, board - 0.05, board + 0.05, z - 0.9, z + 0.9, rimY - 0.15, rimY + 0.95, '#F2F2F2', '#E0E0E0'),
    box(`${id}.rim`, r - 0.23, r + 0.23, z - 0.23, z + 0.23, rimY - 0.04, rimY, '#E8622A'),
  ];
}

export interface StormNear { patches: Patch[]; boxes: Building[] }

/** Pure: one place's near pieces in its state (drained or restored). */
export function stormNearOf(d: Pick<StormDoor, 'kind' | 'isDrained'>): StormNear {
  const dr = d.isDrained, patches: Patch[] = [], boxes: Building[] = [];
  switch (d.kind) {
    case 'firstcourt': {
      const C = FIRST_COURT;
      // the court: a half court, its basket at the south end; drained grey and cracked, restored its paint back
      patches.push(patch(C.minX + 1, C.maxX - 1, C.minZ + 1, C.maxZ - 0.6, dr ? '#5E6266' : '#55606A', 0.022));
      patches.push(patch(C.cx - 7.6, C.cx + 7.6, C.baseZ - 14, C.baseZ, dr ? '#686C70' : '#3F6E8A', 0.026));
      patches.push(patch(C.cx - 2.45, C.cx + 2.45, C.baseZ - 5.8, C.baseZ, dr ? '#74777A' : '#B5563A', 0.03));
      // the cracks (drained) or the lines (restored): the same three strips, their colour and place
      if (dr) patches.push(patch(C.cx - 5, C.cx - 4.85, C.baseZ - 12, C.baseZ - 3, '#3E4144', 0.034), patch(C.cx + 1, C.cx + 6, C.baseZ - 9.1, C.baseZ - 8.95, '#3E4144', 0.034));
      else patches.push(patch(C.cx - 7.6, C.cx + 7.6, C.baseZ - 14, C.baseZ - 13.88, '#F2F2F2', 0.034), patch(C.cx - 2.45, C.cx + 2.45, C.baseZ - 5.86, C.baseZ - 5.74, '#F2F2F2', 0.034), patch(C.cx - 7.6, C.cx + 7.6, C.baseZ - 0.12, C.baseZ, '#F2F2F2', 0.034));
      // the hoop: the rim bent low (drained), up with its net (restored)
      boxes.push(...hoopZ('sts.fc.hoop', C.cx, C.baseZ + 1.0, -1, dr ? 2.55 : RIM_HEIGHT_M, !dr, dr ? '#8A5A44' : '#E8622A'));
      // the chain-link round it, its gate on the street (north) side; the bench (SET-01) by the west fence
      boxes.push(...chainLink('sts.fc.n', 'x', C.minZ, C.minX, C.maxX, [[C.gate - C.gateHalf, C.gate + C.gateHalf]], dr ? LINK_DIM : LINK));
      boxes.push(...chainLink('sts.fc.s', 'x', C.maxZ, C.minX, C.maxX, [], dr ? LINK_DIM : LINK));
      boxes.push(...chainLink('sts.fc.w', 'z', C.minX, C.minZ, C.maxZ, [], dr ? LINK_DIM : LINK));
      boxes.push(...chainLink('sts.fc.e', 'z', C.maxX, C.minZ, C.maxZ, [], dr ? LINK_DIM : LINK));
      boxes.push(box('sts.fc.bench', C.minX + 0.6, C.minX + 1.2, C.minZ + 6, C.minZ + 9, 0, 0.5, '#7A5A44', '#8C6A4A'));
      break;
    }
    case 'schoolyard': {
      const C = SCHOOL_YARD;
      patches.push(patch(C.minX + 0.4, C.maxX - 0.4, C.minZ + 1, C.maxZ - 0.4, dr ? '#55595E' : '#4C545C', 0.022));
      // the handball wall along the north side (always: it is the yard's), painted when restored
      boxes.push(box('sts.sy.wall', C.minX + 0.4, C.maxX - 0.4, C.minZ + 0.2, C.minZ + 0.9, 0, 4.2, dr ? '#7E848C' : '#B98A5A', dr ? '#6E737A' : '#A8784C'));
      // two hoops at different heights on the west side
      boxes.push(...hoopX('sts.sy.hoopA', C.minX + 0.8, C.minZ + 7, RIM_HEIGHT_M), ...hoopX('sts.sy.hoopB', C.minX + 0.8, C.minZ + 17, 2.6));
      // the fence: the street (south) side with the school gate, the east side on the stop's street
      boxes.push(...chainLink('sts.sy.s', 'x', C.maxZ, C.minX, C.maxX, [[C.gate - C.gateHalf, C.gate + C.gateHalf]], dr ? LINK_DIM : LINK));
      boxes.push(...chainLink('sts.sy.e', 'z', C.maxX, C.minZ + 1, C.maxZ, [], dr ? LINK_DIM : LINK));
      if (dr) {   // the gate chained shut: the gate across the gap, the chain on it
        boxes.push(box('sts.sy.gate', C.gate - C.gateHalf, C.gate + C.gateHalf, C.maxZ - 0.05, C.maxZ + 0.05, 0, 2.4, '#6E737A'));
        boxes.push(box('sts.sy.chain', C.gate - 0.25, C.gate + 0.25, C.maxZ + 0.05, C.maxZ + 0.14, 1.0, 1.3, '#4A3A34'));
      } else {    // open, swung in against the fence; chalk games on the ground
        boxes.push(box('sts.sy.gate', C.gate + C.gateHalf, C.gate + C.gateHalf + 0.1, C.maxZ - 3.2, C.maxZ, 0, 2.4, '#8E959C'));
        const chalk = ['#F2A6C8', '#F2E27A', '#8FD0F2', '#B8F2A6', '#F2A6C8', '#F2E27A'];
        chalk.forEach((c, i) => patches.push(patch(C.minX + 9 + (i % 2) * 1.1, C.minX + 10 + (i % 2) * 1.1, C.minZ + 6 + Math.floor(i / 2) * 1.1, C.minZ + 7 + Math.floor(i / 2) * 1.1, c, 0.03)));
        patches.push(patch(C.minX + 15, C.minX + 18, C.minZ + 12, C.minZ + 12.12, '#F2F2F2', 0.03), patch(C.minX + 15, C.minX + 15.12, C.minZ + 12, C.minZ + 15, '#F2F2F2', 0.03));
      }
      break;
    }
    case 'cornerstore': {
      const b = blockRect(STORE_BLOCK), x = (b.minX + b.maxX) / 2, z = b.maxZ;
      // the shop's door on the block's south face, a window each side: lit (open) or shuttered (drained)
      boxes.push(...doorFrame('sts.cs.door', x, z, 's', { post: '#5A4636', lintel: dr ? '#4A4F5C' : '#C8473A', opening: dr ? '#6E737A' : '#E8C58A' }, 2.2, 3));
      for (const s of [-1, 1]) boxes.push(box(`sts.cs.window${s}`, x + s * 2.4, x + s * 6.6, z, z + 0.12, 0.9, 2.8, dr ? '#6E737A' : '#FFE2A0', dr ? '#5E6268' : '#FFE2A0'));
      if (dr) boxes.push(box('sts.cs.awning', x - 7.2, x + 7.2, z, z + 0.5, 3.3, 3.7, '#7A7E84'));   // rolled up
      else {
        // the striped awning, the fruit crate, the radio on the sill
        for (let i = 0; i < 6; i++) boxes.push(box(`sts.cs.awning${i}`, x - 7.2 + i * 2.4, x - 4.8 + i * 2.4, z, z + 1.8, 3.2, 3.45, i % 2 ? '#F2EDE4' : '#C8473A'));
        boxes.push(box('sts.cs.crate', x - 6.2, x - 4.4, z + 0.3, z + 1.1, 0, 0.6, '#8C6A4A'), box('sts.cs.fruit', x - 6.05, x - 4.55, z + 0.42, z + 0.98, 0.6, 0.78, '#E0662A', '#F2A03A'));
        boxes.push(box('sts.cs.radio', x + 3.2, x + 3.8, z + 0.12, z + 0.42, 0.9, 1.2, '#2E3138'));
      }
      break;
    }
    case 'stoop': {
      const b = blockRect(STOOP_BLOCK), x = (b.minX + b.maxX) / 2, z = b.minZ;
      // the front steps (three, up to the door), the door, six windows above: shut (drained) or lit (restored)
      for (const [i, out] of [2.1, 1.4, 0.7].entries()) boxes.push(box(`sts.st.step${i}`, x - 2.4, x + 2.4, z - out, z, 0, 0.3 * (i + 1), '#8C8274', '#A39883'));
      boxes.push(...doorFrame('sts.st.door', x, z, 'n', { post: '#6E6A66', lintel: dr ? '#4A4F5C' : '#7A3FA0', opening: dr ? '#2B2F36' : '#C9A06A' }, 2, 3.4));
      const shut = '#2B2F36', lit = '#FFD58A';
      for (const y of [4.4, 7.8]) for (const dx of [-7.2, 0, 7.2]) {
        if (dx === 0 && y < 5) continue;   // over the door
        boxes.push(box(`sts.st.win${y}.${dx}`, x + dx - 1.1, x + dx + 1.1, z - 0.1, z, y, y + 1.8, dr ? shut : lit));
      }
      if (!dr) {   // music from every window: a speaker on a sill, a washing line between two windows
        boxes.push(box('sts.st.speaker', x - 7.6, x - 6.8, z - 0.6, z - 0.1, 7.8, 8.5, '#24262B'));
        boxes.push(box('sts.st.line', x - 6, x + 6, z - 0.6, z - 0.56, 9.6, 9.64, '#E6E6E6'));
        for (const [i, c] of ['#E8622A', '#3F7FA3', '#F2C14E'].entries()) boxes.push(box(`sts.st.wash${i}`, x - 4 + i * 3, x - 3 + i * 3, z - 0.62, z - 0.54, 8.8, 9.6, c));
      }
      break;
    }
    case 'blockcourt': {
      const C = BLOCK_COURT;
      // C2's full court (the Commons Courts' paint and hoops), rain-dark while drained
      patches.push(...(dr ? courtPaint(C.cx, C.cz, '#33475A', '#5E4A44') : courtPaint(C.cx, C.cz)));
      boxes.push(...courtHoops('sts.blockcourt', C.cx, C.cz));
      // four light poles: their lamps dark (drained) or on (restored)
      for (const [i, [px, pz]] of ([[C.minX + 8, C.minZ + 1.6], [C.maxX - 8, C.minZ + 1.6], [C.minX + 8, C.maxZ - 1.6], [C.maxX - 8, C.maxZ - 1.6]] as const).entries()) {
        boxes.push(box(`sts.bc.light${i}`, px - 0.15, px + 0.15, pz - 0.15, pz + 0.15, 0, 8, '#5A5F66'));
        boxes.push(box(`sts.bc.lamps${i}`, px - 1.2, px + 1.2, pz - 0.3, pz + 0.3, 8, 8.5, dr ? '#4A4F58' : '#FFF3C4'));
      }
      // the little stand at the east end
      boxes.push(box('sts.bc.stand0', C.maxX - 7.6, C.maxX - 1.2, C.cz - 6, C.cz + 6, 0, 0.6, '#8A8F96', '#9AA0A8'));
      boxes.push(box('sts.bc.stand1', C.maxX - 4.4, C.maxX - 1.2, C.cz - 6, C.cz + 6, 0.6, 1.2, '#8A8F96', '#9AA0A8'));
      // the chain-link: the street gate (south), the gap in the west side (the Fence's)
      boxes.push(...chainLink('sts.bc.n', 'x', C.minZ, C.minX, C.maxX, [], dr ? LINK_DIM : LINK));
      boxes.push(...chainLink('sts.bc.s', 'x', C.maxZ, C.minX, C.maxX, [[C.gate - C.gateHalf, C.gate + C.gateHalf]], dr ? LINK_DIM : LINK));
      boxes.push(...chainLink('sts.bc.e', 'z', C.maxX, C.minZ, C.maxZ, [], dr ? LINK_DIM : LINK));
      boxes.push(...chainLink('sts.bc.w', 'z', C.minX, C.minZ, C.maxZ, [[C.gapZ - C.gapHalf, C.gapZ + C.gapHalf]], dr ? LINK_DIM : LINK));
      break;
    }
    case 'fence': {
      const C = BLOCK_COURT;
      // the wall in the gap (drained), sunk to a kerb (restored); a post each side of the gap
      boxes.push(box('sts.fn.wall', C.minX - 0.4, C.minX + 0.4, C.gapZ - C.gapHalf, C.gapZ + C.gapHalf, 0, dr ? 2.6 : 0.22, '#7A7E84', dr ? '#6A6E74' : '#8C9096'));
      for (const s of [-1, 1]) boxes.push(box(`sts.fn.post${s}`, C.minX - 0.12, C.minX + 0.12, C.gapZ + s * (C.gapHalf + 0.12) - 0.12, C.gapZ + s * (C.gapHalf + 0.12) + 0.12, 0, FENCE_H + 0.2, '#6A6E74'));
      if (!dr) patches.push(patch(C.minX - 3.2, C.minX + 1.6, C.gapZ - 0.9, C.gapZ + 0.9, '#8C8274', 0.026));   // a worn path through the gap
      break;
    }
  }
  return { patches, boxes };
}

/** Triangles a place's near pieces cost: 10 a box (four walls and a top), 2 a patch (the view's Geo). */
export const stormTris = (n: StormNear): number => n.boxes.length * 10 + n.patches.length * 2;

// ── the Corner Store's room (the shared interior kit, re-dressed) ────────────────────────────────────────────────────────────

/** Three short aisles and the counter (§3.3): your list and today's drill at the counter (the desk's card). */
export const CORNER_STORE_ROOM: RoomSpec = {
  id: 'sts.cornerstore', w: 14, d: 12, desk: [0, -2.2],
  palette: { floor: '#B8AE9C', wall: '#E2D8C4', trim: '#5A4636', accent: '#C8473A', lit: '#FFE9B8' },
  items: [
    { kind: 'counter', x: 0, z: -4.1, w: 3.2 }, { kind: 'board', x: 3.6, z: -5.95, w: 2.4, color: '#F2EDE4' },   // today's drill on the notepad board
    { kind: 'speaker', x: -2.4, z: -5.4, w: 0.6, d: 0.4, color: '#2E3138' },   // the radio
    { kind: 'shelf', x: -5.4, z: 0.6, w: 3.6, turn: 1 }, { kind: 'shelf', x: -3.2, z: 0.6, w: 3.6, turn: 1 }, { kind: 'shelf', x: 4.4, z: 0.6, w: 3.6, turn: 3 },
    { kind: 'crate', x: 5.6, z: 4.2, color: '#E0662A' }, { kind: 'crate', x: 4.6, z: 4.2, color: '#8FBF4A' },
    { kind: 'shelf', x: -4.4, z: -5.7, w: 3.2 }, { kind: 'plant', x: 6.2, z: -5.2 },
    ...[-4, 0, 4].map((x) => ({ kind: 'light' as const, x, z: -1 })),
  ],
};
/** The Corner Store's room as the controller takes it (cityRooms.RoomDoor), when its door is there. */
export function stormRoomDoors(o: DoorsOn): RoomDoor[] {
  return cityStormDoors(o).filter((d) => d.room).map((d) => ({ id: d.id, name: d.name, district: d.district, spec: CORNER_STORE_ROOM, back: d.back, face: d.face }));
}
export const stormRoomOf = (id: string | null | undefined): RoomSpec | undefined => (id === CORNER_STORE_ROOM.id ? CORNER_STORE_ROOM : undefined);
