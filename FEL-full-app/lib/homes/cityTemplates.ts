/**
 * HOMES AND BUILDINGS: the city's templates (lane/homes-cities; owner 2026-12-28: "templates for interactable buildings"). Six kinds of
 * place, each a BuildDoc like a home: a front you can read from down the street (a picture sign, a painted shop front, an awning), an
 * inside with a use, and people with hours. The same template can stand anywhere, in any colours; cityStreet.ts places six of them.
 * No word is painted on anything, and no brand: signs are pictures. The names are plain kinds, not proper names (the owner names places).
 * Pure. Every place is a first-cut layout ([TUNE]).
 */
import type { DayPart } from '@/lib/adventure/city/cityLifePeople';
import { cloneBuild, emptyBuild, type BuildDoc, type BuildUse, type Level, type Turn } from './doc';
import type { PartKind, ThingKind } from './catalog';
import { rimEdges, roofsFor } from './plan';

/** Someone who is here in some parts of the day (the document's own metres; `yaw` 0 looks out of the front). `out`: on the pavement. */
export interface Folk { who: 'keeper' | 'regular'; at: [x: number, z: number]; yaw: number; sit?: boolean; out?: boolean; when: readonly DayPart[] }
export interface BuildingTemplate {
  id: string; use: BuildUse; name: string; line: string;
  /** What its card opens: pages that exist (a closed room's reads "Opens soon", the city's rule). */
  opens: ReadonlyArray<{ label: string; href: string; game?: boolean }>;
  folk: readonly Folk[];
  make(): BuildDoc;
}
export type Row = readonly [k: ThingKind, x: number, z: number, t?: Turn, col?: number];
interface Plan {
  id: string; use: BuildUse; w: number; d: number; floors: number;
  wall: { m: number; col: number }; front: { m: number; col: number }; trim: number; floor: { m: number; col: number }; roof: { kind: 'flat' | 'gable' | 'hip'; col: number };
  /** The street front, left to right as you face out of it (x rises), a storey a row. */
  fronts: ReadonlyArray<readonly PartKind[]>;
  /** What the other outside walls have, a storey a row: every so many squares, a window. */
  sideWindow?: PartKind; things: readonly Row[]; small?: ReadonlyArray<readonly [ThingKind, number, number, number, number, number]>;
}
const DAY: readonly DayPart[] = ['morning', 'midday', 'evening'], ALWAYS: readonly DayPart[] = ['morning', 'midday', 'evening', 'night'];

/** The document of a building: `d` rows deep and one row of pavement in front of it. */
function make(p: Plan): BuildDoc {
  const doc = emptyBuild(`city.${p.id}`, p.use, [p.w, p.d + 1]); let n = 0;
  const id = (b: string) => `${b}.${++n}`;
  doc.template = p.id; doc.trim = p.trim;
  for (let l = 0; l < p.floors; l++) for (let z = 0; z < p.d; z++) for (let x = 0; x < p.w; x++) doc.parts.push({ id: id('f'), p: 'floor', c: [x, l as Level, z], t: 0, ...p.floor });
  for (let l = 0; l < p.floors; l++) for (const r of rimEdges(doc, l as Level)) {
    const front = r.t === 0, kind = front ? p.fronts[Math.min(l, p.fronts.length - 1)][r.c[0]] ?? 'wall' : p.sideWindow && l > 0 && r.t !== 2 && r.c[2] % 2 === 1 ? p.sideWindow : 'wall';
    doc.parts.push({ id: id('w'), p: kind, c: r.c, t: r.t, ...(front && l === 0 ? p.front : p.wall) });
  }
  const put = ([k, x, z, t = 0, col = 0]: Row) => { const i = { id: id('i'), k, at: [x, 0, z] as [number, number, number], t, col }; doc.items.push(i); return i; };
  const all = p.things.map(put);
  for (const [k, on, y, dx, dz, col] of p.small ?? []) { const u = all[on]; doc.items.push({ id: id('i'), k, at: [u.at[0] + dx, y, u.at[2] + dz], t: 0, col, on: u.id }); }
  doc.roofs = roofsFor(doc, p.roof);
  return doc;
}
/** One building from its plan (moreTemplates.ts makes the rest of the kinds with it). */
export const cityTemplate = (p: Plan, o: Omit<BuildingTemplate, 'id' | 'use' | 'make'>): BuildingTemplate => { let made: BuildDoc | null = null; return { id: p.id, use: p.use, ...o, make: () => cloneBuild((made ??= make(p))) }; };

const T = cityTemplate;
/** Corner store: 10 x 10 m. The front wall stands at z = 4, the pavement runs to z = 6. */
const STORE = T({
  id: 'store', use: 'shop', w: 5, d: 5, floors: 2, wall: { m: 2, col: 5 }, front: { m: 0, col: 16 }, trim: 1, floor: { m: 1, col: 2 }, roof: { kind: 'flat', col: 4 },
  fronts: [['shop_window', 'shop_window', 'shop_door', 'shop_window', 'shop_window'], ['wall_window', 'wall', 'wall_window', 'wall', 'wall_window']], sideWindow: 'wall_window',
  things: [['shop_counter', -3.5, -1, 1, 16], ['cold_case', 0, -5.5, 0, 13], ['cold_case', 2.25, -5.5, 0, 13], ['grocery', 1, -2.75, 0, 18], ['grocery', 3.25, -2.75, 0, 18], ['grocery', 1, -0.25, 0, 18], ['grocery', 3.25, -0.25, 0, 18], ['fruit_stand', 3.5, 2.75, 0, 18], ['plant', -4.25, 3, 0, 4],
    ['fruit_stand', -3.5, 4.75, 0, 16], ['awning', -3, 4, 0, 16], ['awning', 3, 4, 0, 16], ['sign_store', 1, 4, 0, 16]],
}, {
  name: 'Corner store', line: 'Fruit out front, everything else inside.',
  opens: [{ label: 'Your list and today’s meals', href: '/kitchens/fuel' }, { label: 'Today’s drill', href: '/train/today-drill' }],
  folk: [{ who: 'keeper', at: [-4.35, -1], yaw: Math.PI / 2, when: DAY }, { who: 'regular', at: [2.2, -1.5], yaw: 0, when: ['midday', 'evening'] }, { who: 'regular', at: [2.2, 1.6], yaw: 1.2, when: ['morning', 'evening'] }, { who: 'regular', at: [-1.9, 5.2], yaw: 2.6, out: true, when: ['morning', 'midday'] }],
});
/** Barber: 8 x 10 m. */
const BARBER = T({
  id: 'barber', use: 'barber', w: 4, d: 5, floors: 2, wall: { m: 0, col: 10 }, front: { m: 0, col: 12 }, trim: 1, floor: { m: 1, col: 1 }, roof: { kind: 'flat', col: 1 },
  fronts: [['shop_window', 'shop_window', 'shop_door', 'shop_window'], ['wall_shutters', 'wall', 'wall_shutters', 'wall']], sideWindow: 'wall_window',
  things: [['barber_station', -3.5, -3.5, 1, 12], ['barber_station', -3.5, -1.5, 1, 12], ['barber_station', -3.5, 0.5, 1, 12], ['barber_chair', -2, -3.5, 3, 5], ['barber_chair', -2, -1.5, 3, 5], ['barber_chair', -2, 0.5, 3, 5],
    ['sofa', 3.25, -2, 3, 5], ['coffee_table', 1.75, -2.25, 1, 18], ['shop_counter', 1.5, -5.25, 0, 12], ['mirror', 3.25, 1.5, 2, 18], ['painting', 1.5, -6, 0, 5], ['painting', 4, -2, 3, 14], ['lamp_floor', 3.25, -4, 0, 22], ['plant', -3.25, 3, 0, 1], ['barber_pole', 2, 4, 0, 1], ['sign_barber', -2, 4, 0, 5], ['yard_bench', -2, 4.75, 0, 12]],
}, {
  name: 'Barber', line: 'Three chairs, no hurry.', opens: [{ label: 'Change your look', href: '/closet' }, { label: 'Your player', href: '/creator' }],
  folk: [{ who: 'keeper', at: [-0.9, -1.5], yaw: -Math.PI / 2, when: DAY }, { who: 'regular', at: [3.15, -2], yaw: -Math.PI / 2, sit: true, when: ['midday', 'evening'] }, { who: 'regular', at: [-2, 4.85], yaw: 0, sit: true, out: true, when: ['evening'] }],
});
/** Cafe: 10 x 10 m. */
const CAFE = T({
  id: 'cafe', use: 'cafe', w: 5, d: 5, floors: 2, wall: { m: 1, col: 13 }, front: { m: 0, col: 19 }, trim: 0, floor: { m: 0, col: 19 }, roof: { kind: 'flat', col: 6 },
  fronts: [['shop_window', 'shop_door', 'shop_window', 'shop_window', 'shop_window'], ['wall_flowerbox', 'wall', 'wall_flowerbox', 'wall', 'wall_flowerbox']], sideWindow: 'wall_window',
  things: [['coffee_bar', 2, -4.25, 0, 15], ['shelf', 4.25, -5.5, 0, 18], ['stool', 1, -3.25, 0, 5], ['stool', 2, -3.25, 0, 5], ['stool', 3, -3.25, 0, 5], ['cafe_table', -3.5, -3.75, 0, 18], ['chair', -3.5, -4.75, 0, 13], ['chair', -3.5, -2.75, 2, 13], ['cafe_table', 3.5, 0.25, 0, 18], ['chair', 3.5, -0.75, 0, 13], ['chair', 3.5, 1.25, 2, 13],
    ['cafe_table', 0.75, 1.5, 0, 18], ['chair', 0.75, 0.5, 0, 13], ['armchair', -3.75, 0.5, 1, 3], ['music', -4.5, -1, 1, 18], ['plant', 4.25, 3, 0, 4], ['rug', -0.75, -1, 0, 4], ['painting', -2.5, -6, 0, 11], ['painting', -1, -6, 0, 3], ['lamp_floor', -1.75, -5.25, 0, 22], ['lamp_floor', -4.5, 1.75, 0, 22],
    ['cafe_table', 0.5, 5, 0, 4], ['chair', -0.25, 5, 1, 13], ['chair', 1.25, 5, 3, 13], ['cafe_table', 3.5, 5, 0, 4], ['chair', 2.75, 5, 1, 13], ['awning', 1, 4, 0, 4], ['awning', 3, 4, 0, 4], ['sign_cafe', -1, 4, 0, 19]],
}, {
  name: 'Cafe', line: 'Music on, tables in the sun.', opens: [{ label: 'Open the music page', href: '/play/music' }, { label: 'Brain Brawl', href: '/play/brain-brawl', game: true }],
  folk: [{ who: 'keeper', at: [2, -5.25], yaw: 0, when: DAY }, { who: 'regular', at: [-3.5, -4.7], yaw: 0, sit: true, when: ['morning', 'midday'] }, { who: 'regular', at: [3.5, -0.7], yaw: 0, sit: true, when: ['midday', 'evening'] }, { who: 'regular', at: [-0.2, 5], yaw: Math.PI / 2, sit: true, out: true, when: ['midday', 'evening'] }, { who: 'regular', at: [1.2, 5], yaw: -Math.PI / 2, sit: true, out: true, when: ['evening'] }],
});
/** Gym: 12 x 10 m. */
const GYM = T({
  id: 'gym', use: 'gym', w: 6, d: 5, floors: 1, wall: { m: 2, col: 21 }, front: { m: 0, col: 11 }, trim: 22, floor: { m: 0, col: 18 }, roof: { kind: 'gable', col: 1 },
  fronts: [['shop_window', 'shop_window', 'shop_window', 'shop_door', 'shop_window', 'shop_window']],
  things: [['gym', -4.5, -4.5, 0, 11], ['gym', -1.75, -4.5, 0, 11], ['dumbbells', 1, -5.5, 0, 22], ['treadmill', 5, -4.75, 0, 11], ['treadmill', 3.75, -4.75, 0, 11], ['punch_bag', 5, -1.5, 3, 5], ['punch_bag', 5, 0.25, 3, 5], ['training_mat', -4.5, 0, 1, 14], ['training_mat', -3, 0, 1, 14], ['training_mat', -1.5, 0, 1, 14], ['ball_rack', -5.5, 2.25, 1, 22], ['painting', -3, -6, 0, 5], ['painting', 3, -6, 0, 14], ['lockers', 1.75, -2.75, 0, 11], ['yard_bench', 2, -1.5, 0, 18], ['sign_gym', 0, 4, 0, 11], ['yard_bench', -3, 4.75, 0, 11]],
}, {
  name: 'Gym', line: 'Racks, mats and bags. Come as you are.', opens: [{ label: 'Today’s drill', href: '/train/today-drill' }, { label: 'Open training', href: '/train' }],
  folk: [{ who: 'keeper', at: [2.75, 1.5], yaw: 0.3, when: ALWAYS }, { who: 'regular', at: [3.6, -1.2], yaw: Math.PI / 2, when: ['morning', 'evening'] }, { who: 'regular', at: [-3, -0.4], yaw: 0, when: ['morning', 'evening'] }, { who: 'regular', at: [-1.4, 5.2], yaw: 0.4, out: true, when: ['evening'] }],
});
/** Community centre: 12 x 10 m, one big room. */
const CENTRE = T({
  id: 'centre', use: 'community', w: 6, d: 5, floors: 1, wall: { m: 1, col: 3 }, front: { m: 1, col: 3 }, trim: 1, floor: { m: 0, col: 18 }, roof: { kind: 'hip', col: 6 },
  fronts: [['wall_wide', 'wall_wide', 'shop_door', 'wall_flowerbox', 'wall_wide', 'wall_wide']],
  things: [['long_table', -3.5, -1.5, 1, 18], ['long_table', 3.25, -1.5, 1, 18], ['notice_board', -1.25, -5.5, 0, 18], ['piano', 4.5, -5.25, 0, 19], ['stool', 4.5, -4.5, 0, 5], ['shelf', 1.25, -5.5, 0, 18], ['kitchen', -4.75, -5.5, 0, 13], ['ball_rack', -5.5, 2.5, 1, 22], ['rug', -0.25, -2.75, 0, 14], ['cushion', -0.75, -3, 0, 6], ['cushion', 0.25, -2.5, 0, 23], ['plant', 5.25, 3, 0, 4], ['painting', 2.75, -6, 0, 7], ['lamp_floor', -2.5, -5.25, 0, 22],
    ['notice_board', 3, 4.75, 0, 18], ['yard_bench', -4, 4.75, 0, 14], ['sign_centre', -2, 4, 0, 14]],
}, {
  name: 'Community center', line: 'A long table, a piano and a door that is always open.', opens: [{ label: 'Brain Brawl', href: '/play/brain-brawl', game: true }, { label: 'The Cypher', href: '/play/dance', game: true }],
  folk: [{ who: 'keeper', at: [0.75, -4.4], yaw: 0, when: ALWAYS }, { who: 'regular', at: [-4.2, -1.4], yaw: Math.PI / 2, sit: true, when: ['midday', 'evening'] }, { who: 'regular', at: [4.5, -4.45], yaw: Math.PI, sit: true, when: ['evening'] }, { who: 'regular', at: [-4.2, 4.85], yaw: 0, sit: true, out: true, when: ['morning', 'midday', 'evening'] }],
});
/** Apartments: 16 x 12 m, four storeys; you go into the hall. */
const FLATS = T({
  id: 'flats', use: 'apartment', w: 8, d: 6, floors: 4, wall: { m: 2, col: 4 }, front: { m: 3, col: 0 }, trim: 0, floor: { m: 1, col: 0 }, roof: { kind: 'flat', col: 1 },
  fronts: [['wall_window', 'wall', 'shop_window', 'shop_door', 'shop_window', 'wall', 'wall_window', 'wall_window'], ['wall_window', 'wall_flowerbox', 'wall', 'wall_wide', 'wall', 'wall_flowerbox', 'wall', 'wall_window']], sideWindow: 'wall_window',
  things: [['mail_lockers', -5.5, -6.5, 0, 23], ['sofa', 3, -5, 0, 4], ['armchair', 5.5, -3, 3, 3], ['coffee_table', 3, -3.25, 0, 18], ['rug', 3, -3.25, 0, 11], ['notice_board', -2.5, -6.5, 0, 18], ['plant', 7, -6, 0, 1], ['painting', 3, -7, 0, 11], ['painting', 0.5, -7, 0, 4], ['lamp_floor', 5.25, -6, 0, 22], ['plant', -7, 4, 0, 1], ['shop_counter', -6, -2, 1, 19], ['sign_flats', 1, 5, 0, 9], ['yard_bench', -5, 5.75, 0, 18], ['bush', 3.75, 5.75, 0, 7]],
}, {
  name: 'Apartments', line: 'Four floors of neighbours. The hall is always lit.', opens: [{ label: 'Go to your own place', href: '/play/city?spot=sts.home' }],
  folk: [{ who: 'keeper', at: [-6.85, -2], yaw: Math.PI / 2, when: ALWAYS }, { who: 'regular', at: [2.5, -4.9], yaw: 0, sit: true, when: ['evening', 'night'] }, { who: 'regular', at: [-1.5, -5.3], yaw: Math.PI, when: ['morning'] }, { who: 'regular', at: [-5.2, 5.85], yaw: 0, sit: true, out: true, when: ['midday', 'evening'] }],
});

// ── the second row: the app's own rooms that had no door in the city ──
/** Tailor: 10 x 10 m. The Closet's door. */
const TAILOR = T({
  id: 'tailor', use: 'shop', w: 5, d: 5, floors: 2, wall: { m: 0, col: 7 }, front: { m: 0, col: 9 }, trim: 1, floor: { m: 2, col: 2 }, roof: { kind: 'flat', col: 7 },
  fronts: [['shop_window', 'shop_window', 'shop_door', 'shop_window', 'shop_window'], ['wall_shutters', 'wall', 'wall_shutters', 'wall', 'wall_shutters']], sideWindow: 'wall_window',
  things: [['clothes_rail', -3.75, -5.25, 0, 13], ['clothes_rail', -1.5, -5.25, 0, 6], ['clothes_rail', -4.5, -2.5, 1, 11], ['mirror', 4.25, -5.5, 0, 18], ['mirror', 3, -5.5, 0, 18], ['rug', 3.25, -4, 0, 8], ['shop_counter', 0.75, -3, 0, 9], ['shelf', 4.75, -1.25, 3, 1], ['armchair', 3.5, 1.5, 3, 8], ['armchair', -3.75, 1.5, 1, 8], ['plant', 4.25, 3.25, 0, 1], ['lamp_floor', -4.25, 3.25, 0, 22],
    ['yard_bench', -3, 4.75, 0, 9], ['awning', -3, 4, 0, 7], ['awning', 3, 4, 0, 7], ['sign_tailor', 1, 4, 0, 9]],
}, {
  name: 'Tailor', line: 'Rails of colour and two good mirrors.', opens: [{ label: 'Open the Closet', href: '/closet' }, { label: 'Your player', href: '/creator' }],
  folk: [{ who: 'keeper', at: [0.75, -4], yaw: 0, when: DAY }, { who: 'regular', at: [3.4, -3.8], yaw: Math.PI, when: ['midday', 'evening'] }, { who: 'regular', at: [-3.65, 1.5], yaw: Math.PI / 2, sit: true, when: ['evening'] }],
});
/** Library: 12 x 10 m. The exercise library's door, and the lessons'. */
const LIBRARY = T({
  id: 'library', use: 'community', w: 6, d: 5, floors: 1, wall: { m: 3, col: 2 }, front: { m: 3, col: 2 }, trim: 17, floor: { m: 2, col: 17 }, roof: { kind: 'hip', col: 2 },
  fronts: [['wall_wide', 'wall_wide', 'shop_door', 'wall_wide', 'wall_wide', 'wall_wide']],
  things: [['shelf', -5.25, -5.5, 0, 19], ['shelf', -4, -5.5, 0, 19], ['shelf', -2.75, -5.5, 0, 19], ['shelf', 2.75, -5.5, 0, 19], ['shelf', 4, -5.5, 0, 19], ['shelf', 5.25, -5.5, 0, 19], ['shelf', -5.5, -2.75, 1, 19], ['shelf', -5.5, -1.5, 1, 19], ['shop_counter', 0, -4.25, 0, 17], ['long_table', 3.25, -1.5, 1, 18], ['armchair', -3.25, 0.75, 1, 17], ['armchair', -0.75, 0.75, 3, 17], ['coffee_table', -2, 0.75, 1, 18], ['rug', -2, 0.75, 0, 3], ['lamp_floor', -4.75, 2.75, 0, 22], ['plant', 5.25, 2.75, 0, 1],
    ['yard_bench', 3, 4.75, 0, 17], ['notice_board', -4, 4.75, 0, 18], ['sign_library', -2, 4, 0, 17]],
}, {
  name: 'Library', line: 'Every exercise, shown and explained. Take your time.', opens: [{ label: 'Look up an exercise', href: '/train/library' }, { label: 'Lessons', href: '/education' }, { label: 'Watch and learn', href: '/learn' }],
  folk: [{ who: 'keeper', at: [0, -5.2], yaw: 0, when: DAY }, { who: 'regular', at: [-3.15, 0.75], yaw: Math.PI / 2, sit: true, when: ['morning', 'evening'] }, { who: 'regular', at: [-3.6, -4.2], yaw: Math.PI, when: ['midday'] }, { who: 'regular', at: [3, 4.85], yaw: 0, sit: true, out: true, when: ['midday'] }],
});
/** The coaches' office: 8 x 10 m. */
const COACHES = T({
  id: 'coaches', use: 'studio', w: 4, d: 5, floors: 2, wall: { m: 2, col: 11 }, front: { m: 0, col: 12 }, trim: 1, floor: { m: 0, col: 18 }, roof: { kind: 'flat', col: 1 },
  fronts: [['shop_window', 'shop_door', 'shop_window', 'shop_window'], ['wall_window', 'wall', 'wall_window', 'wall_window']], sideWindow: 'wall_window',
  things: [['shop_counter', -2, -3.75, 0, 12], ['big_screen', 1.75, -5.5, 0, 12], ['training_mat', 1.75, -3.25, 0, 14], ['dumbbells', 3.5, -3, 3, 22], ['ball_rack', 3.5, -1.25, 3, 22], ['notice_board', -2, -5.5, 0, 18], ['sofa', 2.5, 1.5, 3, 11], ['coffee_table', 1, 1.5, 1, 18], ['plant', 3.25, 3.25, 0, 1], ['lamp_floor', -3.25, 3, 0, 22], ['painting', -4, 0, 1, 11],
    ['sign_coach', 0, 4, 0, 12], ['yard_bench', 2, 4.75, 0, 12]],
}, {
  name: 'Coaches’ office', line: 'Ask a coach. Someone is always happy to look at your form.', opens: [{ label: 'Open coaching', href: '/coach' }, { label: 'Your progress', href: '/train/progress' }],
  folk: [{ who: 'keeper', at: [-2, -4.65], yaw: 0, when: DAY }, { who: 'regular', at: [1.6, -3.2], yaw: Math.PI, when: ['morning', 'evening'] }, { who: 'regular', at: [2.4, 1.5], yaw: -Math.PI / 2, sit: true, when: ['midday', 'evening'] }],
});
/** The makers' workshop: 12 x 10 m. The door to making your own. */
const WORKSHOP = T({
  id: 'workshop', use: 'studio', w: 6, d: 5, floors: 1, wall: { m: 1, col: 10 }, front: { m: 1, col: 10 }, trim: 1, floor: { m: 3, col: 20 }, roof: { kind: 'gable', col: 6 },
  fronts: [['wall_wide', 'wall_wide', 'wall_wide', 'shop_door', 'wall_wide', 'wall_wide']],
  things: [['big_screen', -4, -5.5, 0, 18], ['big_screen', -1.5, -5.5, 0, 18], ['big_screen', 1, -5.5, 0, 18], ['stool', -4, -4, 0, 23], ['stool', -1.5, -4, 0, 5], ['stool', 1, -4, 0, 14], ['shop_counter', 4.5, -3.75, 0, 11], ['shelf', 4.5, -5.5, 0, 18], ['long_table', -3.25, 0.25, 0, 18], ['rug', 3.25, 0.75, 0, 3], ['cushion', 2.5, 0.75, 0, 6], ['cushion', 3.75, 1.25, 0, 14], ['cushion', 3.25, 0.25, 0, 23], ['plant', 5.25, 3.25, 0, 1], ['lamp_floor', -5.25, 3, 0, 22], ['painting', 6, 0, 3, 14],
    ['sign_workshop', 0, 4, 0, 10], ['yard_bench', -4, 4.75, 0, 11]],
}, {
  name: 'Makers’ workshop', line: 'Everything in this city was made by someone. Make the next thing.', opens: [{ label: 'Make something', href: '/create' }],
  folk: [{ who: 'keeper', at: [4.5, -4.65], yaw: 0, when: DAY }, { who: 'regular', at: [-4, -3.95], yaw: Math.PI, sit: true, when: ['midday', 'evening'] }, { who: 'regular', at: [1, -3.95], yaw: Math.PI, sit: true, when: ['morning', 'evening'] }, { who: 'regular', at: [-4, 4.85], yaw: 0, sit: true, out: true, when: ['evening'] }],
});
/** Card shop: 8 x 10 m. */
const CARDS = T({
  id: 'cards', use: 'shop', w: 4, d: 5, floors: 2, wall: { m: 0, col: 3 }, front: { m: 0, col: 19 }, trim: 0, floor: { m: 0, col: 19 }, roof: { kind: 'flat', col: 0 },
  fronts: [['shop_window', 'shop_window', 'shop_door', 'shop_window'], ['wall_flowerbox', 'wall', 'wall_flowerbox', 'wall']], sideWindow: 'wall_window',
  things: [['card_case', -2, -3.75, 0, 19], ['card_case', 0.25, -3.75, 0, 19], ['card_case', -3.5, -0.75, 1, 19], ['shelf', -2.5, -5.5, 0, 19], ['shelf', 2.75, -5.5, 0, 19], ['cafe_table', 2.25, 0.25, 0, 18], ['chair', 2.25, -0.75, 0, 5], ['chair', 2.25, 1.25, 2, 5], ['painting', 0, -6, 0, 3], ['painting', 4, 0.25, 3, 14], ['plant', -3.25, 3, 0, 1], ['lamp_floor', 3.25, 3, 0, 22],
    ['awning', -2, 4, 0, 3], ['sign_cards', 2, 4, 0, 9]],
}, {
  name: 'Card shop', line: 'Your cards behind the glass, and a table to compare them.', opens: [{ label: 'Look at your cards', href: '/cards' }, { label: 'Your signature', href: '/signature' }],
  folk: [{ who: 'keeper', at: [-0.9, -4.65], yaw: 0, when: DAY }, { who: 'regular', at: [2.25, -0.65], yaw: 0, sit: true, when: ['midday', 'evening'] }, { who: 'regular', at: [2.25, 1.15], yaw: Math.PI, sit: true, when: ['evening'] }],
});

export const BUILDING_TEMPLATES: readonly BuildingTemplate[] = [STORE, BARBER, CAFE, GYM, FLATS, CENTRE, TAILOR, LIBRARY, COACHES, WORKSHOP, CARDS];
export const buildingTemplate = (id: string): BuildingTemplate | undefined => BUILDING_TEMPLATES.find((t) => t.id === id);
