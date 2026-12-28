// Koivunen et al. 2026 (doi 10.1111/sms.70322, CC BY 4.0): countermovement jump with hands on hips, contact mat, by sex and 5-year band.
//
// The study's 30,217 people are mostly junior footballers. The 16 to 20 band is junior athletes, so it is not used for adults, and an
// adult band with fewer than MIN_BAND people is listed here as printed but never compared with (norms/index.ts drops it).
import type { NormTable } from './types';

export const FINLAND_CMJ: NormTable = {
  test: 'cmjHips', source: 'finland2026',
  measured: 'Hands on hips, height from the time in the air on a contact mat. Best of 3 to 6 jumps.',
  gap: 'Ours is a phone estimate. No published correction between the two exists, so none is applied.',
  rows: [
    { sex: 'male', lo: 21, hi: 25, n: 39, mean: 34.6, sd: 10.3 },
    { sex: 'male', lo: 26, hi: 30, n: 54, mean: 34.9, sd: 8.5 },
    { sex: 'male', lo: 31, hi: 35, n: 71, mean: 32.4, sd: 7.8 },
    { sex: 'male', lo: 36, hi: 40, n: 50, mean: 30.3, sd: 5.9 },
    { sex: 'male', lo: 41, hi: 45, n: 63, mean: 28.6, sd: 5.3 },
    { sex: 'male', lo: 46, hi: 50, n: 35, mean: 27.2, sd: 5.7 },
    { sex: 'male', lo: 51, hi: 55, n: 10, mean: 26.2, sd: 4.1 },
    { sex: 'male', lo: 56, hi: 60, n: 10, mean: 24.7, sd: 3.6 },
    { sex: 'male', lo: 61, hi: 65, n: 4, mean: 23.7, sd: 4.4 },
    { sex: 'female', lo: 21, hi: 25, n: 50, mean: 27.9, sd: 8.8 },
    { sex: 'female', lo: 26, hi: 30, n: 64, mean: 23.5, sd: 6.4 },
    { sex: 'female', lo: 31, hi: 35, n: 75, mean: 22.8, sd: 7.0 },
    { sex: 'female', lo: 36, hi: 40, n: 102, mean: 21.8, sd: 6.0 },
    { sex: 'female', lo: 41, hi: 45, n: 70, mean: 19.5, sd: 5.3 },
    { sex: 'female', lo: 46, hi: 50, n: 380, mean: 19.8, sd: 4.6 },
    { sex: 'female', lo: 51, hi: 55, n: 502, mean: 18.7, sd: 3.9 },
    { sex: 'female', lo: 56, hi: 60, n: 17, mean: 16.2, sd: 3.5 },
    { sex: 'female', lo: 61, hi: 65, n: 45, mean: 13.3, sd: 3.2 },
  ],
};
