/**
 * THE COAST'S ASSETS, DETAILED — open-world pass, phase 5 (lane/open-world-2): each asset.
 *
 * The zone's built things are the plainest in the game: a house is a box, a roof and a door; the boat is five boxes; the
 * surf spot's marker is a squashed ball. The owner's Meshy exports do not fit here: the smallest building (`store.glb`) is
 * 6 MB and the zone's whole place has 0.4 MB of texture room left on a phone (PLACE_TEX_MB, scripts/coast-zone-budget-tests.ts;
 * the surfboard alone was measured at 31,000 triangles and 16 MB). So this details what is there, the way it was built:
 * small coloured boxes, merged into the meshes that already draw (the town's one mesh, the boat's one mesh). No new file, no
 * new texture, no new draw; 12 triangles a box.
 *
 *   houses     a plinth, two front windows with frames and flower boxes, a window each side, a step and an awning at the
 *              door, a chimney
 *   the boat   cabin windows, a windscreen, rails on stanchions, a mast with a pennant, a life ring, fenders on the dock side,
 *              a stern bench
 *   the decks  a lantern on every third post of the dock and the bridge
 *   the spots  a board rack and a second board at the surf break, net strings at the beach net, tee markers and a cup at the
 *              tee, a row of start lights on the kart gantry
 *
 * Pure data: no Babylon. `coast.assetDetail` ships 0 (nobody has seen it). zoneTownView and zoneView add the boxes when on.
 */

import { BOAT_AT, DECKS, SEA_Y, deckSurfaceY, terrainY } from './zoneLayout';
import { HOUSES, SPORT_SPOTS, houseBase, type House } from './zoneTown';

/** coast.assetDetail: 1 = the houses, the boat, the decks and the sports markers carry their details (new, unseen); 0 = as shipped. */
export const COAST_ASSET_DETAIL = 0;

/** One coloured box. Its centre, its size, a turn about the vertical (yaw) and a lean about its length (roll), its colour. */
export interface DetailBox {
  id: string;
  x: number; y: number; z: number;
  w: number; h: number; d: number;
  yaw?: number; roll?: number;
  color: string;
}

const GLASS = '#2E4A62', FRAME = '#FBFAF5', STONE = '#9A9488', STEP = '#B8B0A0', BRICK = '#8C6B5A', POT = '#B5533C', LEAF = '#4C9E58';

/** How far a window's glass and frame stand out from the wall (m): proud of it, so they never fight the wall for the pixel. */
export const PROUD = { frame: 0.04, glass: 0.07 } as const;
/** A front window's centre above the ground at the door (m), and its size (m). [TUNE] */
export const WINDOW = { upM: 1.65, size: 1.0, frame: 1.22 } as const;

/** The gable's rise above the wall top (m): zoneTownView's roof is a square box of side d/√2 + 0.25 turned 45°. */
export function roofRise(h: House): number {
  return ((h.maxZ - h.minZ) / Math.SQRT2 + 0.25) / Math.SQRT2;
}

/** One house's details. The door is on the street side (minZ); zoneTownView puts it at the house's middle. */
export function houseDetails(h: House): DetailBox[] {
  const out: DetailBox[] = [];
  const w = h.maxX - h.minX, d = h.maxZ - h.minZ, cx = (h.minX + h.maxX) / 2, cz = (h.minZ + h.maxZ) / 2;
  const base = houseBase(h), front = terrainY(cx, h.minZ), top = base + h.h;
  out.push({ id: `${h.id}.plinth`, x: cx, y: base + 0.1, z: cz, w: w + 0.24, h: 0.7, d: d + 0.24, color: STONE });
  // the front: a window each side of the door, each with a frame behind the glass and a flower box under it
  const wy = Math.min(front + WINDOW.upM, top - WINDOW.frame / 2 - 0.35);
  for (const s of [-1, 1]) {
    const wx = cx + s * w * 0.29, n = s < 0 ? 'l' : 'r';
    out.push({ id: `${h.id}.win.${n}.frame`, x: wx, y: wy, z: h.minZ - PROUD.frame / 2, w: WINDOW.frame, h: WINDOW.frame, d: PROUD.frame, color: FRAME });
    out.push({ id: `${h.id}.win.${n}.glass`, x: wx, y: wy, z: h.minZ - PROUD.glass / 2, w: WINDOW.size, h: WINDOW.size, d: PROUD.glass, color: GLASS });
    out.push({ id: `${h.id}.win.${n}.box`, x: wx, y: wy - WINDOW.frame / 2 - 0.1, z: h.minZ - 0.13, w: WINDOW.frame, h: 0.18, d: 0.26, color: POT });
    out.push({ id: `${h.id}.win.${n}.leaf`, x: wx, y: wy - WINDOW.frame / 2 + 0.04, z: h.minZ - 0.13, w: WINDOW.frame - 0.12, h: 0.14, d: 0.2, color: LEAF });
  }
  // the sides: one window each
  for (const s of [-1, 1]) {
    const face = s < 0 ? h.minX : h.maxX, n = s < 0 ? 'w' : 'e';
    out.push({ id: `${h.id}.side.${n}.frame`, x: face + s * PROUD.frame / 2, y: wy, z: cz, w: PROUD.frame, h: WINDOW.frame, d: WINDOW.frame, color: FRAME });
    out.push({ id: `${h.id}.side.${n}.glass`, x: face + s * PROUD.glass / 2, y: wy, z: cz, w: PROUD.glass, h: WINDOW.size, d: WINDOW.size, color: GLASS });
  }
  // the door: a step under it, an awning in the roof's colour over it
  out.push({ id: `${h.id}.step`, x: cx, y: front + 0.08, z: h.minZ - 0.4, w: 1.7, h: 0.16, d: 0.8, color: STEP });
  out.push({ id: `${h.id}.awning`, x: cx, y: front + 2.32, z: h.minZ - 0.42, w: 1.9, h: 0.08, d: 0.84, color: h.roof });
  // the chimney: through the roof's back slope, its top above the ridge
  const rise = roofRise(h);
  out.push({ id: `${h.id}.chimney`, x: cx + w * 0.27, y: top + rise * 0.5 + 0.35, z: cz + d * 0.2, w: 0.62, h: rise + 0.7, d: 0.62, color: BRICK });
  return out;
}

/** The posts a deck stands on (zoneView's loop, the same numbers): where each is and how high its top. */
export function deckPosts(): Array<{ deck: string; x: number; z: number; top: number; k: number }> {
  const out: Array<{ deck: string; x: number; z: number; top: number; k: number }> = [];
  for (const d of DECKS) {
    const zMid = (d.minZ + d.maxZ) / 2;
    for (const side of [d.minZ + 0.08, d.maxZ - 0.08]) {
      let k = 0;
      for (let x = d.minX + 0.3; x <= d.maxX - 0.2; x += 3.2, k++) out.push({ deck: d.id, x, z: side, top: deckSurfaceY(d, terrainY(x, zMid)) + 1.0, k });
    }
  }
  return out;
}

/** A lantern on every third post. (A coloured box: it does not glow at dusk. That is phase 9's to light.) */
export const LANTERN = { every: 3, first: 1, size: 0.3, color: '#FFD98A', cap: '#3A3A3A' } as const;
export function deckDetails(): DetailBox[] {
  const out: DetailBox[] = [];
  for (const p of deckPosts()) {
    if (p.k % LANTERN.every !== LANTERN.first) continue;
    const id = `${p.deck}.lantern.${p.z < (DECKS.find((d) => d.id === p.deck)!.minZ + DECKS.find((d) => d.id === p.deck)!.maxZ) / 2 ? 'n' : 's'}.${p.k}`;
    out.push({ id, x: p.x, y: p.top + LANTERN.size / 2, z: p.z, w: LANTERN.size, h: LANTERN.size, d: LANTERN.size, color: LANTERN.color });
    out.push({ id: `${id}.cap`, x: p.x, y: p.top + LANTERN.size + 0.03, z: p.z, w: LANTERN.size + 0.1, h: 0.06, d: LANTERN.size + 0.1, color: LANTERN.cap });
  }
  return out;
}

/** The sports markers' details, in the world (zoneTownView's markers stand at the same offsets from each spot). */
export function sportDetails(): DetailBox[] {
  const out: DetailBox[] = [];
  for (const s of SPORT_SPOTS) {
    const x = s.at[0], z = s.at[1], y = terrainY(x, z);
    if (s.marker === 'surfboard') {
      // a rack behind the shipped board, and a second board leaning on it
      for (const dx of [-0.75, 0.75]) out.push({ id: `${s.id}.rack.post${dx}`, x: x - 2.9 + dx, y: y + 0.75, z: z - 1.35, w: 0.1, h: 1.5, d: 0.1, color: '#6E4A30' });
      out.push({ id: `${s.id}.rack.bar`, x: x - 2.9, y: y + 1.42, z: z - 1.35, w: 1.7, h: 0.09, d: 0.09, color: '#6E4A30' });
      out.push({ id: `${s.id}.board2`, x: x - 3.4, y: y + 1.0, z: z - 1.12, w: 0.5, h: 2.0, d: 0.07, roll: -0.1, color: '#5EC4D6' });
      out.push({ id: `${s.id}.board2.stripe`, x: x - 3.4, y: y + 1.0, z: z - 1.08, w: 0.1, h: 1.9, d: 0.02, roll: -0.1, color: '#FBFAF5' });
    } else if (s.marker === 'net') {
      // strings between the two tapes (2.38 m and 1.62 m), along the 9 m net
      for (let k = 0; k < 8; k++) out.push({ id: `${s.id}.string.${k}`, x: x - 3, y: y + 2.0, z: z - 3.94 + k * 1.125, w: 0.025, h: 0.7, d: 0.025, color: '#F7F7F2' });
      out.push({ id: `${s.id}.mid`, x: x - 3, y: y + 2.0, z, w: 0.025, h: 0.03, d: 9, color: '#F7F7F2' });
    } else if (s.marker === 'flag') {
      out.push({ id: `${s.id}.cup`, x: x - 2, y: y + 0.02, z: z - 2, w: 0.3, h: 0.03, d: 0.3, color: '#161616' });
      for (const dx of [-1.2, 1.2]) out.push({ id: `${s.id}.tee${dx}`, x: x + dx, y: y + 0.14, z: z + 1.25, w: 0.16, h: 0.16, d: 0.16, color: dx < 0 ? '#E63946' : '#FBFAF5' });
    } else {
      // five start lights under the gantry's banner (5.0 m up, 8.2 m long)
      for (let k = 0; k < 5; k++) out.push({ id: `${s.id}.light.${k}`, x: x + 2, y: y + 4.55, z: z - 2.4 + k * 1.2, w: 0.3, h: 0.34, d: 0.34, color: k < 3 ? '#D62828' : '#F6C445' });
    }
  }
  return out;
}

/** Everything added to the town's mesh: the houses, the decks' lanterns, the sports markers. World coordinates. */
export function townDetails(o: { sports: boolean }): DetailBox[] {
  return [...HOUSES.flatMap(houseDetails), ...deckDetails(), ...(o.sports ? sportDetails() : [])];
}

/**
 * The boat's details, in the BOAT'S OWN coordinates (zoneView buildBoat: the hull is 8 × 1.5 × 3.2 at (0.5, 0.35, 0), its top
 * at 1.1; the bow points −x; the cabin is 3.2 × 1.5 × 2.4 at (1.6, 1.85, 0), its roof on top at 2.68). They bob with it.
 */
export const BOAT = { hullTop: 1.1, hullMinX: -3.5, hullMaxX: 4.5, halfBeam: 1.6, cabinMinX: 0, cabinMaxX: 3.2, cabinHalf: 1.2, roofTop: 2.77 } as const;
export function boatDetails(): DetailBox[] {
  const B = BOAT, out: DetailBox[] = [];
  const METAL = '#C9CCD1', NAVY = '#274B6D';
  // the cabin's windows: two a side, and the windscreen on its forward face (toward the bow, −x)
  for (const s of [-1, 1]) for (const wx of [0.85, 2.35]) out.push({ id: `boat.win.${s < 0 ? 'p' : 's'}.${wx}`, x: wx, y: 2.0, z: s * (B.cabinHalf + 0.02), w: 0.95, h: 0.55, d: 0.05, color: NAVY });
  out.push({ id: 'boat.windscreen', x: B.cabinMinX - 0.02, y: 2.0, z: 0, w: 0.05, h: 0.6, d: 1.8, color: NAVY });
  // rails: a rail each side on four stanchions, from the bow's shoulder to the cabin
  for (const s of [-1, 1]) {
    const n = s < 0 ? 'p' : 's', z = s * (B.halfBeam - 0.1);
    out.push({ id: `boat.rail.${n}`, x: -0.9, y: B.hullTop + 0.5, z, w: 4.6, h: 0.06, d: 0.06, color: METAL });
    for (let k = 0; k < 4; k++) out.push({ id: `boat.stanchion.${n}.${k}`, x: -3.1 + k * 1.45, y: B.hullTop + 0.25, z, w: 0.06, h: 0.5, d: 0.06, color: METAL });
  }
  // the mast on the cabin roof, a crossbar and a pennant
  out.push({ id: 'boat.mast', x: 1.9, y: B.roofTop + 0.9, z: 0, w: 0.08, h: 1.8, d: 0.08, color: METAL });
  out.push({ id: 'boat.yard', x: 1.9, y: B.roofTop + 1.3, z: 0, w: 0.06, h: 0.06, d: 1.3, color: METAL });
  out.push({ id: 'boat.pennant', x: 2.2, y: B.roofTop + 1.62, z: 0, w: 0.56, h: 0.3, d: 0.02, color: '#E63946' });
  // a life ring on the cabin's side away from the dock, fenders down the dock side (the dock lies on the boat's −z)
  out.push({ id: 'boat.lifering', x: 2.9, y: 1.55, z: B.cabinHalf + 0.06, w: 0.46, h: 0.46, d: 0.1, color: '#F28C28' });
  for (const fx of [-1.8, 0.8, 3.4]) out.push({ id: `boat.fender.${fx}`, x: fx, y: 0.62, z: -(B.halfBeam + 0.13), w: 0.24, h: 0.55, d: 0.24, color: '#20242B' });
  // a bench across the stern
  out.push({ id: 'boat.bench', x: 3.95, y: B.hullTop + 0.2, z: 0, w: 0.55, h: 0.4, d: 2.2, color: '#8B5E3C' });
  return out;
}

/** Where the boat floats (zoneView): the world position of the boat's origin at rest. */
export const boatOrigin = (): { x: number; y: number; z: number } => ({ x: BOAT_AT[0] - 2, y: SEA_Y, z: BOAT_AT[1] + 3.4 });

/** 12 triangles a box. */
export const BOX_TRIS = 12;
export const detailTris = (o: { sports: boolean }): { town: number; boat: number } => ({ town: townDetails(o).length * BOX_TRIS, boat: boatDetails().length * BOX_TRIS });

/** The street's walking space (m above the ground): no detail may stand in it. */
export const WALK_HEADROOM = 2.2;
