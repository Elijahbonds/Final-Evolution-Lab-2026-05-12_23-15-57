/** HOMES: where each piece's picture is on public/models/homes/shelf.webp (scripts/probes/homes-cities/thumbs.mjs writes it): 8 across. */
import { PARTS, PART_KINDS, THING_KINDS, type PartKind, type ThingKind } from './catalog';

export const SHELF_ORDER: ReadonlyArray<ThingKind | PartKind> = [...THING_KINDS, ...PART_KINDS.filter((k) => PARTS[k].edge)];
export const SHELF_ACROSS = 8, SHELF_ROWS = Math.ceil(SHELF_ORDER.length / SHELF_ACROSS);
/** The picture as a CSS background: its position and size in percent, so it fits a tile of any size. */
export function shelfPicture(k: ThingKind | PartKind): { backgroundImage: string; backgroundSize: string; backgroundPosition: string } {
  const i = Math.max(0, SHELF_ORDER.indexOf(k)), x = i % SHELF_ACROSS, y = Math.floor(i / SHELF_ACROSS);
  return { backgroundImage: 'url(/models/homes/shelf.webp)', backgroundSize: `${SHELF_ACROSS * 100}% ${SHELF_ROWS * 100}%`, backgroundPosition: `${(x / (SHELF_ACROSS - 1)) * 100}% ${SHELF_ROWS > 1 ? (y / (SHELF_ROWS - 1)) * 100 : 0}%` };
}
