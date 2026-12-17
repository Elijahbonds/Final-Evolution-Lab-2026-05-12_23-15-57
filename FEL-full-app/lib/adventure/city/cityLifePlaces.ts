/**
 * LANTERNSIDE, PHASE 8 "LIFE I: PEOPLE" — where the five places stand and what is drawn (lane/city-c8; the cards are
 * cityLifeLinks.ts, the people cityLifePeople.ts, the meshes cityLifeView.ts).
 *
 *   far      the Voice Booth Wall (Evolution Hall's), the Radio Tower and the Made-Game Portals take the slots their dark arches had
 *            (cityArches.archSlotOf), as every phase before did, and are drawn in the far city's ONE mesh as that arch's own four
 *            boxes re-coloured: the far mesh is exactly the same size (it is at its shared 4,500-triangle cap, never raised).
 *   near     everything else, in ONE small mesh of the view's own (vertex colour, no texture, no file), built only from the places on
 *            the pieces the near rings hold: the Legends Wall and the Walk of Fame on the seam street (Venice's two: Venice's park
 *            and its code are untouched, as city-c4a's and city-c5's Venice places), the booth's mic and frames, the tower's mast
 *            and red light, the two extra portal frames and their makers' plates, and the posters and the trophy case beside the
 *            Commons Courts' and Blossom Park's doors. A frame with a card is painted in that card's accent; an empty one is dark.
 *   drained  the Radio Tower waits on Chapter 2 (its spec card): under env-restore's life level (`world.lifeOn`, shipped 0) while
 *            `chapter.ch02.done` is unset its red light is off ("static"); its door still opens its booth (C2's rule). city-c7's
 *            restore machinery has not landed; when it does, this is the one flag to hand it.
 *
 * Nothing is solid (C3's rule: a façade, a plate in the street, a poster on two posts). Pure: no Babylon. Every number is a
 * first-cut layout size ([TUNE]), not a tuned feel number.
 */

import type { Building, Patch } from './cityBlocks';
import { archSlotOf } from './cityArches';
import { BLOSSOM_COURT, COMMONS_COURTS, CITY_DOORS, doorFrame, type DoorsOn } from './cityDoors';
import { BACK_OUT, clearAt } from './cityServices';
import { CITY_MIN_X, CITY_MIN_Z, CITY_RING_R, PIECE_M } from './cityLayout';
import { FAME_PLATES, LEGEND_MODES, LIFE_CARDS, PORTAL_FRAMES, litPortals, shownVoices, type CityLifeCards, type LifePlaceCard } from './cityLifeLinks';
import { lifeFromFlags, lifeSwitches, urlNumber } from '@/lib/worldLife/level';
import { readDeviceStory } from '@/lib/worldLife/worlds';

export interface LifeDoor extends LifePlaceCard {
  /** The façade's base: an arch slot (its face looks north, −z), or a Venice place's spot on the seam street. */
  x: number;
  z: number;
  onWall: boolean;
  /** A Venice place: the side of the seam street it stands on (−1: the south side, looking north), else 0. */
  side: -1 | 0;
  ring: readonly [x: number, z: number];
  back: readonly [x: number, z: number];
  face: readonly [x: number, z: number];
  isDrained: boolean;
}

/** Venice's two on the seam street's south side (cityLayout SEAM: x 46–160, z −32…−8), clear of city-c4a's arcade (98) and city-c5's
 *  Break (120): the Legends Wall between them, the Walk of Fame's plates past the Break's end, where the south side is free. [TUNE] */
export const VENICE_LIFE: Readonly<Record<string, { x: number }>> = { 'ven.legends': { x: 111 }, 'ven.walkoffame': { x: 144 } };
const SEAM_S = -8;

/** A life ring shows only while it is the nearest within this many metres (one at a time, city-c5's rule). [TUNE] */
export const LIFE_RING_SHOW_M = 12;

/** Is the Radio Tower drained on this device (world.lifeOn on and Chapter 2 not done)? Off (shipped) it is on air. */
export function lifeDrainedNow(search?: string): boolean {
  try {
    // lane/city-c7's one-load preview `?city.life=<0..1>` (every story place at that level, whatever the switches): the tower too
    const preview = urlNumber('city.life', search);
    if (preview !== null) return preview < 1;
    if (!lifeSwitches().on) return false;
    const story = readDeviceStory();
    return LIFE_CARDS.some((c) => !!c.unlock && lifeFromFlags([c.unlock], story) < 1);
  } catch { return false; }
}

const cache = new Map<string, LifeDoor[]>();

/** The switches with the life level read on this device (`lifeDrained`: the Radio Tower drawn drained). Off: unchanged. */
export const withLifeDrained = (o: DoorsOn): DoorsOn => (o.life ? { ...o, lifeDrained: lifeDrainedNow() } : o);

/** The five places with these switches (none unless `city.lifeNpcs` is on); `o.lifeDrained`: the story-gated one is drawn drained. */
export function cityLifeDoors(o: DoorsOn): readonly LifeDoor[] {
  if (!o.life) return [];
  const drained = !!o.lifeDrained;
  const key = `${+o.hoops}${+o.story}${+drained}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const out: LifeDoor[] = [];
  for (const c of LIFE_CARDS) {
    const isDrained = drained && !!c.unlock;
    const v = VENICE_LIFE[c.id];
    if (v) {
      const f = SEAM_S;   // the south side: its face at z −8 looks north across the street (−z)
      // the wall and the plates' sign stand half a metre back off the street (their frames and sign never on it)
      out.push({ ...c, x: v.x, z: f + 0.5, onWall: false, side: -1, ring: [v.x, f - 4], back: [v.x, f - 11], face: [v.x, f + 1], isDrained });
      continue;
    }
    const slot = archSlotOf(c.id, o);
    if (!slot) continue;   // cityLifePlaces.test.ts holds that every city place has its slot
    const [dx, dz] = BACK_OUT.find(([a, b]) => clearAt(slot.x + a, slot.z - b, o)) ?? [0, CITY_RING_R + 2];
    out.push({ ...c, x: slot.x, z: slot.z, onWall: slot.onWall, side: 0, ring: slot.ring, back: [slot.x + dx, slot.z - dz], face: [slot.x, slot.z], isDrained });
  }
  cache.set(key, out);
  return out;
}

export const lifeDoorById = (id: string | null | undefined, o: DoorsOn): LifeDoor | undefined => (id ? cityLifeDoors(o).find((d) => d.id === id) : undefined);

/** The piece a place's near geometry belongs to (a Venice place: the street's south half). */
export const lifePieceOf = (d: Pick<LifeDoor, 'x' | 'z' | 'side'>): [k: number, r: number] =>
  [Math.floor((d.x - CITY_MIN_X) / PIECE_M), Math.floor((d.z + (d.side ? d.side * 4 : 0) - CITY_MIN_Z) / PIECE_M)];

const box = (id: string, x0: number, x1: number, z0: number, z1: number, y0: number, h: number, wall: string, roof = wall): Building =>
  ({ id, minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1), y0, h, wall, roof, windows: false, open: true });
const patch = (minX: number, maxX: number, minZ: number, maxZ: number, color: string, y: number): Patch => ({ minX, maxX, minZ, maxZ, color, y });

/** The far mesh's share: each city place as its dark arch's four boxes, re-coloured (the same count: the far mesh does not grow).
 *  Venice's two draw nothing here. */
export function lifeDoorBoxes(doors: readonly LifeDoor[]): Building[] {
  const out: Building[] = [];
  for (const d of doors) {
    if (d.side) continue;
    const { frame, trim, lit } = d.colors;
    out.push(...doorFrame(`life.${d.id}`, d.x, d.z, 'n', { post: frame, lintel: d.isDrained ? '#4A4F5C' : trim, opening: d.isDrained ? '#262A32' : lit }, 3, 3.8));
  }
  return out;
}

/** What the near frames are painted with: a card's accent, or null (an empty frame, drawn dark). */
export interface LifePaint {
  legends: ReadonlyArray<string | null>;
  fame: ReadonlyArray<string | null>;
  voices: ReadonlyArray<string | null>;
  portals: ReadonlyArray<string | null>;
}
export const EMPTY_PAINT: LifePaint = { legends: [null, null, null, null], fame: Array(FAME_PLATES).fill(null), voices: [null, null, null], portals: Array(PORTAL_FRAMES).fill(null) };

/** PURE: the paint for the cleared cards (each frame its card's accent; an empty frame null, drawn dark). */
export function lifePaintOf(cards: CityLifeCards): LifePaint {
  const pad = (a: Array<string | null>, n: number) => [...a.slice(0, n), ...Array(Math.max(0, n - a.length)).fill(null)] as Array<string | null>;
  return {
    legends: LEGEND_MODES.map((m) => cards.legends[m]?.accent ?? null),
    fame: pad(cards.fame.map((c) => c.accent), FAME_PLATES),
    voices: pad(shownVoices(cards).map((v) => v.card.accent), 3),
    portals: pad(litPortals(cards).map((p) => p.card.accent), PORTAL_FRAMES),
  };
}

export interface LifeNear { boxes: Building[]; patches: Patch[] }

/** The near mesh's share for one place. */
export function lifeNearOf(d: LifeDoor, paint: LifePaint = EMPTY_PAINT): LifeNear {
  const boxes: Building[] = [], patches: Patch[] = [];
  const { frame, trim, lit } = d.colors, id = `lifen.${d.id}`, x = d.x, z = d.z;
  const DARK = '#262A32';
  switch (d.look) {
    case 'wall': {
      // a painted wall facing north across the street, four frames on it (each court's king), a gold band over them
      boxes.push(box(`${id}.wall`, x - 4.4, x + 4.4, z, z + 0.45, 0, 3.4, frame, trim));
      boxes.push(box(`${id}.band`, x - 4.4, x + 4.4, z - 0.08, z, 3.0, 3.35, trim));
      [-3.15, -1.05, 1.05, 3.15].forEach((dx, i) => {
        boxes.push(box(`${id}.frame${i}`, x + dx - 0.85, x + dx + 0.85, z - 0.1, z, 0.8, 2.8, trim));
        boxes.push(box(`${id}.card${i}`, x + dx - 0.68, x + dx + 0.68, z - 0.14, z - 0.1, 0.97, 2.63, paint.legends[i] ?? DARK));
      });
      break;
    }
    case 'plates': {
      // brass plates flush in the street's south kerb lane, a card's accent inset in each set plate; a small sign at the west end
      const n = FAME_PLATES, step = 3.4, x0 = x - ((n - 1) * step) / 2, pz = z - 3;
      for (let i = 0; i < n; i++) {
        const px = x0 + i * step;
        patches.push(patch(px - 0.75, px + 0.75, pz - 0.55, pz + 0.55, trim, 0.026));
        patches.push(patch(px - 0.55, px + 0.55, pz - 0.38, pz + 0.38, paint.fame[i] ?? '#6E5A34', 0.03));
      }
      boxes.push(box(`${id}.signpost`, x0 - 3.2, x0 - 3.0, z - 0.4, z - 0.2, 0, 1.3, frame));
      boxes.push(box(`${id}.sign`, x0 - 3.9, x0 - 2.3, z - 0.46, z - 0.4, 1.3, 2.2, lit, frame));
      break;
    }
    case 'booth': {
      // the mic on its stand in front of the door; three frames on the wall to the door's east (a signed voice card each)
      boxes.push(box(`${id}.micstand`, x - 1.6, x - 1.5, z - 1.6, z - 1.5, 0, 1.5, '#2A2A2E'));
      boxes.push(box(`${id}.mic`, x - 1.66, x - 1.44, z - 1.66, z - 1.44, 1.5, 1.78, '#9AA0A8'));
      [3.3, 4.9, 6.5].forEach((dx, i) => {
        boxes.push(box(`${id}.frame${i}`, x + dx - 0.65, x + dx + 0.65, z - 0.1, z, 1.1, 2.9, frame));
        boxes.push(box(`${id}.card${i}`, x + dx - 0.5, x + dx + 0.5, z - 0.14, z - 0.1, 1.25, 2.75, paint.voices[i] ?? DARK));
      });
      boxes.push(box(`${id}.sign`, x - 2.2, x + 2.2, z - 0.2, z - 0.02, 4.4, 5.2, trim, frame));
      break;
    }
    case 'tower': {
      // a thin mast beside the door, two cross-arms, and the red light at its top (dark while drained: "static")
      const mx = x + 4.2, mz = z - 0.9;
      boxes.push(box(`${id}.mast`, mx - 0.3, mx + 0.3, mz - 0.3, mz + 0.3, 0, 24, frame));
      for (const y of [12, 19]) boxes.push(box(`${id}.arm${y}`, mx - 1.4, mx + 1.4, mz - 0.08, mz + 0.08, y, y + 0.16, frame));
      boxes.push(box(`${id}.light`, mx - 0.35, mx + 0.35, mz - 0.35, mz + 0.35, 24, 24.7, d.isDrained ? '#3A1A1A' : trim));
      boxes.push(box(`${id}.sign`, x - 2.2, x + 2.2, z - 0.2, z - 0.02, 4.4, 5.2, d.isDrained ? '#4A4F5C' : lit, frame));
      break;
    }
    case 'portals': {
      // the far mesh draws the middle frame (the arch's boxes); here the two beside it, and a maker's plate on a post by each
      [-6, 6].forEach((dx, i) => {
        boxes.push(...doorFrame(`${id}.f${i}`, x + dx, z, 'n', { post: frame, lintel: trim, opening: paint.portals[i + 1] ?? lit }, 3, 3.8));
      });
      [-6, 0, 6].forEach((dx, i) => {
        const px = x + dx + 2.4;
        boxes.push(box(`${id}.platepost${i}`, px - 0.06, px + 0.06, z - 0.86, z - 0.74, 0, 1.0, frame));
        boxes.push(box(`${id}.plate${i}`, px - 0.4, px + 0.4, z - 0.86, z - 0.8, 1.0, 1.5, paint.portals[i] ?? DARK, frame));
      });
      break;
    }
  }
  return { boxes, patches };
}

// ── the posters and the trophy case (beside C2's court doors) ──────────────────────────────────────────────────────────────

export interface LifeFixture { id: string; door: string; x: number; z: number; kind: 'poster' | 'trophies' }
/** A poster (this week's signature challenges) by each court's door, and the trophy case (your bests) by the Commons Courts'. */
export const LIFE_FIXTURES: readonly LifeFixture[] = [
  { id: 'poster.commons', door: 'com.courts', x: COMMONS_COURTS.cx - 6, z: 6.5, kind: 'poster' },
  { id: 'trophies.commons', door: 'com.courts', x: COMMONS_COURTS.cx + 6, z: 6.5, kind: 'trophies' },
  { id: 'poster.blossom', door: 'com.blossom', x: BLOSSOM_COURT.cx - 6, z: 77.5, kind: 'poster' },
];
/** The fixtures of the doors that are on (C2's hoops switch). */
export const lifeFixtures = (o: DoorsOn): LifeFixture[] => (o.life && o.hoops ? LIFE_FIXTURES.filter((f) => CITY_DOORS.some((d) => d.id === f.door)) : []);
export const fixturePieceOf = (f: Pick<LifeFixture, 'x' | 'z'>): [k: number, r: number] => [Math.floor((f.x - CITY_MIN_X) / PIECE_M), Math.floor((f.z - CITY_MIN_Z) / PIECE_M)];

export function fixtureNearOf(f: LifeFixture): LifeNear {
  const id = `lifef.${f.id}`, x = f.x, z = f.z, boxes: Building[] = [];
  if (f.kind === 'poster') {
    for (const s of [-1, 1]) boxes.push(box(`${id}.post${s}`, x + s * 1.2 - 0.06, x + s * 1.2 + 0.06, z - 0.06, z + 0.06, 0, 2.5, '#2A2A2E'));
    boxes.push(box(`${id}.board`, x - 1.15, x + 1.15, z - 0.05, z + 0.05, 0.9, 2.4, '#FFE9B0', '#2A2A2E'));
    boxes.push(box(`${id}.header`, x - 1.15, x + 1.15, z - 0.07, z + 0.07, 2.12, 2.4, '#E0483A', '#2A2A2E'));
  } else {
    boxes.push(box(`${id}.plinth`, x - 0.9, x + 0.9, z - 0.35, z + 0.35, 0, 0.9, '#5A4632'));
    boxes.push(box(`${id}.back`, x - 0.9, x + 0.9, z + 0.25, z + 0.35, 0.9, 2.0, '#2A2A2E'));
    [-0.55, 0, 0.55].forEach((dx, i) => boxes.push(box(`${id}.cup${i}`, x + dx - 0.14, x + dx + 0.14, z - 0.14, z + 0.14, 0.9, 1.25 + (i === 1 ? 0.15 : 0), '#E0B24A')));
  }
  return { boxes, patches: [] };
}
