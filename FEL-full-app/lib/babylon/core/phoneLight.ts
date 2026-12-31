// phoneLight — ui.phoneLight: the soft shading (ui.stylizedShading) on a phone too (lane/art-on, 2026-12-29).
//
// It ships 0. A phone is never to be slower than it was, and the emulated phone tells only half: the light's script costs next to nothing there (3v3: 0.7 percent of
// a frame, between -0.9 and 3.0; scripts/probes/swap-in/flip.sh), but its price for every pixel is paid on the graphics chip. So one try on the owner's own phone
// decides: phoneLightTry.ts. (An earlier reading, "6 percent slower", set runs against runs, which on this machine differ by that much with nothing changed.)
import { feel } from '../../feel-panel/feel';

export const PHONE_LIGHT = 0;
export const phoneLightOn = (): boolean => { try { return feel('ui.phoneLight', PHONE_LIGHT) >= 0.5; } catch { return PHONE_LIGHT >= 0.5; } };
