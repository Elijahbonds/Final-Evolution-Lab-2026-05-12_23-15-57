// The beeps of the 20 m shuttle run, so the test can be done with a phone and a tape measure. Pure.
//
// RUNS: how many 20 m runs each level has, from the record sheet in the test rules the comparison people followed (Japan Sports
// Agency, ages 20 to 64): level 1 is runs 1 to 7, level 2 is 8 to 15, up to level 21 ending at 247.
// SPEEDS: assumption: level 1 is 8 km/h, level 2 is 9 km/h, then half a km/h more each level. The rules do not print the speeds (they are on a
// recording), so this is worked out: with these speeds each level is the fewest runs that go past one minute, for all 21 levels, and with the
// 8.5 km/h start another version of the test uses, level 1 would have 8 runs, not 7. entry.test.ts holds both. Not checked against
// the recording itself.
export const RUNS = [7, 8, 8, 9, 9, 10, 10, 11, 11, 11, 12, 12, 13, 13, 13, 14, 14, 15, 15, 16, 16] as const;
export const speedKmh = (level: number): number => (level === 1 ? 8 : 8 + level * 0.5);
/** Seconds for one 20 m run at a level (1 to 21). */
export const runSeconds = (level: number): number => 72 / speedKmh(level);

export interface Beep { at: number; run: number; level: number; newLevel: boolean }

/** Every beep after the start: `at` seconds from the start, and the run it ends. */
export const BEEPS: readonly Beep[] = (() => {
  const out: Beep[] = [];
  let at = 0, run = 0;
  RUNS.forEach((runs, i) => {
    for (let k = 0; k < runs; k++) { at += runSeconds(i + 1); run += 1; out.push({ at, run, level: i + 1, newLevel: k === runs - 1 && i < RUNS.length - 1 }); }
  });
  return out;
})();
