/**
 * HOMES: what a thing does when you walk up to it (lane/homes-cities). A home stores only the thing; its links live here, so a saved
 * home can never carry an address. Every button opens a page that exists today; one whose page is in a closed room reads "Opens soon"
 * (cityClosedRooms.cityOpensSplit, the city's one rule). Pure.
 */
import { HOME_SPOT } from './plotCell';
import { THINGS, type ThingKind, type ThingUse } from './catalog';

export interface HomeUse { title: string; line: string; opens: ReadonlyArray<{ label: string; href: string; game?: boolean }> }
export const USES: Readonly<Record<ThingUse, HomeUse>> = {
  hoop: { title: 'Your hoop', line: 'Shoot around here, or take it to a game.', opens: [{ label: 'Play Ones', href: '/play/onevone', game: true }, { label: 'Threes contest', href: '/play/threepoint', game: true }] },
  gym: { title: 'Home gym', line: 'Real training, at home.', opens: [{ label: 'Start today’s workout', href: '/workout' }, { label: 'Look up an exercise', href: '/train/library' }] },
  trophies: { title: 'Trophy wall', line: 'Only what you really won.', opens: [] },
  closet: { title: 'Wardrobe', line: 'Change your look.', opens: [{ label: 'Open the Closet', href: '/closet' }] },
  music: { title: 'Music corner', line: 'Our own records.', opens: [{ label: 'Open the music page', href: '/play/music' }] },
  garden: { title: 'Garden bed', line: 'Your partner likes it here.', opens: [{ label: 'Go to the Sanctuary', href: '/play/sanctuary' }] },
  rides: { title: 'Board and bike', line: 'Ride out from home.', opens: [] },
  partner: { title: 'Partner’s basket', line: 'A place to nap after training.', opens: [{ label: 'Visit your partner', href: '/play/sanctuary' }] },
  // these answer on the spot (live.ts): their button is the thing itself, no page
  seat: { title: 'A seat', line: '', opens: [] },
  bed: { title: 'Your bed', line: '', opens: [] },
  lamp: { title: 'Lamp', line: '', opens: [] },
  stove: { title: 'Stove', line: '', opens: [] },
  fridge: { title: 'Fridge', line: '', opens: [] },
};
export const useOf = (k: ThingKind): ThingUse | undefined => THINGS[k].use;
/** Walk-up ids: `sts.home.use.<item id>`. */
export const HOME_ID = HOME_SPOT;
export const useSpotId = (itemId: string): string => `${HOME_ID}.use.${itemId}`;
export const usedItemOf = (spot: string | null | undefined): string | null => (spot?.startsWith(`${HOME_ID}.use.`) ? spot.slice(HOME_ID.length + 5) : null);
