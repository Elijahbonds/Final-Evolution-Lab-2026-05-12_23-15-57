/**
 * THE STORY'S MARKS OF LIGHT (lane/monster-bar). The danger disc and the lock-on ring (adventure/combat/view.ts) lie flat and are light, so they
 * throw no shadow; each show and hide of one also drew a phone's cached shadow map again. It has no switch. The locked modes and the dunk contests
 * never draw them; they are asked for by name all the same, so what this rig does there is what it did.
 */
import { isLockedMode } from './lookPolicy';

const MARK = /^adv_(tell_|lock_reticle)/;
const DUNKS: ReadonlySet<string> = new Set(['dunk', 'dunkduel']);
/** Pure: is this mesh a mark that throws no shadow, in this mode? */
export const isStoryMark = (name: string, modeId: string | null | undefined): boolean => MARK.test(name) && !isLockedMode(modeId) && !DUNKS.has(modeId ?? '');
