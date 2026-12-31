/** HOMES: the switches (lane/homes-cities; lib/feel-panel/knobs.ts, group "City · homes"). Nine are on since 2026-12-29 (the owner: "Yes to the
 *  picks", "Switch on what's built"; docs/OWNER-DECISIONS.md); homes.city went on with them and back to 0 on 2026-12-30 (too dear on a phone); homes.nexus, homes.visits and homes.account stay 0. */
import { devOrAgentHooks } from '@/lib/agentRunHooks';
import { feel } from '@/lib/feel-panel/feel';
import { oneWorldOn } from '@/lib/adventure/world/oneWorld';   // lane/world-integrate

/** homes.on: 1 = your plot stands in Stormside opposite the partner's garden, with your house, its inside and what its things do. */
export const HOMES_ON = 1;
/** homes.build: 1 = the build tool ("Change your home"). Needs homes.on. */
export const HOMES_BUILD = 1;
/** homes.city: 1 = the first street made of building templates, in Stormside (eleven you can go into, with people). 0 since 2026-12-30: with it a phone's frame cost
 *  +13.7 % on that street and +7.1 % at your gate (without it +1.0 and +2.3); the promise is 5. It waits for a cheaper street. world.one counts it as on. */
export const HOMES_CITY = 0;
/** homes.doors: 1 = the city's older rooms that fit stand inside their own buildings and are walked into (hollow.ts). */
export const HOMES_DOORS = 1;
/** homes.nexus: 1 = the Buildings shelf in Nexus Studio (the same templates, and your own home). A project that holds buildings reads either way. */
export const HOMES_NEXUS = 0;
/** homes.upstairs: 1 = a second floor with stairs you walk up, and building on it. Needs homes.build to make one. */
export const HOMES_UPSTAIRS = 1;
/** homes.unlocks: 1 = a second floor and the coast plot are earned by story chapters or training weeks (unlocks.ts). 0 = open to everyone who has the switch. */
export const HOMES_UNLOCKS = 1;
/** homes.visits: 1 = you may open your door to your party, and visit a member whose door is open (visits.ts). Needs a party server that has `p_home`. */
export const HOMES_VISITS = 0;
/** homes.coast: 1 = a second plot, on the coast, with a home of its own (coastPlot.ts). Needs homes.on. */
export const HOMES_COAST = 1;
/** homes.night: 1 = windows glow in the evening and at night, at home and along the street (the clock the city's people keep). */
export const HOMES_NIGHT = 1;
/** homes.doorsFolk: 1 = somebody at the desk of the city's older rooms you walk into (homes.doors), by day. */
export const HOMES_DOORS_FOLK = 1;
/** homes.cornerDoor: 1 = the Corner Store is walked into too, by its south door (homes.doors). */
export const HOMES_CORNER_DOOR = 1;
/** homes.account: 1 = a home may also be kept on the account. 0 until the owner answers (docs/HOMES-CITIES-PLAN.md section 12). */
export const HOMES_ACCOUNT = 0;

/** A probe's or a developer's preview (`?homes=1`): never on the deployed site (devOrAgentHooks). */
const preview = (): boolean => { try { return typeof window !== 'undefined' && devOrAgentHooks() && new URLSearchParams(window.location.search).get('homes') === '1'; } catch { return false; } };
export const homesOn = (): boolean => feel('homes.on', HOMES_ON) >= 0.5 || oneWorldOn() || preview();
export const homesBuildOn = (): boolean => homesOn() && (feel('homes.build', HOMES_BUILD) >= 0.5 || preview());
export const homesCityOn = (): boolean => feel('homes.city', HOMES_CITY) >= 0.5 || oneWorldOn() || preview();
export const homesDoorsOn = (): boolean => feel('homes.doors', HOMES_DOORS) >= 0.5 || oneWorldOn() || preview();
export const homesNexusOn = (): boolean => feel('homes.nexus', HOMES_NEXUS) >= 0.5 || preview();
export const homesUpstairsOn = (): boolean => homesOn() && feel('homes.upstairs', HOMES_UPSTAIRS) >= 0.5;
export const homesUnlocksOn = (): boolean => homesOn() && feel('homes.unlocks', HOMES_UNLOCKS) >= 0.5;
export const homesVisitsOn = (): boolean => homesOn() && feel('homes.visits', HOMES_VISITS) >= 0.5;
export const homesCoastOn = (): boolean => homesOn() && (feel('homes.coast', HOMES_COAST) >= 0.5 || oneWorldOn());
/** How far on the windows' light is, 0 day .. 1 night. [TUNE] the evening's half */
export const homesNight = (part: string): number => (feel('homes.night', HOMES_NIGHT) < 0.5 ? 0 : part === 'night' ? 1 : part === 'evening' ? 0.6 : 0);
export const homesDoorsFolkOn = (): boolean => homesDoorsOn() && feel('homes.doorsFolk', HOMES_DOORS_FOLK) >= 0.5;
export const homesCornerDoorOn = (): boolean => homesDoorsOn() && feel('homes.cornerDoor', HOMES_CORNER_DOOR) >= 0.5;
export const homesAccountOn = (): boolean => homesOn() && feel('homes.account', HOMES_ACCOUNT) >= 0.5;
