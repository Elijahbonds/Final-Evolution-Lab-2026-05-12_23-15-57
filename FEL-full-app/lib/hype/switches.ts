/**
 * lib/hype/switches.ts — quality pass 15 (audit Phase 12, last third): Tournament Hype's one switch, the `rep.hype` row in
 * lib/feel-panel/knobs.ts (group "Living world · quality pass 15"), `def` = the constant.
 *
 * Ships 0: nothing here has been seen on a screen. 0 = the app exactly as before: no line on the card, no poster line in the city,
 * nobody mentions a big game, and the device store is never read. Hype needs `rep.reputation` too (lib/hype/index.ts asks both).
 *
 * NOTHING HERE PAYS OR CHANGES A STAT. `feel()` returns the constant on the server, in tests and wherever the panel is closed.
 */
import { feel } from '@/lib/feel-panel/feel';

/** rep.hype: 1 = Tournament Hype builds toward the next big game at a venue; 0 = no hype anywhere. */
export const REP_HYPE = 0;
/** The switch alone (lib/hype/index.ts `hypeOn` also asks rep.reputation). */
export const hypeSwitchOn = (): boolean => feel('rep.hype', REP_HYPE) >= 0.5;
