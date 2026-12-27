// The body tests the real PRQ knows: what each one measures, its unit, its possible range and its own error. Pure.
//
// `te` is the test's typical error (one standard deviation between two honest tries by the same body). A rating moves only when
// a change beats it (score.ts). Where no published figure could be opened the line says `assumption:`.

export const BODY_RATINGS = ['jump', 'speed', 'agility', 'strength', 'endurance', 'movement'] as const;
export type BodyRating = (typeof BODY_RATINGS)[number];

export type BaseUnit = 'cm' | 's' | 'kg' | 'count' | 'm' | 'pct';

export interface TestDef {
  id: TestId;
  rating: BodyRating;
  label: string;
  unit: BaseUnit;
  better: 'higher' | 'lower';
  /** A value outside this is a typing slip or another test: refused, never rated. */
  range: readonly [number, number];
  /** The test's own error for a value, in its unit. */
  te: (v: number) => number;
  /** How a rating names the test it stands on: "Strength, from grip". Only the tests that can rate have one. */
  from?: string;
}

const pct = (p: number) => (v: number) => (v * p) / 100;
const flat = (x: number) => () => x;

const DEFS = {
  // ── jump: four different tests, never compared with each other ────────────────────────────────────────────────────
  // te: docs/JUMP-PRO.md (1.5 cm live at 30 fps, never under the body's own 3 %). A result that carries its own error uses that.
  cmjHips: { rating: 'jump', from: 'the hands-on-hips jump', label: 'Jump, hands on hips', unit: 'cm', better: 'higher', range: [5, 100], te: (v: number) => Math.max(1.5, v * 0.03) },
  // te: Markovic 2004 (93 PE students): the horizontal jumps varied least, 2.4 %
  longJump: { rating: 'jump', from: 'the standing long jump', label: 'Standing long jump', unit: 'cm', better: 'higher', range: [40, 380], te: pct(2.4) },
  verticalArms: { rating: 'jump', label: 'Vertical, arms free', unit: 'cm', better: 'higher', range: [5, 130], te: (v: number) => Math.max(1.5, v * 0.03) },
  // te: docs/JUMP-PRO.md §9.1, about 3.7 cm live
  approachJump: { rating: 'jump', label: 'Approach jump', unit: 'cm', better: 'higher', range: [5, 140], te: flat(3.7) },
  // ── speed: assumption: 2.4 % for every stopwatch sprint (the 5-10-5's published error; no sprint figure for hand timing was opened) ──
  sprint10yd: { rating: 'speed', label: '10 yd sprint', unit: 's', better: 'lower', range: [1.2, 6], te: pct(2.4) },
  sprint20yd: { rating: 'speed', label: '20 yd sprint', unit: 's', better: 'lower', range: [2, 10], te: pct(2.4) },
  sprint40yd: { rating: 'speed', label: '40 yd sprint', unit: 's', better: 'lower', range: [3.9, 15], te: pct(2.4) },
  sprint10m: { rating: 'speed', label: '10 m sprint', unit: 's', better: 'lower', range: [1.3, 6], te: pct(2.4) },
  sprint20m: { rating: 'speed', label: '20 m sprint', unit: 's', better: 'lower', range: [2.3, 10], te: pct(2.4) },
  sprint30m: { rating: 'speed', label: '30 m sprint', unit: 's', better: 'lower', range: [3.3, 13], te: pct(2.4) },
  // ── agility ───────────────────────────────────────────────────────────────────────────────────────────────────────
  // the owner's T-Drill (Playbook ch 7): 10 yd out, 5 left, 10 right, 5 back, 10 backpedal. assumption: te 2.4 %, as the 5-10-5
  tDrill: { rating: 'agility', label: 'T-Drill', unit: 's', better: 'lower', range: [7, 30], te: pct(2.4) },
  // te: docs/SPRINT-BENCHMARK.md §3, 1.95 to 2.40 %
  proAgility: { rating: 'agility', label: '5-10-5', unit: 's', better: 'lower', range: [3.7, 15], te: pct(2.4) },
  // three lines 1 m apart, 20 seconds, one point a line. assumption: te 2 points (no published figure was found)
  sideStep: { rating: 'agility', from: 'the 20-second side-step', label: '20-second side-step', unit: 'count', better: 'higher', range: [5, 95], te: flat(2) },
  // ── strength ──────────────────────────────────────────────────────────────────────────────────────────────────────
  // the best squeeze of each hand, averaged. assumption: te 5 %
  grip: { rating: 'strength', from: 'grip', label: 'Grip, average of both hands', unit: 'kg', better: 'higher', range: [5, 110], te: pct(5) },
  // arms crossed on the chest, knees at 90°, feet held, elbows to thighs. assumption: te 1.5
  sitUps: { rating: 'strength', from: 'sit-ups, core only', label: '30-second sit-ups', unit: 'count', better: 'higher', range: [0, 60], te: flat(1.5) },
  // assumption: te 2
  pushUps: { rating: 'strength', label: 'Clean push-ups', unit: 'count', better: 'higher', range: [0, 150], te: flat(2) },
  // te: Hébert-Losier 2017, limits of agreement about ±6.2 reps, so 6.2 / 1.96 / √2
  calfRaise: { rating: 'strength', label: 'Single-leg calf raises, the leg with fewer', unit: 'count', better: 'higher', range: [0, 100], te: flat(2.2) },
  // lifts are not in this list: a squat and a bench are different tests, so they are shown as their own lines (fromStored.ts Lift)
  // ── endurance ─────────────────────────────────────────────────────────────────────────────────────────────────────
  // te: Aandstad 2011, ±3.1 ml/kg/min between two tries = 1.12 of error; the survey's own chart gives 0.225 a lap, so 5 laps
  shuttle20m: { rating: 'endurance', from: 'the 20 m shuttle run', label: '20 m shuttle run', unit: 'count', better: 'higher', range: [1, 247], te: flat(5) },
  // the survey walks men 1,500 m and women 1,000 m: two tests. assumption: te 3 %
  walk1500: { rating: 'endurance', from: 'the brisk walk', label: '1,500 m brisk walk', unit: 's', better: 'lower', range: [330, 2400], te: pct(3) },
  walk1000: { rating: 'endurance', from: 'the brisk walk', label: '1,000 m brisk walk', unit: 's', better: 'lower', range: [220, 1600], te: pct(3) },
  // assumption: te 3 % for both
  run1p5mi: { rating: 'endurance', label: '1.5 mile run', unit: 's', better: 'lower', range: [400, 2700], te: pct(3) },
  run12min: { rating: 'endurance', label: '12-minute run', unit: 'm', better: 'higher', range: [500, 5000], te: pct(3) },
  // the owner's own idea of endurance, form held when tired: the last of four T-Drills against the first. assumption: te 3 points
  dropOff: { rating: 'endurance', label: 'T-Drill drop-off, last against first', unit: 'pct', better: 'lower', range: [-20, 100], te: flat(3) },
} satisfies Record<string, Omit<TestDef, 'id'>>;

export type TestId = keyof typeof DEFS;
export const TESTS = Object.fromEntries(Object.entries(DEFS).map(([id, d]) => [id, { id, ...d }])) as unknown as Record<TestId, TestDef>;
export const TEST_IDS = Object.keys(DEFS) as TestId[];
export const isTestId = (x: unknown): x is TestId => typeof x === 'string' && Object.prototype.hasOwnProperty.call(DEFS, x);

/** The tests that feed a rating, in the order they are chosen: the first one with a result AND a comparison rates it. */
export const testsFor = (r: BodyRating): TestDef[] => TEST_IDS.map((id) => TESTS[id]).filter((t) => t.rating === r);

// ── units ───────────────────────────────────────────────────────────────────────────────────────────────────────────
/** What a stored or typed unit is worth in a base unit. A unit that is not here ("score", "mph") is never converted, so never rated. */
const UNITS: Record<string, readonly [BaseUnit, number]> = {
  cm: ['cm', 1], in: ['cm', 2.54], m: ['m', 1],
  s: ['s', 1], sec: ['s', 1], min: ['s', 60],
  kg: ['kg', 1], lb: ['kg', 0.45359237], lbs: ['kg', 0.45359237],
  count: ['count', 1], reps: ['count', 1], laps: ['count', 1], points: ['count', 1],
  pct: ['pct', 1],
};

/** The value in the test's own unit, or null when the unit is another kind of number or the value cannot be this test. */
export function inTestUnit(test: TestId, value: number, unit: string): number | null {
  const t = TESTS[test], u = Object.prototype.hasOwnProperty.call(UNITS, unit) ? UNITS[unit] : undefined;
  if (!u || u[0] !== t.unit || !Number.isFinite(value)) return null;
  const v = value * u[1];
  return v >= t.range[0] && v <= t.range[1] ? v : null;
}
