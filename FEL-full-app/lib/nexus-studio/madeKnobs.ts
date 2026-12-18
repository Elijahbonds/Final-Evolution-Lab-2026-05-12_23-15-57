// lane/made-mp (WORLD-LOCATIONS-SPEC §4e): the Studio's multiplayer test pad switch (group "Nexus · made games"). Kept out of the fenced
// mode files (modeInterpreter.wiring.test.ts): the feel read is the page's, not the game's.

import { feel } from '@/lib/feel-panel/feel';

/** made.testPad: 1 = the Studio's mode card shows the player fields and the test pad (seat bots, a local player 2, the publish
 *  gate's bot match). Ships 0: /studio is held, and the owner has not tried it. */
export const MADE_TEST_PAD = 0;
export const madeTestPadOn = (): boolean => feel('made.testPad', MADE_TEST_PAD) >= 0.5;
