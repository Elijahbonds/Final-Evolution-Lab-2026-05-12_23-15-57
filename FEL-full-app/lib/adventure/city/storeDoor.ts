/**
 * LANTERNSIDE: the Build Store's door on Soundcheck Row (lane/homes-cities; world plan P0; `city.storeDoor`, ships 0). A door in the wall two along
 * from the Maker Loft: it opens as you walk up, and its card's one button goes in, to the store's own page.
 * The store keeps its own rules: while its server switch is off, or for somebody its page would turn away, the card says "Opens soon" and has no
 * button, so the door never leads to a page that is not there (app/play/city/page.tsx asks the store's own gate).
 * What the door looks like is storeDoorModel.ts's, and only its: nothing here or in the view knows the model. Pure and lean (a type import only: the
 * "Back to the city" chip reads the card on every page the city left a mark for); the switch is read in storeDoorView.ts.
 */
import type { ServiceCard } from './cityServiceLinks';

/** city.storeDoor: 1 = the door stands and works; 0 = the wall as it was, nothing made. */
export const CITY_STORE_DOOR = 0;

export const STORE_SPOT = 'sr.buildstore', STORE_HREF = '/play/build-store';
/** The building it is in (cityBlocks), by name: a test holds the door to its street wall, so a moved wall is caught. */
export const STORE_BLOCK = 'city.9.5.01';
/** The doorstep's middle on the north (street, -z) wall; the ring you stand in; where you come back to; the opening's size (m). [TUNE] */
export const STORE_DOOR = { x: 448, z: -90.87, ring: [448, -93.37], back: [448, -98.6], w: 2.6, h: 3.1 } as const satisfies { x: number; z: number; ring: readonly [number, number]; back: readonly [number, number]; w: number; h: number };
/** The ring's radius, how near the doors open and shut again, how long they take (s), how near it is drawn at all (phone, computer), and how near its frame the
 *  camera may come before the door is not drawn. [TUNE] */
export const STORE_NEAR = { ring: 1.8, open: 5, shut: 6.5, swing: 0.5, show: { phone: [70, 80], desktop: [150, 165] }, feet: 2.2, eye: 0.75 } as const;

export const STORE_CARD: ServiceCard = {
  id: STORE_SPOT, name: 'The Build Store', district: 'soundcheck', look: 'door', line: 'Small games on the shelves. Take one down and play it.',
  opens: [{ label: 'Go in', href: STORE_HREF }], colors: { frame: '#2B3440', awning: '#1F8FA8', lit: '#FFE2A0' },
};
export const isStoreSpot = (id: string | null | undefined): boolean => id === STORE_SPOT;
/** How far open the doors should be, from how far you are and what they were (they do not flutter on the line). */
export const storeWants = (d: number, wasOpen: boolean, feet = 0): boolean => feet < STORE_NEAR.feet && d < (wasOpen ? STORE_NEAR.shut : STORE_NEAR.open);
