/**
 * lib/reputation/switches.ts — quality pass 14 (audit Phase 12, Reputation and Rivalries): the switches. One constant per switch,
 * each a `rep.*` row in lib/feel-panel/knobs.ts (group "Reputation · quality pass 14"), `def` = the constant.
 *
 * Every one ships 0: nothing here has been seen on a screen (the pass was built headless). 0 = the app exactly as before:
 * nothing counted, nothing drawn, and the device store is never read or written.
 *
 * NOTHING HERE PAYS OR CHANGES A STAT. No switch in this file is read by a payout, a price, a score, a rating or a difficulty.
 * `feel()` returns the constant on the server, in tests and wherever the feel panel is closed.
 *
 * `rep.rivalries` and `rep.card` need `rep.reputation`: with reputation at 0 they read as off whatever they are set to (the design
 * doc's order: reputation first, rivals after it).
 */
import { feel } from '@/lib/feel-panel/feel';

const on = (v: number): boolean => v >= 0.5;

/** The per-place meter and its five steps, counted on this device from accepted runs, training and city errands. */
export const REP_REPUTATION = 0;
/** The city rivals: head-to-head, heat, the rival's line and the rematch offer. Needs rep.reputation. */
export const REP_RIVALRIES = 0;
/** The Reputation card on Train (the step, the way to the next one in words, the rivals with their rematch links). Needs rep.reputation. */
export const REP_CARD = 0;

export const reputationOn = (): boolean => on(feel('rep.reputation', REP_REPUTATION));
export const rivalriesOn = (): boolean => reputationOn() && on(feel('rep.rivalries', REP_RIVALRIES));
export const reputationCardOn = (): boolean => reputationOn() && on(feel('rep.card', REP_CARD));
