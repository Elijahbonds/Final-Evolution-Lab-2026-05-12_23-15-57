// football-perf (lane/football-perf, 2026-12-23): football's live particles held to its phone row (12), a LOOK CUT: the floodlights' moths
// go from ~28 to 3 and a tackle's dust and turf from 68 pieces to about 7. Kept apart from the mode so ParticleBudget can read it.
import { feel } from '@/lib/feel-panel/feel';
/** perf.footballPhoneFx: 1 = a phone's football holds its particles to the row; 0 = as before (the owner chooses). */
export const FOOTBALL_PHONE_FX = 0;
export const footballPhoneFxOn = (): boolean => feel('perf.footballPhoneFx', FOOTBALL_PHONE_FX) >= 0.5;
/** The ceiling: 8 of the row's 12, the dunk's number, so a second and third hit's floor of 2 pieces still fit (90 live measured without it). */
export const FOOTBALL_PHONE_PARTICLES = 8;
