/**
 * LANTERNSIDE, PHASE 9 "LIFE II" — the Laundromat, the Photo Booth and the Mailbox (lane/city-c9; docs/WORLD-LOCATIONS-SPEC.md §4b
 * item 9, "More places that make it alive"). Pure: no Babylon (the near mesh is cityVehiclesView's, the cards app/play/city).
 *
 *   the Laundromat  Stormside (NEW): "wash your kit while a TV shows highlights". On the street face across from the Corner Store.
 *                   It opens the Closet (its kit: the Clothing and Wear tabs). Its TV stays DARK: the channel is left out (owner
 *                   2026-12-16). It follows `city.stormside` (shipped 1 since card c-storm, 2026-12-17), so it is built and shown with Stormside.
 *   the Photo Booth Crossroads, beside Evolution Hall: your card (the card editor) and your week's share card (`/profile/week`, its
 *                   own share sheet). It NEVER posts for you: every share is the page's own, on your tap.
 *   the Mailbox     at Your Place (Stormside, beside its arch): your squads (`GET /api/groups`, read-only) and your party's notice
 *                   (the party client's state, already on the page). Read-only: it writes nothing, sends nothing, stores nothing.
 *
 * Near only: the far city's ONE mesh is at its shared cap (C1 + 4,492 of 4,500 triangles), so none of these is a far arch
 * (cityArches skips ERRAND_IDS): they are drawn in the vehicles' near mesh only where their piece is near. Not solid. Every number
 * is a first-cut layout size ([TUNE]).
 */

import type { Building } from './cityBlocks';
import { CITY_MIN_X, CITY_MIN_Z, PIECE_M } from './cityLayout';

export type ErrandKind = 'laundromat' | 'photobooth' | 'mailbox';
export interface ErrandPlace {
  id: string;
  kind: ErrandKind;
  name: string;
  district: string;
  /** What it is (the card's line). */
  line: string;
  /** A rule it keeps (the card's small line). */
  note: string;
  /** Its real pages, one tap each (none: the card shows its own read-only contents, the Mailbox). */
  opens: ReadonlyArray<{ label: string; href: string }>;
  /** The façade's base (it faces north, −z), the walk-up ring, where you stand coming back and the point you face. */
  x: number;
  z: number;
  ring: readonly [number, number];
  back: readonly [number, number];
  face: readonly [number, number];
  /** Shown with Stormside (`city.stormside`), as the Laundromat. */
  stormside: boolean;
}

/** Their walk-up ring (smaller than a door's: they stand beside other places). [TUNE] */
export const ERRAND_RING_R = 2.5;

/** The three (ids as the spec's other places: district prefix, then the place). */
export const ERRAND_PLACES: readonly ErrandPlace[] = [
  {
    id: 'sts.laundromat', kind: 'laundromat', name: 'The Laundromat', district: 'stormside',
    line: 'Wash your kit while the machines hum. Your kit lives in the Closet: the Clothing and Wear tabs.',
    note: 'The TV over the machines is dark for now.',
    opens: [{ label: 'Your kit in the Closet', href: '/closet' }],
    // the north face of block city.7.11.00, across the street from the Corner Store (between the street lamps at x 296 and 312)
    x: 304, z: 262.9, ring: [304, 260.2], back: [298, 257.6], face: [304, 266], stormside: true,
  },
  {
    id: 'xr.photobooth', kind: 'photobooth', name: 'The Photo Booth', district: 'crossroads',
    line: 'Your card and your week, ready to share. Pick a pose on your card; your week makes its own share card.',
    note: 'The booth never posts for you. You choose if and where to share.',
    opens: [{ label: "Your week's share card", href: '/profile/week' }, { label: 'Your card', href: '/profile/edit' }],
    // a booth standing on its own beside Evolution Hall's door (its slot at x 560), before the next slot (576)
    x: 568, z: 99.9, ring: [568, 96.6], back: [568, 91], face: [568, 101], stormside: false,
  },
  {
    id: 'sts.mailbox', kind: 'mailbox', name: 'The Mailbox', district: 'stormside',
    line: 'Your squads and your party, in one place. Read-only: nothing here sends anything.',
    note: 'Joining a squad or a party stays on its own page.',
    opens: [{ label: 'Your squads', href: '/squads' }, { label: 'Your party', href: '/party' }],
    // a post at Your Place's street face (its arch at x 336), west of it, clear of the lamp at x 328
    x: 325.6, z: 197.2, ring: [325.6, 194.2], back: [321, 189.5], face: [325.6, 199], stormside: false,
  },
];
export const ERRAND_IDS: readonly string[] = ERRAND_PLACES.map((p) => p.id);

/** The places shown with these switches: `city.lifeSpots`, and the Laundromat only while Stormside is built. */
export function cityErrands(spotsOn: boolean, stormside: boolean): readonly ErrandPlace[] {
  if (!spotsOn) return [];
  return ERRAND_PLACES.filter((p) => !p.stormside || stormside);
}
export const errandById = (id: string | null | undefined): ErrandPlace | undefined => (id ? ERRAND_PLACES.find((p) => p.id === id) : undefined);
export const errandPieceOf = (p: Pick<ErrandPlace, 'x' | 'z'>): [number, number] => [Math.floor((p.x - CITY_MIN_X) / PIECE_M), Math.floor((p.z - 1 - CITY_MIN_Z) / PIECE_M)];

const box = (id: string, x0: number, x1: number, z0: number, z1: number, y0: number, h: number, wall: string, roof = wall): Building =>
  ({ id, minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1), y0, h, wall, roof, windows: false, open: true });

/** One place's near boxes (vertex colour). Each faces north (−z) from its base. */
export function errandBoxes(p: ErrandPlace): Building[] {
  const { x, z } = p, id = `errand.${p.id}`, out: Building[] = [];
  switch (p.kind) {
    case 'laundromat': {
      // a shopfront on the block's face: a wide window with two machines behind it, a door, an awning, the sign, the dark TV
      out.push(box(`${id}.front`, x - 4.2, x + 4.2, z - 0.12, z, 0, 3.4, '#6F8B96'));
      out.push(box(`${id}.window`, x - 3.8, x + 0.6, z - 0.16, z - 0.12, 0.6, 2.7, '#A9C7D1'));
      for (const dx of [-2.6, -0.8]) {
        out.push(box(`${id}.machine${dx}`, x + dx - 0.6, x + dx + 0.6, z - 0.2, z - 0.16, 0.8, 2.0, '#E8ECEE'));
        out.push(box(`${id}.drum${dx}`, x + dx - 0.35, x + dx + 0.35, z - 0.24, z - 0.2, 1.05, 1.75, '#3C4A52'));
      }
      out.push(box(`${id}.door`, x + 1.4, x + 3.2, z - 0.16, z - 0.12, 0, 2.6, '#2F3B42'));
      out.push(box(`${id}.awning`, x - 4.4, x + 4.4, z - 1.3, z, 3.4, 3.6, '#2E7D9A', '#2E7D9A'));
      out.push(box(`${id}.sign`, x - 2.6, x + 2.6, z - 0.2, z - 0.12, 3.75, 4.5, '#F4F1E6', '#2E7D9A'));
      out.push(box(`${id}.tv`, x + 1.0, x + 2.2, z - 0.4, z - 0.12, 2.75, 3.3, '#15181B'));   // dark: the channel is left out
      break;
    }
    case 'photobooth': {
      // a booth: its cabin, a curtain on its street side, a little roof and the sign, a strip of four frames on its side
      out.push(box(`${id}.cabin`, x - 0.8, x + 0.8, z - 0.6, z + 0.6, 0, 2.3, '#C8453A', '#2A2A2E'));
      out.push(box(`${id}.curtain`, x - 0.55, x + 0.55, z - 0.64, z - 0.6, 0.35, 2.0, '#F2C14E'));
      out.push(box(`${id}.roof`, x - 0.95, x + 0.95, z - 0.75, z + 0.75, 2.3, 2.45, '#2A2A2E'));
      out.push(box(`${id}.sign`, x - 0.8, x + 0.8, z - 0.66, z - 0.6, 2.45, 2.85, '#FFF4D6', '#2A2A2E'));
      for (let i = 0; i < 4; i++) out.push(box(`${id}.strip${i}`, x + 0.8, x + 0.84, z - 0.35 + i * 0.22 - 0.09, z - 0.35 + i * 0.22 + 0.09, 1.0, 1.25 + i * 0.001, i % 2 ? '#F7F1E3' : '#3A3A40'));
      break;
    }
    case 'mailbox': {
      // a post and a box with its flag, Your Place's number plate on the wall behind
      out.push(box(`${id}.post`, x - 0.06, x + 0.06, z - 0.06, z + 0.06, 0, 1.0, '#3A3A40'));
      out.push(box(`${id}.box`, x - 0.25, x + 0.25, z - 0.3, z + 0.3, 1.0, 1.4, '#2F5E9E', '#2A4E84'));
      out.push(box(`${id}.flag`, x + 0.25, x + 0.29, z - 0.05, z + 0.05, 1.15, 1.55, '#E0483A'));
      out.push(box(`${id}.plate`, x - 0.3, x + 0.3, z + 0.62, z + 0.7, 1.6, 2.0, '#E8D9A8'));
      break;
    }
  }
  return out;
}
