// phoneLight — ui.phoneLight: the soft shading (ui.stylizedShading) on a phone too (lane/art-on, 2026-12-29).
//
// It ships 0. On the emulated phone, which draws in software, 3v3 was 6 percent slower with it, and a phone is never to be slower than it was. A real phone
// has a graphics chip, so one try on the owner's own decides: phoneLightTry.ts.
import { feel } from '../../feel-panel/feel';

export const PHONE_LIGHT = 0;
export const phoneLightOn = (): boolean => { try { return feel('ui.phoneLight', PHONE_LIGHT) >= 0.5; } catch { return PHONE_LIGHT >= 0.5; } };
