/**
 * LANTERNSIDE — THE DRESSING KIT'S SWITCHES (quality pass 10, docs/PASS-LEDGER.md; both ship 0 = the city exactly as before).
 *
 * A file of its own so pass 7's cityDress.ts can read `city.dressKit` without importing the kit (the kit's specs import cityDress).
 *   city.dressKit        1 = a dressed district is drawn by the kit (cityDressKit.ts: one set of three meshes for every dressed
 *                        district). Floodlight Hill moves onto it when its own switch (city.districtDressed) is on. 0 = pass 7's builder.
 *   city.dressCrossroads 1 = Crossroads Court, the district a first visit arrives in, is dressed (kit only). 0 = as before.
 */
import { feel } from '@/lib/feel-panel/feel';

export const CITY_DRESS_KIT = 1;
export const CITY_DRESS_CROSSROADS = 1;
export const cityDressKitOn = (): boolean => feel('city.dressKit', CITY_DRESS_KIT) >= 0.5;
export const cityDressCrossroadsOn = (): boolean => feel('city.dressCrossroads', CITY_DRESS_CROSSROADS) >= 0.5;

// quality pass 11 (docs/PASS-LEDGER.md: "the other districts dressed; interiors"; both ship 0 = the city and its rooms as before):
//   city.dressAll   1 = every district that has a spec is dressed by the kit (cityDressDistricts.ts holds the ten of pass 11;
//                   Crossroads Court too; Floodlight Hill too unless pass 7's own builder is drawing it). 0 = pass 10's switches decide.
//   city.dressRooms 1 = a room you go into gets its dressing (interior/roomDress.ts: at most two more meshes, nothing solid). 0 = the room as before.
export const CITY_DRESS_ALL = 1;
export const CITY_DRESS_ROOMS = 1;
export const cityDressAllOn = (): boolean => feel('city.dressAll', CITY_DRESS_ALL) >= 0.5;
export const cityDressRoomsOn = (): boolean => feel('city.dressRooms', CITY_DRESS_ROOMS) >= 0.5;
