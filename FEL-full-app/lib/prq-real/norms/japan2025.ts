// Japan Sports Agency, national physical fitness survey, fiscal 2025 (published 2026-10), tables 1-1 to 1-3: the number of
// people, the mean and the standard deviation for each sex and age band. Read from the official tables and rounded.
// Rows are [sex, from age, to age, people, mean, standard deviation]. Edited from the source; not made by the Government of Japan.
//
// Who they are: men and women in Japan who took the survey's tests, 5-year bands. Large and national, but people who agreed to a fitness
// test: they may be a little fitter than everyone (assumption: the survey does not say by how much).
import type { NormTable, NormRow } from './types';

const rows = (r: readonly (readonly [NormRow['sex'], number, number, number, number, number])[]): NormRow[] =>
  r.map(([sex, lo, hi, n, mean, sd]) => ({ sex, lo, hi, n, mean, sd }));

export const JAPAN_SIDESTEP: NormTable = {
  test: 'sideStep', source: 'japan2025',
  measured: 'Three lines 1 m apart, side-stepping for 20 seconds, one point for each line crossed. Better of two tries.',
  gap: 'Same rules when you follow ours. Counted by eye.',
  rows: rows([
  ['male', 19, 19, 661, 58.27, 6.93],
  ['male', 20, 24, 993, 55.3, 7.6],
  ['male', 25, 29, 1020, 54.78, 7.37],
  ['male', 30, 34, 1004, 52.91, 7.38],
  ['male', 35, 39, 1275, 50.8, 7.23],
  ['male', 40, 44, 1378, 48.76, 7.07],
  ['male', 45, 49, 1271, 47.14, 6.88],
  ['male', 50, 54, 1098, 45.07, 6.88],
  ['male', 55, 59, 884, 43.75, 6.84],
  ['male', 60, 64, 870, 41.81, 6.65],
  ['female', 19, 19, 621, 47.12, 6.86],
  ['female', 20, 24, 759, 46.54, 7.13],
  ['female', 25, 29, 777, 45.14, 7.08],
  ['female', 30, 34, 813, 43.69, 6.63],
  ['female', 35, 39, 1081, 42.02, 6.47],
  ['female', 40, 44, 1294, 41.04, 6.25],
  ['female', 45, 49, 1249, 40.3, 6.06],
  ['female', 50, 54, 1174, 39.54, 6.23],
  ['female', 55, 59, 1004, 38.29, 5.97],
  ['female', 60, 64, 1015, 36.91, 6.15],
  ]),
};

export const JAPAN_LONGJUMP: NormTable = {
  test: 'longJump', source: 'japan2025',
  measured: 'Two-foot jump from standing, arms free, measured to the nearest mark. Better of two tries.',
  gap: 'Same rules. Landing on a hard floor instead of sand or a mat can cost distance.',
  rows: rows([
  ['male', 19, 19, 853, 226.2, 24.1],
  ['male', 20, 24, 1005, 224.7, 25.7],
  ['male', 25, 29, 1032, 222.7, 23.5],
  ['male', 30, 34, 1011, 216.9, 24.9],
  ['male', 35, 39, 1301, 210.3, 23.4],
  ['male', 40, 44, 1413, 203.3, 24.0],
  ['male', 45, 49, 1272, 196.8, 22.5],
  ['male', 50, 54, 1094, 189.0, 23.7],
  ['male', 55, 59, 876, 182.9, 23.4],
  ['male', 60, 64, 887, 173.1, 23.8],
  ['female', 19, 19, 878, 168.2, 21.6],
  ['female', 20, 24, 775, 168.5, 22.9],
  ['female', 25, 29, 785, 164.0, 24.1],
  ['female', 30, 34, 829, 159.2, 22.4],
  ['female', 35, 39, 1108, 153.5, 23.0],
  ['female', 40, 44, 1320, 149.3, 22.9],
  ['female', 45, 49, 1266, 144.8, 23.3],
  ['female', 50, 54, 1189, 140.0, 23.3],
  ['female', 55, 59, 1020, 135.6, 21.8],
  ['female', 60, 64, 1048, 129.3, 22.4],
  ]),
};

export const JAPAN_SITUPS: NormTable = {
  test: 'sitUps', source: 'japan2025',
  measured: 'Arms crossed on the chest, knees at 90 degrees, a helper holds the knees. Elbows to thighs, back down to the shoulder blades. 30 seconds, one try.',
  gap: 'Same rules when someone holds your knees. Without a helper the count is not the same test.',
  rows: rows([
  ['male', 19, 19, 731, 29.26, 6.03],
  ['male', 20, 24, 1014, 28.22, 5.66],
  ['male', 25, 29, 1018, 28.12, 5.5],
  ['male', 30, 34, 1007, 27.27, 5.57],
  ['male', 35, 39, 1300, 26.03, 5.75],
  ['male', 40, 44, 1408, 24.06, 5.44],
  ['male', 45, 49, 1283, 22.63, 5.4],
  ['male', 50, 54, 1099, 21.49, 5.61],
  ['male', 55, 59, 894, 20.42, 5.72],
  ['male', 60, 64, 887, 19.22, 5.96],
  ['female', 19, 19, 753, 22.76, 5.65],
  ['female', 20, 24, 781, 21.19, 6.06],
  ['female', 25, 29, 787, 20.43, 5.93],
  ['female', 30, 34, 835, 18.89, 5.83],
  ['female', 35, 39, 1109, 17.29, 5.72],
  ['female', 40, 44, 1325, 16.12, 5.7],
  ['female', 45, 49, 1270, 15.47, 5.81],
  ['female', 50, 54, 1207, 14.26, 5.92],
  ['female', 55, 59, 1030, 13.46, 5.92],
  ['female', 60, 64, 1059, 12.65, 5.71],
  ]),
};

export const JAPAN_GRIP: NormTable = {
  test: 'grip', source: 'japan2025',
  measured: 'Smedley grip meter, standing, arm down. Best of two for each hand, then the average of both.',
  gap: 'Another make of grip meter can read differently.',
  rows: rows([
  ['male', 19, 19, 738, 40.28, 6.64],
  ['male', 20, 24, 1016, 44.04, 7.55],
  ['male', 25, 29, 1051, 45.06, 7.42],
  ['male', 30, 34, 1025, 45.8, 7.45],
  ['male', 35, 39, 1336, 45.73, 7.49],
  ['male', 40, 44, 1459, 45.68, 7.28],
  ['male', 45, 49, 1325, 45.09, 7.06],
  ['male', 50, 54, 1150, 43.73, 6.67],
  ['male', 55, 59, 916, 43.27, 6.6],
  ['male', 60, 64, 923, 41.37, 6.31],
  ['female', 19, 19, 779, 25.69, 4.35],
  ['female', 20, 24, 788, 27.12, 4.77],
  ['female', 25, 29, 799, 27.31, 4.77],
  ['female', 30, 34, 863, 27.55, 4.74],
  ['female', 35, 39, 1149, 27.79, 4.68],
  ['female', 40, 44, 1379, 28.06, 4.71],
  ['female', 45, 49, 1326, 27.65, 4.66],
  ['female', 50, 54, 1239, 26.76, 4.71],
  ['female', 55, 59, 1062, 26.68, 4.37],
  ['female', 60, 64, 1097, 25.75, 4.26],
  ]),
};

export const JAPAN_SHUTTLE20M: NormTable = {
  test: 'shuttle20m', source: 'japan2025',
  measured: '20 m runs to a beep that gets faster about every minute. The count of runs when you miss two in a row.',
  gap: 'Same rules with the same beep timing.',
  rows: rows([
  ['male', 19, 19, 415, 78.67, 23.69],
  ['male', 20, 24, 776, 70.67, 25.03],
  ['male', 25, 29, 808, 67.95, 24.91],
  ['male', 30, 34, 771, 62.24, 24.31],
  ['male', 35, 39, 977, 57.34, 24.6],
  ['male', 40, 44, 1050, 52.0, 22.07],
  ['male', 45, 49, 944, 47.44, 21.91],
  ['male', 50, 54, 764, 40.49, 19.41],
  ['male', 55, 59, 635, 35.26, 17.93],
  ['male', 60, 64, 616, 30.27, 17.18],
  ['female', 19, 19, 608, 40.5, 16.39],
  ['female', 20, 24, 550, 37.84, 15.94],
  ['female', 25, 29, 571, 33.61, 14.5],
  ['female', 30, 34, 573, 29.99, 13.33],
  ['female', 35, 39, 730, 26.82, 12.07],
  ['female', 40, 44, 879, 25.34, 11.72],
  ['female', 45, 49, 863, 23.61, 11.45],
  ['female', 50, 54, 774, 22.88, 11.43],
  ['female', 55, 59, 653, 20.74, 10.47],
  ['female', 60, 64, 645, 17.64, 9.22],
  ]),
};

export const JAPAN_WALK1500: NormTable = {
  test: 'walk1500', source: 'japan2025',
  measured: 'Men, 1,500 m walked as fast as possible, one foot always down. One try.',
  gap: 'Same rules. Timed by hand.',
  rows: rows([
  ['male', 20, 24, 182, 692.8, 109.1],
  ['male', 25, 29, 178, 679.2, 106.0],
  ['male', 30, 34, 172, 701.7, 105.6],
  ['male', 35, 39, 197, 698.0, 96.4],
  ['male', 40, 44, 207, 717.0, 105.6],
  ['male', 45, 49, 228, 730.0, 95.3],
  ['male', 50, 54, 238, 734.7, 104.3],
  ['male', 55, 59, 189, 753.7, 106.1],
  ['male', 60, 64, 200, 743.3, 104.0],
  ]),
};

export const JAPAN_WALK1000: NormTable = {
  test: 'walk1000', source: 'japan2025',
  measured: 'Women, 1,000 m walked as fast as possible, one foot always down. One try.',
  gap: 'Same rules. Timed by hand.',
  rows: rows([
  ['female', 20, 24, 155, 535.6, 57.0],
  ['female', 25, 29, 153, 528.5, 54.4],
  ['female', 30, 34, 151, 535.7, 58.6],
  ['female', 35, 39, 190, 537.1, 55.2],
  ['female', 40, 44, 223, 546.1, 58.5],
  ['female', 45, 49, 215, 540.6, 55.9],
  ['female', 50, 54, 269, 543.8, 59.9],
  ['female', 55, 59, 243, 548.1, 64.1],
  ['female', 60, 64, 260, 553.7, 66.6],
  ]),
};
