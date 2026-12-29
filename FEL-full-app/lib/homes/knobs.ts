/** HOMES: the switches (lane/homes-cities; lib/feel-panel/knobs.ts, group "City · homes"). Owner 2026-12-29 "Yes to all" (docs/OWNER-DECISIONS.md,
 *  item 5): homes, building, the street and the Nexus shelf are on. The older rooms' doors and the account copy wait for their own yes. */
import { devOrAgentHooks } from '@/lib/agentRunHooks';
import { feel } from '@/lib/feel-panel/feel';

/** homes.on: 1 = your plot stands in Stormside opposite the partner's garden, with your house, its inside and what its things do. */
export const HOMES_ON = 1;
/** homes.build: 1 = the build tool ("Change your home"). Needs homes.on. */
export const HOMES_BUILD = 1;
/** homes.city: 1 = the first street made of building templates, in Stormside (eleven you can go into, with people). */
export const HOMES_CITY = 1;
/** homes.doors: 1 = the city's older rooms that fit stand inside their own buildings and are walked into (hollow.ts). */
export const HOMES_DOORS = 0;
/** homes.nexus: 1 = the Buildings shelf in Nexus Studio (the same templates, and your own home). A project that holds buildings reads either way. */
export const HOMES_NEXUS = 1;
/** homes.account: 1 = a home may also be kept on the account. 0 until the owner answers (docs/HOMES-CITIES-PLAN.md section 12). */
export const HOMES_ACCOUNT = 0;

/** A probe's or a developer's preview (`?homes=1`): never on the deployed site (devOrAgentHooks). */
const preview = (): boolean => { try { return typeof window !== 'undefined' && devOrAgentHooks() && new URLSearchParams(window.location.search).get('homes') === '1'; } catch { return false; } };
export const homesOn = (): boolean => feel('homes.on', HOMES_ON) >= 0.5 || preview();
export const homesBuildOn = (): boolean => homesOn() && (feel('homes.build', HOMES_BUILD) >= 0.5 || preview());
export const homesCityOn = (): boolean => feel('homes.city', HOMES_CITY) >= 0.5 || preview();
export const homesDoorsOn = (): boolean => feel('homes.doors', HOMES_DOORS) >= 0.5 || preview();
export const homesNexusOn = (): boolean => feel('homes.nexus', HOMES_NEXUS) >= 0.5 || preview();
export const homesAccountOn = (): boolean => homesOn() && feel('homes.account', HOMES_ACCOUNT) >= 0.5;
