/**
 * HOMES AND BUILDINGS: what a home is made of (lane/homes-cities). Every piece is one of our own kit's (public/models/homes, made by
 * scripts/homes-kit/build_kit.py), by the same name. Append only: a saved home names these.
 * Sizes are the kit's own footprints in metres (w across, d deep, h high) with the front at +z; `tests` hold them to the kit file.
 */
export interface PartDef {
  name: string;
  /** On a square's edge (a wall, a fence); else it covers the square. */
  edge: boolean;
  /** A home's wall (needs a floor beside it), or the yard's. */
  group: 'floor' | 'wall' | 'yard';
  /** A front door (a home has one). */
  door?: boolean;
  /** You walk through it. */
  open?: boolean;
  h: number;
}
export const PARTS = {
  floor: { name: 'Floor', edge: false, group: 'floor', open: true, h: 0 },
  wall: { name: 'Wall', edge: true, group: 'wall', h: 3 },
  wall_window: { name: 'Window', edge: true, group: 'wall', h: 3 },
  wall_shutters: { name: 'Window with shutters', edge: true, group: 'wall', h: 3 },
  wall_wide: { name: 'Wide window', edge: true, group: 'wall', h: 3 },
  wall_flowerbox: { name: 'Window with flowers', edge: true, group: 'wall', h: 3 },
  wall_door: { name: 'Front door', edge: true, group: 'wall', door: true, h: 3 },
  wall_arch: { name: 'Archway', edge: true, group: 'wall', open: true, h: 3 },
  rail: { name: 'Railing', edge: true, group: 'wall', h: 1 },
  fence: { name: 'Fence', edge: true, group: 'yard', h: 1.1 },
  gate: { name: 'Gate', edge: true, group: 'yard', open: true, h: 2.6 },
  shop_window: { name: 'Shop window', edge: true, group: 'wall', h: 3 },
  shop_door: { name: 'Shop door', edge: true, group: 'wall', door: true, h: 3 },
  path: { name: 'Path', edge: false, group: 'yard', open: true, h: 0 },
  // the ground of the open places and the ways to travel by (moreTemplates.ts): the build tool offers none of them
  road: { name: 'Road', edge: false, group: 'yard', open: true, h: 0 },
  road_line: { name: 'Road with its line', edge: false, group: 'yard', open: true, h: 0 },
  kerb: { name: 'Pavement', edge: false, group: 'yard', open: true, h: 0 },
  runway: { name: 'Runway', edge: false, group: 'yard', open: true, h: 0 },
  runway_line: { name: 'Runway with its line', edge: false, group: 'yard', open: true, h: 0 },
  runway_bars: { name: 'Runway end', edge: false, group: 'yard', open: true, h: 0 },
  deck: { name: 'Dock boards', edge: false, group: 'yard', open: true, h: 0 },
} as const satisfies Record<string, PartDef>;
export type PartKind = keyof typeof PARTS;
export const isDoor = (p: PartKind): boolean => !!(PARTS[p] as PartDef).door;
export const PART_KINDS = Object.keys(PARTS) as PartKind[];

export type Shelf = 'living' | 'kitchen' | 'bedroom' | 'training' | 'yard' | 'small' | 'shops';
export const SHELVES: ReadonlyArray<{ id: Shelf; name: string }> = [
  { id: 'living', name: 'Living room' }, { id: 'kitchen', name: 'Kitchen' }, { id: 'bedroom', name: 'Bedroom' },
  { id: 'training', name: 'Training' }, { id: 'yard', name: 'Yard' }, { id: 'small', name: 'Small things' },
  // the city's own (Nexus and the templates; a home's shelf does not show it, and a home never loads its pieces)
  { id: 'shops', name: 'Shops' },
];

export interface ThingDef {
  name: string; shelf: Shelf; w: number; d: number; h: number;
  /** Its first paint (PAINTS). */
  col: number;
  /** Where it may stand (absent: inside or in the yard). */
  where?: 'in' | 'yard';
  /** You walk over it, or under it. */
  flat?: boolean;
  /** Small things may stand on it, this high (m). */
  top?: number;
  /** It may stand on a thing with a top. */
  small?: boolean;
  /** The home's own: never on a shelf, never thrown away (the stairs: upstairs.ts puts them there). */
  fixed?: boolean;
  /** It hangs on a wall, its back to it. */
  wall?: boolean;
  /** Its use (uses.ts). */
  use?: ThingUse;
  /** Its middle is not its footprint's middle (the hoop's pole stands behind its ring): the solid part, about the origin. */
  body?: { x0: number; x1: number; z0: number; z1: number };
}
export type ThingUse = 'hoop' | 'gym' | 'trophies' | 'closet' | 'music' | 'garden' | 'rides' | 'partner' | 'seat' | 'bed' | 'lamp' | 'stove' | 'fridge';

const t = <T extends Record<string, ThingDef>>(x: T): { readonly [K in keyof T]: ThingDef } => x;
export const THINGS = t({
  sofa: { name: 'Sofa', shelf: 'living', w: 2.2, d: 1, h: 0.95, col: 14, use: 'seat' },
  armchair: { name: 'Armchair', shelf: 'living', w: 1.1, d: 1, h: 1, col: 6, use: 'seat' },
  coffee_table: { name: 'Coffee table', shelf: 'living', w: 1.2, d: 0.7, h: 0.42, col: 18, top: 0.42 },
  rug: { name: 'Rug', shelf: 'living', w: 2.4, d: 1.7, h: 0.03, col: 11, flat: true },
  shelf: { name: 'Bookshelf', shelf: 'living', w: 1.2, d: 0.4, h: 1.9, col: 19 },
  music: { name: 'Music corner', shelf: 'living', w: 1.2, d: 0.5, h: 1.05, col: 18, use: 'music' },
  trophy_wall: { name: 'Trophy wall', shelf: 'living', w: 2.5, d: 0.4, h: 2.58, col: 12, use: 'trophies' },
  lamp_floor: { name: 'Tall lamp', shelf: 'living', w: 0.5, d: 0.5, h: 1.66, col: 22, use: 'lamp' },
  plant: { name: 'Leafy plant', shelf: 'living', w: 0.6, d: 0.6, h: 1.25, col: 4 },
  partner_bed: { name: 'Partner’s basket', shelf: 'living', w: 1.25, d: 1.25, h: 0.26, col: 10, where: 'in', use: 'partner' },
  kitchen: { name: 'Kitchen counter', shelf: 'kitchen', w: 2, d: 0.65, h: 2.2, col: 13, where: 'in' },
  stove: { name: 'Stove', shelf: 'kitchen', w: 0.8, d: 0.65, h: 1.05, col: 0, where: 'in', use: 'stove' },
  fridge: { name: 'Fridge', shelf: 'kitchen', w: 0.8, d: 0.7, h: 1.85, col: 3, where: 'in', use: 'fridge' },
  table: { name: 'Table', shelf: 'kitchen', w: 1.8, d: 0.9, h: 0.77, col: 18, top: 0.77 },
  chair: { name: 'Chair', shelf: 'kitchen', w: 0.5, d: 0.6, h: 0.96, col: 4, use: 'seat' },
  bed: { name: 'Bed', shelf: 'bedroom', w: 1.75, d: 2.2, h: 1.15, col: 11, where: 'in', use: 'bed' },
  nightstand: { name: 'Nightstand', shelf: 'bedroom', w: 0.5, d: 0.45, h: 0.54, col: 18, top: 0.54 },
  wardrobe: { name: 'Wardrobe', shelf: 'bedroom', w: 1.55, d: 0.65, h: 2.14, col: 7, where: 'in', use: 'closet' },
  mirror: { name: 'Mirror', shelf: 'bedroom', w: 1, d: 0.3, h: 2, col: 18 },
  desk: { name: 'Desk', shelf: 'bedroom', w: 1.4, d: 0.75, h: 1.22, col: 18, top: 0.77 },
  gym: { name: 'Home gym', shelf: 'training', w: 2.2, d: 1.8, h: 2.05, col: 11, use: 'gym' },
  dumbbells: { name: 'Dumbbell rack', shelf: 'training', w: 1.25, d: 0.45, h: 0.85, col: 22, use: 'gym' },
  punch_bag: { name: 'Punch bag', shelf: 'training', w: 1, d: 0.9, h: 2.2, col: 5 },
  ball_rack: { name: 'Ball rack', shelf: 'training', w: 1.05, d: 0.35, h: 1.05, col: 22 },
  hoop: { name: 'Hoop', shelf: 'training', w: 2, d: 2, h: 4, col: 11, where: 'yard', use: 'hoop', body: { x0: -0.2, x1: 0.2, z0: -1, z1: -0.65 } },
  garden: { name: 'Garden bed', shelf: 'yard', w: 2, d: 1.2, h: 0.82, col: 18, where: 'yard', use: 'garden' },
  tree: { name: 'Tree', shelf: 'yard', w: 0.7, d: 0.7, h: 5, col: 16, where: 'yard' },
  bush: { name: 'Flower bush', shelf: 'yard', w: 1.4, d: 1.1, h: 0.75, col: 7, where: 'yard' },
  yard_bench: { name: 'Bench', shelf: 'yard', w: 1.6, d: 0.8, h: 0.98, col: 18, use: 'seat' },
  parasol: { name: 'Table with a parasol', shelf: 'yard', w: 1.2, d: 1.2, h: 2.55, col: 6, where: 'yard' },
  bike_rack: { name: 'Bike and board rack', shelf: 'yard', w: 1.9, d: 0.5, h: 0.62, col: 11, where: 'yard', use: 'rides' },
  mailbox: { name: 'Mailbox', shelf: 'yard', w: 0.35, d: 0.5, h: 1.4, col: 5, where: 'yard' },
  awning: { name: 'Awning', shelf: 'yard', w: 2, d: 1, h: 0.6, col: 4, where: 'yard', wall: true, flat: true },
  lamp_table: { name: 'Table lamp', shelf: 'small', w: 0.3, d: 0.3, h: 0.42, col: 13, small: true, use: 'lamp' },
  painting: { name: 'Painting', shelf: 'small', w: 1, d: 0.1, h: 0.7, col: 14, where: 'in', wall: true, flat: true },
  cushion: { name: 'Floor cushion', shelf: 'small', w: 0.6, d: 0.6, h: 0.16, col: 8, flat: true },
  trophy_cup: { name: 'Vase cup', shelf: 'small', w: 0.25, d: 0.25, h: 0.36, col: 23, small: true },
  shop_counter: { name: 'Counter with a till', shelf: 'shops', w: 2.1, d: 0.75, h: 1.32, col: 14, where: 'in' },
  grocery: { name: 'Store shelves', shelf: 'shops', w: 1.95, d: 0.65, h: 1.66, col: 18, where: 'in' },
  cold_case: { name: 'Cold case', shelf: 'shops', w: 1.8, d: 0.75, h: 2, col: 13, where: 'in' },
  fruit_stand: { name: 'Fruit stand', shelf: 'shops', w: 1.65, d: 0.85, h: 0.95, col: 18 },
  barber_chair: { name: 'Barber’s chair', shelf: 'shops', w: 0.8, d: 1.2, h: 1.32, col: 5, where: 'in' },
  barber_station: { name: 'Barber’s mirror', shelf: 'shops', w: 1.4, d: 0.5, h: 2.12, col: 12, where: 'in' },
  coffee_bar: { name: 'Coffee bar', shelf: 'shops', w: 2.55, d: 0.8, h: 1.56, col: 15, where: 'in' },
  stool: { name: 'Stool', shelf: 'shops', w: 0.4, d: 0.4, h: 0.74, col: 5, use: 'seat' },
  cafe_table: { name: 'Cafe table', shelf: 'shops', w: 0.8, d: 0.8, h: 0.92, col: 18 },
  treadmill: { name: 'Treadmill', shelf: 'shops', w: 0.8, d: 1.6, h: 1.4, col: 11, where: 'in' },
  training_mat: { name: 'Training mat', shelf: 'shops', w: 1.9, d: 1.2, h: 0.03, col: 14, flat: true },
  lockers: { name: 'Lockers', shelf: 'shops', w: 1.8, d: 0.45, h: 1.9, col: 11, where: 'in' },
  mail_lockers: { name: 'Letter boxes', shelf: 'shops', w: 1.6, d: 0.35, h: 1.7, col: 23, where: 'in' },
  notice_board: { name: 'Notice board', shelf: 'shops', w: 1.8, d: 0.45, h: 2.05, col: 18 },
  long_table: { name: 'Long table with benches', shelf: 'shops', w: 2.6, d: 1.7, h: 0.9, col: 18 },
  piano: { name: 'Piano', shelf: 'shops', w: 1.6, d: 0.75, h: 1.25, col: 19, where: 'in' },
  barber_pole: { name: 'Barber’s pole', shelf: 'shops', w: 0.25, d: 0.4, h: 2.27, col: 1, where: 'yard', wall: true, flat: true },
  sign_store: { name: 'Sign: a basket', shelf: 'shops', w: 0.25, d: 1.1, h: 3.06, col: 16, where: 'yard', wall: true, flat: true },
  sign_barber: { name: 'Sign: a comb', shelf: 'shops', w: 0.25, d: 1.1, h: 3.06, col: 5, where: 'yard', wall: true, flat: true },
  sign_cafe: { name: 'Sign: a cup', shelf: 'shops', w: 0.25, d: 1.1, h: 3.06, col: 19, where: 'yard', wall: true, flat: true },
  sign_gym: { name: 'Sign: a dumbbell', shelf: 'shops', w: 0.25, d: 1.1, h: 3.06, col: 11, where: 'yard', wall: true, flat: true },
  sign_flats: { name: 'Sign: a key', shelf: 'shops', w: 0.25, d: 1.1, h: 3.06, col: 9, where: 'yard', wall: true, flat: true },
  sign_centre: { name: 'Sign: people together', shelf: 'shops', w: 0.25, d: 1.1, h: 3.06, col: 14, where: 'yard', wall: true, flat: true },
  sign_tailor: { name: 'Sign: a shirt', shelf: 'shops', w: 0.25, d: 1.1, h: 3.06, col: 7, where: 'yard', wall: true, flat: true },
  sign_library: { name: 'Sign: a book', shelf: 'shops', w: 0.25, d: 1.1, h: 3.06, col: 17, where: 'yard', wall: true, flat: true },
  sign_coach: { name: 'Sign: a whistle', shelf: 'shops', w: 0.25, d: 1.1, h: 3.06, col: 12, where: 'yard', wall: true, flat: true },
  sign_workshop: { name: 'Sign: building blocks', shelf: 'shops', w: 0.25, d: 1.1, h: 3.06, col: 10, where: 'yard', wall: true, flat: true },
  sign_cards: { name: 'Sign: three cards', shelf: 'shops', w: 0.25, d: 1.1, h: 3.06, col: 9, where: 'yard', wall: true, flat: true },
  clothes_rail: { name: 'Clothes rail', shelf: 'shops', w: 1.75, d: 0.6, h: 1.65, col: 13, where: 'in' },
  card_case: { name: 'Card counter', shelf: 'shops', w: 1.85, d: 0.65, h: 1.04, col: 19, where: 'in' },
  big_screen: { name: 'Big screen', shelf: 'shops', w: 2.2, d: 0.45, h: 1.86, col: 18, where: 'in' },
  arcade_cab: { name: 'Game cabinet', shelf: 'shops', w: 0.8, d: 0.8, h: 1.78, col: 11, where: 'in' },
  exam_bed: { name: 'Couch for a check', shelf: 'shops', w: 0.75, d: 1.9, h: 0.88, col: 14, where: 'in' },
  school_desk: { name: 'School desk', shelf: 'shops', w: 1.2, d: 1, h: 0.73, col: 11, where: 'in' },
  chalkboard: { name: 'Chalkboard', shelf: 'shops', w: 2.1, d: 0.45, h: 1.86, col: 18 },
  workbench: { name: 'Workbench', shelf: 'shops', w: 2, d: 0.7, h: 1.75, col: 11, where: 'in' },
  tyre_stack: { name: 'Tyres', shelf: 'shops', w: 0.7, d: 0.7, h: 0.67, col: 22 },
  market_stall: { name: 'Market stall', shelf: 'shops', w: 2.4, d: 1.55, h: 2.42, col: 5, where: 'yard' },
  bleachers: { name: 'Rows of seats', shelf: 'shops', w: 2, d: 2.1, h: 1.14, col: 11, where: 'yard' },
  windsock: { name: 'Windsock', shelf: 'shops', w: 0.45, d: 0.45, h: 4.4, col: 5, where: 'yard' },
  bollard: { name: 'Mooring post', shelf: 'shops', w: 0.35, d: 0.35, h: 0.66, col: 5, where: 'yard' },
  street_lamp: { name: 'Street lantern', shelf: 'shops', w: 0.4, d: 0.4, h: 3.58, col: 22, where: 'yard' },
  ramp: { name: 'Launch ramp', shelf: 'shops', w: 3, d: 5, h: 1.5, col: 18, where: 'yard' },
  stairs: { name: 'Stairs', shelf: 'living', w: 1.5, d: 4, h: 4.1, col: 18, where: 'in', fixed: true },
});
export type ThingKind = keyof typeof THINGS;
export const THING_KINDS = Object.keys(THINGS) as ThingKind[];
/** A door part's own leaf: a kit piece by itself, so it can swing (walkIn.ts). */
export const DOOR_LEAF: Readonly<Partial<Record<PartKind, 'door_leaf' | 'shop_leaf'>>> = { wall_door: 'door_leaf', shop_door: 'shop_leaf' };
/** Kit pieces that are neither placed parts nor things: drawn by build.ts itself. */
export const KIT_EXTRAS = ['post', 'door_leaf', 'shop_leaf', 'trophy_ribbon', 'trophy_star', 'trophy_empty', 'stairs_rail'] as const;
