/** HOMES AND BUILDINGS: the lists a document's numbers point into (lane/homes-cities). Append only: a saved home holds the numbers. */

export interface Paint { name: string; hex: string }
/** Every colour a wall or a thing can take: free, all of them, from the first minute. Named, so a colour is never only a swatch. */
export const PAINTS: readonly Paint[] = [
  { name: 'Shell white', hex: '#F5EEDF' }, { name: 'Sail white', hex: '#FBFAF5' }, { name: 'Warm sand', hex: '#E6CFA5' }, { name: 'Honey', hex: '#E9B44C' },
  { name: 'Terracotta', hex: '#CC6E4B' }, { name: 'Brick rose', hex: '#B9544A' }, { name: 'Coral', hex: '#F08A72' }, { name: 'Blossom', hex: '#EFB1BE' },
  { name: 'Lilac', hex: '#B9A3D6' }, { name: 'Plum', hex: '#6D4C82' }, { name: 'Sky', hex: '#A5CFE3' }, { name: 'Harbor blue', hex: '#3F7FA6' },
  { name: 'Night blue', hex: '#2C4159' }, { name: 'Sea glass', hex: '#9FD3C2' }, { name: 'Lagoon', hex: '#2F9A93' }, { name: 'Sage', hex: '#A3B58C' },
  { name: 'Garden green', hex: '#5F9150' }, { name: 'Pine', hex: '#35604A' }, { name: 'Oak', hex: '#D0A56F' }, { name: 'Walnut', hex: '#7D5539' },
  { name: 'Stone', hex: '#B9AE9E' }, { name: 'Storm grey', hex: '#7A8590' }, { name: 'Charcoal', hex: '#3B4149' }, { name: 'Lantern gold', hex: '#F4C542' },
];
/** A wall's material: the trim sheet's row it reads (kitRows ROWS). */
export const FINISHES = [{ name: 'Plaster', row: 0 }, { name: 'Boards', row: 1 }, { name: 'Brick', row: 2 }, { name: 'Stone', row: 3 }] as const;
/** A floor's material. */
export const FLOORS = [{ name: 'Wood', row: 4 }, { name: 'Tile', row: 5 }, { name: 'Carpet', row: 8 }, { name: 'Stone', row: 3 }] as const;
/** A roof's tiles. */
export const ROOFS: readonly Paint[] = [
  { name: 'Clay', hex: '#BB7657' }, { name: 'Harbor slate', hex: '#4E6478' }, { name: 'Moss', hex: '#6C8258' }, { name: 'Plum', hex: '#79566E' },
  { name: 'Sand', hex: '#D9B583' }, { name: 'Charcoal', hex: '#474C54' }, { name: 'Lagoon', hex: '#3B8C8A' }, { name: 'Rose', hex: '#C77C78' },
];
/** A home's name is two picks from here. */
export const NAME_ONE = ['Lantern', 'Harbor', 'Sunset', 'Garden', 'Storm', 'Blossom', 'Corner', 'Tide', 'Golden', 'Quiet', 'Rooftop', 'Cedar'] as const;
export const NAME_TWO = ['House', 'Cottage', 'Place', 'Court', 'Loft', 'Nest', 'Yard', 'Studio', 'Den', 'Villa', 'Hall', 'Corner'] as const;

/** Lighten (k > 0) or darken (k < 0) a colour, 0..1 a channel. */
export function toneRgb(hex: string, k = 0): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => { const c = v / 255; return k >= 0 ? c + (1 - c) * k : c * (1 + k); };
  return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
}
