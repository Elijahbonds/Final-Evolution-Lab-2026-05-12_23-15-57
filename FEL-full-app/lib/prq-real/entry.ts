// The tests a person can do with a tape measure and a phone, and type in: what you need, how to do it, what to type, and the
// limits a typed number is held to (docs/PRQ-REAL-PLAN.md section 8). Pure.
//
// The steps are ours, in plain words, to the same rules the comparison people followed where there is a comparison
// (lib/prq-real/norms): another way of doing the test is another test. A typed result is always "you logged it".
//
// TWO LIMITS. `TESTS[id].range` is what the test can give at all: outside it nothing is kept. `usual` is what nearly everyone gets
// (assumption: about four spreads either side of the comparison people, or a wide guess where there is none): outside it the form asks once
// more, because the common slip is the wrong unit.
import { gradeAnkleCm, MOVEMENT_CHECKS, type Grade, type MovementCheckId } from './movement';
import { inTestUnit, isTestId, TESTS, type BodyRating, type TestId } from './tests';

export type EntryId = TestId | 'singleLeg' | 'ankle' | 'landing' | 'landingOneLeg';

/** What one box takes. `feet` is a long distance (feet and inches, or cm), `length` a short one (inches or cm). */
export type FieldKind = 'feet' | 'length' | 'seconds' | 'clock' | 'count' | 'mass' | 'metres' | 'grade';
export interface Field { id: string; label: string; kind: FieldKind; optional?: boolean }

export interface Entry {
  id: EntryId;
  slug: string;
  rating: BodyRating;
  /** The page's title and the name in a list. */
  name: string;
  /** One short line: what it is. */
  line: string;
  need: readonly string[];
  steps: readonly string[];
  /** What makes a try count. */
  counts: string;
  fields: readonly Field[];
  /** `tries`: the best is kept, with the average beside it. `sides`: both are needed. `drop`: the second against the first. */
  shape: 'tries' | 'sides' | 'drop';
  usual?: readonly [number, number];
  timer?: { kind: 'count'; seconds: number; go: string } | { kind: 'shuttle' };
  /** The phone can measure this one itself. */
  camera?: { href: string; label: string };
  /** The three answers of a movement check. */
  grades?: Record<Grade, string>;
}

const tries = (kind: FieldKind, n: number, first = 'Try 1'): Field[] =>
  Array.from({ length: n }, (_, i) => ({ id: `t${i + 1}`, label: i ? `Try ${i + 1}` : first, kind, ...(i ? { optional: true } : {}) }));
const sides = (kind: FieldKind): Field[] => [{ id: 'left', label: 'Left', kind }, { id: 'right', label: 'Right', kind }];

const JUMP_CHECK_HREF = '/play/mirror/assess?run=jump';
const SPRINT_CAM = { href: '/train/speed', label: 'Time it with the camera' };
const WARM = 'Warm up first: five easy minutes, then two practice tries.';
const sprint = (id: TestId, slug: string, dist: string, usual: readonly [number, number]): Entry => ({
  id, slug, rating: 'speed', name: `${dist} sprint`, line: `Standing start, ${dist}, flat out.`,
  need: ['A tape measure', 'A flat straight with room to slow down', 'Someone with a stopwatch'],
  steps: [WARM, `Mark a start line and a finish line ${dist} apart.`, 'Stand with your front foot behind the start line. No rocking start.',
    'The timer stands at the finish, starts the watch when you first move, and stops it when your chest crosses the line.',
    'Rest for 2 to 3 minutes, then go again.'],
  counts: 'A hand-held watch usually reads a little fast. Use the same person and the same place next time.',
  fields: tries('seconds', 3), shape: 'tries', usual, camera: SPRINT_CAM,
});

const LANDED: Record<Grade, string> = {
  meets: 'Landed quietly and held it still for 3 seconds', borderline: 'Held it, with a small step or a knee drifting in', notYet: 'Could not hold it yet',
};

const LIST: readonly Entry[] = [
  // ── jump ──
  {
    id: 'longJump', slug: 'standing-long-jump', rating: 'jump', name: 'Standing long jump', line: 'Two feet, one jump, as far as you can.',
    need: ['A tape measure', 'Tape or chalk for a line', 'Grass, sand or a mat to land on'],
    steps: [WARM, 'Stand with both toes just behind the line, feet a little apart.', 'Swing your arms, bend, and jump forward off both feet at once.',
      'Measure from the line to the nearest mark your body made. That is usually your back heel, or a hand if you fell back.', 'Rest a minute and take a second try.'],
    counts: 'A hop before the jump does not count.',
    fields: tries('feet', 3), shape: 'tries', usual: [80, 320],
  },
  {
    id: 'cmjHips', slug: 'hands-on-hips-jump', rating: 'jump', name: 'Jump, hands on hips', line: 'Straight up with your hands on your hips.',
    need: ['Your phone, or a jump mat'],
    steps: [WARM, 'Put both hands on your hips and keep them there.', 'Dip and jump straight up. Land on the same spot with your legs as straight as when you left.', 'Take three jumps with a short rest between.'],
    counts: 'If a hand leaves the hip, take that jump again.',
    fields: tries('length', 3), shape: 'tries', usual: [8, 70], camera: { href: JUMP_CHECK_HREF, label: 'Measure it with the camera' },
  },
  {
    id: 'verticalArms', slug: 'vertical-jump', rating: 'jump', name: 'Vertical, arms free', line: 'How far your fingertips rise above your standing reach.',
    need: ['A wall', 'Chalk', 'A tape measure'],
    steps: [WARM, 'Stand side-on to the wall, flat on your feet. Reach up and mark the highest point your fingers touch.', 'Step half a foot away. Dip, swing your arms and jump. Touch the wall at the top.',
      'Measure from the first mark to the second.', 'Take three tries.'],
    counts: 'No step before the jump. A step makes it an approach jump.',
    fields: tries('length', 3), shape: 'tries', usual: [15, 100],
  },
  {
    id: 'approachJump', slug: 'approach-jump', rating: 'jump', name: 'Approach jump', line: 'The same touch, with your run-up.',
    need: ['A wall or a backboard', 'Chalk', 'A tape measure'],
    steps: [WARM, 'Mark your standing reach, flat on your feet.', 'Take your own run-up and jump off one foot or two. Touch as high as you can.', 'Measure from your standing reach to the touch.', 'Take three tries.'],
    counts: 'Use the same run-up next time.',
    fields: tries('length', 3), shape: 'tries', usual: [15, 115],
  },
  // ── agility ──
  {
    id: 'tDrill', slug: 't-drill', rating: 'agility', name: 'T-Drill', line: 'Sprint, shuffle both ways, backpedal: a T on the floor.',
    need: ['Four cones or shoes', 'A tape measure', 'Someone with a stopwatch'],
    steps: [WARM, 'Put one cone at the start and one 10 yards ahead. Put the last two 5 yards to each side of that far cone.', 'Sprint to the far cone and touch it.',
      'Shuffle left to the cone and touch it. Shuffle right all the way across and touch. Shuffle back to the middle and touch.', 'Backpedal through the start. That stops the watch.', 'Rest until you are fresh, then take a second try.'],
    counts: 'Touch every cone. Do not cross your feet in the shuffle.',
    fields: tries('seconds', 2), shape: 'tries', usual: [8.5, 18],
  },
  {
    id: 'sideStep', slug: 'side-step', rating: 'agility', name: '20-second side-step', line: 'Three lines, 20 seconds, one point a line.',
    need: ['Tape or chalk for three lines, 1 metre (39 inches) apart', 'A floor with grip'],
    steps: [WARM, 'Put down three lines side by side, 1 metre apart. Stand over the middle one.', 'On the beep, side-step right until your foot reaches the right line. Then back over the middle, then the left line, then the middle.',
      'Keep going for 20 seconds. Each line is one point: right, middle, left, middle is 4.', 'Rest a few minutes and take a second try.'],
    counts: 'Step, do not jump. A line you do not reach is not a point.',
    fields: tries('count', 2), shape: 'tries', usual: [20, 75], timer: { kind: 'count', seconds: 20, go: 'Side-step' },
  },
  {
    id: 'proAgility', slug: '5-10-5', rating: 'agility', name: '5-10-5', line: 'Five yards one way, ten back, five to finish.',
    need: ['Three cones or shoes', 'A tape measure', 'Someone with a stopwatch'],
    steps: [WARM, 'Put three cones in a row, 5 yards apart. Start at the middle one.', 'Run 5 yards to one side and touch the line. Run 10 yards to the other side and touch. Finish through the middle.', 'Rest until you are fresh, then take a second try.'],
    counts: 'Touch both lines with a hand.',
    fields: tries('seconds', 2), shape: 'tries', usual: [4.2, 8.5],
  },
  // ── strength ──
  {
    id: 'grip', slug: 'grip', rating: 'strength', name: 'Grip', line: 'One hard squeeze of a grip meter, each hand.',
    need: ['A grip meter (a gym often has one)'],
    steps: ['Set the handle so your first finger bends at a right angle.', 'Stand tall, feet apart, arm hanging down. The meter touches nothing.', 'Squeeze as hard as you can without swinging it.', 'Two tries a hand, taking turns. Type the best of each hand.'],
    counts: 'The result is the average of your two hands, as in the test we compare with.',
    fields: sides('mass'), shape: 'sides', usual: [12, 80],
  },
  {
    id: 'sitUps', slug: 'sit-ups', rating: 'strength', name: '30-second sit-ups', line: 'As many full sit-ups as you can in 30 seconds.',
    need: ['A mat', 'Someone to hold your knees'],
    steps: ['Lie on your back with your knees at a right angle. Cross your arms on your chest.', 'Your helper holds your knees still.', 'On the beep, sit up until both elbows touch your thighs. Go back until your shoulder blades touch the mat.', 'Keep going for 30 seconds. One try.'],
    counts: 'If your shoulder blades do not touch the mat, that one does not count. Skip this test if your back hurts.',
    fields: tries('count', 1, 'Sit-ups'), shape: 'tries', usual: [3, 45], timer: { kind: 'count', seconds: 30, go: 'Sit-ups' },
  },
  {
    id: 'pushUps', slug: 'push-ups', rating: 'strength', name: 'Clean push-ups', line: 'Full push-ups until your form breaks.',
    need: ['A floor'],
    steps: ['Hands under your shoulders, body in one straight line.', 'Go down until your chest is a fist from the floor. Come up until your arms are straight.', 'Keep a steady pace. Stop when a rep is not clean.'],
    counts: 'Count only full reps with a straight body.',
    fields: tries('count', 1, 'Push-ups'), shape: 'tries', usual: [1, 80],
  },
  {
    id: 'calfRaise', slug: 'calf-raises', rating: 'strength', name: 'Single-leg calf raises', line: 'One leg at a time, full height, until you cannot.',
    need: ['A wall to balance with two fingers'],
    steps: ['Stand on one leg with a straight knee. Two fingers on the wall.', 'Rise as high as you can, then lower all the way. About one a second.', 'Stop when you cannot reach full height. Then the other leg.'],
    counts: 'We count the leg with fewer.',
    fields: sides('count'), shape: 'sides', usual: [3, 60],
  },
  // ── endurance ──
  {
    id: 'shuttle20m', slug: 'shuttle-run', rating: 'endurance', name: '20 m shuttle run', line: 'Run to the beep. It gets faster every minute.',
    need: ['A tape measure', 'A flat, dry 20 metres (65 ft 7 in) with room to turn', 'This phone, turned up loud'],
    steps: ['Mark two lines 20 metres apart. Warm up for five minutes.', 'On the beep, run to the other line. Touch it with a foot, and wait for the next beep.', 'On the beep, run back. Keep going as the beeps speed up.',
      'Late once is fine if you catch the next one. Late twice in a row ends the test.', 'Tap Stop. The number is the last line you reached in time.', 'Walk for a few minutes to cool down.'],
    counts: 'This one runs until you are tired out. If you have not trained for a while, or a doctor has told you to take it easy, pick another test.',
    fields: tries('count', 1, 'Runs of 20 m'), shape: 'tries', usual: [8, 150], timer: { kind: 'shuttle' },
  },
  {
    id: 'walk1500', slug: 'brisk-walk-1500', rating: 'endurance', name: '1,500 m brisk walk', line: 'Walk 1,500 metres as fast as you can. The men’s distance.',
    need: ['A track (3 laps and 300 metres) or a measured path', 'A stopwatch'],
    steps: ['Warm up with an easy walk.', 'Walk as fast as you can. One foot is always on the ground.', 'Stop the watch at 1,500 metres.'],
    counts: 'If both feet leave the ground, that is running. Slow down and carry on.',
    fields: tries('clock', 1, 'Time'), shape: 'tries', usual: [570, 1200],
  },
  {
    id: 'walk1000', slug: 'brisk-walk-1000', rating: 'endurance', name: '1,000 m brisk walk', line: 'Walk 1,000 metres as fast as you can. The women’s distance.',
    need: ['A track (2 and a half laps) or a measured path', 'A stopwatch'],
    steps: ['Warm up with an easy walk.', 'Walk as fast as you can. One foot is always on the ground.', 'Stop the watch at 1,000 metres.'],
    counts: 'If both feet leave the ground, that is running. Slow down and carry on.',
    fields: tries('clock', 1, 'Time'), shape: 'tries', usual: [370, 900],
  },
  {
    id: 'run1p5mi', slug: '1-5-mile-run', rating: 'endurance', name: '1.5 mile run', line: 'Six laps of a track, as fast as you can hold.',
    need: ['A track (6 laps) or a measured flat path', 'A stopwatch'],
    steps: ['Warm up for five minutes.', 'Run 1.5 miles. Start easier than you think you should.', 'Stop the watch at the line, then walk to cool down.'],
    counts: 'Walking part of it is fine. The clock keeps going.',
    fields: tries('clock', 1, 'Time'), shape: 'tries', usual: [480, 1500],
  },
  {
    id: 'run12min', slug: '12-minute-run', rating: 'endurance', name: '12-minute run', line: 'How far you get in 12 minutes.',
    need: ['A track or a measured path', 'A stopwatch'],
    steps: ['Warm up for five minutes.', 'Run for 12 minutes. Walk when you need to.', 'Stop at 12 minutes and measure how far you got. One track lap is 400 metres.'],
    counts: 'A phone’s distance can be off. A track is better.',
    fields: tries('metres', 1, 'Distance'), shape: 'tries', usual: [1000, 3600],
  },
  {
    id: 'dropOff', slug: 't-drill-drop-off', rating: 'endurance', name: 'T-Drill drop-off', line: 'Four T-Drills. How much slower is the last?',
    need: ['The T-Drill set up', 'Someone with a stopwatch'],
    steps: [WARM, 'Run four T-Drills with 90 seconds of rest between them. Go all out on each.', 'Write down the first time and the last time.'],
    counts: 'Lower is better: 0 % means the last was as quick as the first.',
    fields: [{ id: 'first', label: 'First', kind: 'seconds' }, { id: 'last', label: 'Last', kind: 'seconds' }], shape: 'drop', usual: [-5, 40],
  },
  // ── movement: the coach's standard ──
  {
    id: 'singleLeg', slug: 'single-leg-stand', rating: 'movement', name: 'Single-leg stand', line: '30 seconds on each leg.',
    need: ['Bare feet', 'A clock you can see'],
    steps: ['Stand on one leg, hands on hips, eyes open.', 'Hold it for 30 seconds. Then the other leg.', 'Pick the answer that fits each leg.'],
    counts: 'Stop the clock when the other foot touches down.',
    fields: sides('grade'), shape: 'sides', timer: { kind: 'count', seconds: 30, go: 'Hold' },
    grades: { meets: 'Still for all 30 seconds', borderline: 'Made it, with some wobbling', notYet: 'The other foot came down' },
  },
  {
    id: 'ankle', slug: 'ankle', rating: 'movement', name: 'Ankle, knee to wall', line: 'How far from the wall your knee can still touch it.',
    need: ['A wall', 'A tape measure', 'Bare feet'],
    steps: ['Face the wall with one foot forward, toes pointing at it.', 'Bend that knee to touch the wall. Keep the heel flat.', 'Slide the foot back a little at a time until the knee only just touches.', 'Measure from your big toe to the wall. Then the other side.'],
    counts: 'If the heel lifts, move closer.',
    fields: sides('length'), shape: 'sides', usual: [2, 20],
  },
  {
    id: 'landing', slug: 'two-foot-landing', rating: 'movement', name: 'Two-foot landing', line: 'Step off a low step, land, and hold it.',
    need: ['A step or a box about 12 inches (30 cm) high', 'Someone to watch, or a phone to film you'],
    steps: ['Stand on the step. Step off. Do not jump.', 'Land on both feet with bent knees, as quietly as you can.', 'Hold still for 3 seconds. Take three tries and pick what happened most.'],
    counts: 'Knees stay over the toes.',
    fields: [{ id: 'both', label: 'Your landing', kind: 'grade' }], shape: 'sides', grades: LANDED,
  },
  {
    id: 'landingOneLeg', slug: 'one-leg-landing', rating: 'movement', name: 'One-leg landing', line: 'The same low step, landing on one leg.',
    need: ['A step or a box about 12 inches (30 cm) high', 'Someone to watch, or a phone to film you'],
    steps: ['Do this one only when the two-foot landing feels easy.', 'Step off and land on one leg with a bent knee.', 'Hold still for 3 seconds. Three tries, then the other leg.'],
    counts: 'The knee stays over the toes.',
    fields: sides('grade'), shape: 'sides', grades: LANDED,
  },
  // ── speed ──
  sprint('sprint40yd', '40-yard-sprint', '40 yd', [4.4, 9]), sprint('sprint20yd', '20-yard-sprint', '20 yd', [2.6, 5.5]), sprint('sprint10yd', '10-yard-sprint', '10 yd', [1.5, 3.5]),
  sprint('sprint30m', '30-metre-sprint', '30 m', [4, 9]), sprint('sprint20m', '20-metre-sprint', '20 m', [2.9, 6]), sprint('sprint10m', '10-metre-sprint', '10 m', [1.6, 3.6]),
];

export const ENTRIES = Object.fromEntries(LIST.map((e) => [e.id, e])) as unknown as Record<EntryId, Entry>;
export const ENTRY_IDS = LIST.map((e) => e.id);
export const isEntryId = (x: unknown): x is EntryId => typeof x === 'string' && Object.prototype.hasOwnProperty.call(ENTRIES, x);
export const entriesFor = (r: BodyRating): Entry[] => LIST.filter((e) => e.rating === r);
export const entryBySlug = (slug: string): Entry | null => LIST.find((e) => e.slug === slug) ?? null;
const isCheck = (id: EntryId): id is EntryId & MovementCheckId => !isTestId(id) && id in MOVEMENT_CHECKS;

// ── reading what was typed ──────────────────────────────────────────────────────────────────────────────────────────
/** One box as typed: a number in the test's own unit (cm, s, kg, count, m), or a grade. Null: left empty. */
export type Typed = Record<string, number | Grade | null>;

/** A typed result, ready to keep. The phone's store adds the id and the day. */
export type Draft =
  | { kind: 'result'; test: TestId; value: number; unit: string; avg?: number; sides?: [number, number] }
  | { kind: 'movement'; check: MovementCheckId; both?: Grade; left?: Grade; right?: Grade; sides?: [number, number] };

export type ReadTyped = { ok: true; draft: Draft; ask: string | null } | { ok: false; why: string; field: string | null };

const GRADES: readonly Grade[] = ['meets', 'borderline', 'notYet'];
const round = (v: number, dp = 2) => Math.round(v * 10 ** dp) / 10 ** dp;
export const ASK_UNUSUAL = 'That is far from what most people get. Check the number and the unit. If it is right, save it.';
export const ASK_JUMPED = 'That is a long way from your last result. Check the number and the unit. If it is right, save it.';
export const WHY_EMPTY = 'Type your result first.';
export const WHY_PICK = 'Pick an answer first.';
export const WHY_SIDES = 'Both sides are needed.';
export const WHY_IMPOSSIBLE = 'This test cannot give that number. Check the number and the unit.';

/** What the boxes say, checked: refused, or a draft, with a question when it is possible and unusual. `last` is the person's last result. */
export function readTyped(e: Entry, typed: Typed, last: number | null = null): ReadTyped {
  const bad = (why: string, field: string | null = null): ReadTyped => ({ ok: false, why, field });
  const got = e.fields.map((f) => ({ f, v: typed[f.id] ?? null }));
  const missing = got.find((g) => g.v === null && !g.f.optional);
  if (missing) return bad(e.shape === 'sides' && got.some((g) => g.v !== null) ? WHY_SIDES : missing.f.kind === 'grade' ? WHY_PICK : WHY_EMPTY, missing.f.id);

  if (isCheck(e.id)) {
    if (e.id === 'ankle') {
      const off = got.find((g) => typeof g.v !== 'number' || !(g.v >= 0 && g.v <= 30));
      if (off) return bad(WHY_IMPOSSIBLE, off.f.id);
      const [l, r] = got.map((g) => g.v as number);
      const odd = [l, r].some((v) => v < e.usual![0] || v > e.usual![1]);
      return { ok: true, draft: { kind: 'movement', check: 'ankle', left: gradeAnkleCm(l), right: gradeAnkleCm(r), sides: [round(l, 1), round(r, 1)] }, ask: odd ? ASK_UNUSUAL : null };
    }
    const off = got.find((g) => !GRADES.includes(g.v as Grade));
    if (off) return bad(WHY_PICK, off.f.id);
    return { ok: true, draft: { kind: 'movement', check: e.id, ...(Object.fromEntries(got.map((g) => [g.f.id, g.v])) as { both?: Grade; left?: Grade; right?: Grade }) }, ask: null };
  }

  const test = e.id as TestId, t = TESTS[test], nums = got.filter((g) => g.v !== null);
  // a drop-off is two T-Drill times; everything else is held to its own test's range
  const range = e.shape === 'drop' ? TESTS.tDrill.range : t.range;
  const off = nums.find((g) => typeof g.v !== 'number' || !Number.isFinite(g.v) || g.v < range[0] || g.v > range[1] || (t.unit === 'count' && !Number.isInteger(g.v)));
  if (off) return bad(WHY_IMPOSSIBLE, off.f.id);
  const vs = nums.map((g) => g.v as number);
  let value: number, avg: number | undefined, two: [number, number] | undefined;
  if (e.shape === 'drop') value = round((vs[1] / vs[0] - 1) * 100, 1);
  else if (e.shape === 'sides') { two = [round(vs[0], 1), round(vs[1], 1)]; value = test === 'grip' ? round((vs[0] + vs[1]) / 2, 1) : Math.min(...vs); }
  else { value = round(t.better === 'higher' ? Math.max(...vs) : Math.min(...vs)); avg = vs.length > 1 ? round(vs.reduce((a, b) => a + b, 0) / vs.length) : undefined; }
  if (inTestUnit(test, value, t.unit) === null) return bad(WHY_IMPOSSIBLE, e.fields[0].id);
  const odd = (e.shape === 'drop' ? [value] : vs).some((v) => v < e.usual![0] || v > e.usual![1]);
  // a quarter more or less than last time, and past the test's own error: asked about, never refused
  const jumped = last !== null && Math.abs(value - last) > Math.max(Math.abs(last) * 0.25, 4 * t.te(last));
  return { ok: true, draft: { kind: 'result', test, value, unit: t.unit, ...(avg !== undefined ? { avg } : {}), ...(two ? { sides: two } : {}) }, ask: odd ? ASK_UNUSUAL : jumped ? ASK_JUMPED : null };
}
