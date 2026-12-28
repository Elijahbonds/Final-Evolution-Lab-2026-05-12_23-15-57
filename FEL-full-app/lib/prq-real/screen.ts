// The body rating screen's words and its next test (docs/PRQ-REAL-PLAN.md section 8). Pure: what a person sees is decided here, tested here,
// and only drawn in components/prq-real.
import { ENTRIES, entriesFor, type EntryId } from './entry';
import type { Unnamed } from './fromStored';
import { MIN_MOVEMENT_CHECKS, MOVEMENT_CHECKS, type Grade } from './movement';
import { compare } from './norms';
import { MIN_RATINGS, RETEST_DAYS, HOW_WORDS, type BodyPrq, type RatingRow, type TestRow } from './score';
import { inTestUnit, TESTS, testsFor, type BodyRating, type TestId } from './tests';
import type { PhoneBody } from './phone';

const DAY = 86_400_000;

// ── words ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function dayWords(at: number | string, now: Date): string {
  const d = new Date(at), day = `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  return d.toDateString() === now.toDateString() ? 'Today' : d.getFullYear() === now.getFullYear() ? day : `${day}, ${d.getFullYear()}`;
}
const clock = (s: number) => { const t = Math.round(s); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const feet = (cm: number) => { const t = Math.round(cm / 2.54); return `${Math.floor(t / 12)} ft ${t % 12} in`; };
export const kgWords = (kg: number): string => `${Math.round(kg)} kg (${Math.round(kg / 0.45359237)} lb)`;
const COUNT_OF: Partial<Record<TestId, string>> = { sideStep: ' points', sitUps: ' in 30 s', shuttle20m: ' runs of 20 m' };
const CLOCK: ReadonlySet<TestId> = new Set<TestId>(['walk1500', 'walk1000', 'run1p5mi']);

/** The real result, in both units where a tape or a plate has two. */
export function resultWords(test: TestId, v: number): string {
  if (test === 'longJump') return `${Math.round(v)} cm (${feet(v)})`;
  if (test === 'grip') return `${v.toFixed(1)} kg (${Math.round(v / 0.45359237)} lb)`;
  switch (TESTS[test].unit) {
    case 'cm': return `${v.toFixed(1)} cm (${(v / 2.54).toFixed(1)} in)`;
    case 's': return CLOCK.has(test) ? clock(v) : `${v.toFixed(2)} s`;
    case 'm': return `${Math.round(v).toLocaleString('en-US')} m`;
    case 'pct': return `${Math.round(v)} %`;
    default: return `${Math.round(v)}${COUNT_OF[test] ?? ''}`;
  }
}

/** What moved, and only when it beat the test's own error. Null with one result: there is nothing to set it against. */
export function changeWords(t: TestRow): { text: string; better: boolean | null } | null {
  if (t.n < 2) return null;
  if (!t.moved || t.moved.at !== t.latest.at) return { text: 'About the same as before', better: null };
  const by = Math.abs(t.moved.to - t.moved.from), better = t.moved.better, unit = TESTS[t.test].unit;
  const amount = unit === 'cm' ? `${by.toFixed(t.test === 'longJump' ? 0 : 1)} cm` : unit === 's' ? (CLOCK.has(t.test) ? `${Math.round(by)} s` : `${by.toFixed(2)} s`) : unit === 'kg' ? `${by.toFixed(1)} kg` : unit === 'm' ? `${Math.round(by)} m` : unit === 'pct' ? `${Math.round(by)} points` : `${Math.round(by)}`;
  const word = unit === 's' ? (better ? 'faster' : 'slower') : better ? 'better' : 'down';
  return { text: `${amount} ${word}`, better };
}

export const howWords = (t: TestRow): string => `${HOW_WORDS[t.latest.raw.how]}${t.latest.raw.phone ? ', saved on this phone' : ''}`;
export const GRADE_WORDS: Record<Grade, string> = { meets: 'Meets it', borderline: 'Close', notYet: 'Not yet' };

/** Movement's checks in words: the side to work on is the coach's word for a gap, never a judgement of the body. */
export function checkWords(c: NonNullable<RatingRow['checks']>[number]): string {
  const r = c.result;
  if (r.both) return GRADE_WORDS[r.both];
  if (!r.left || !r.right) return '';
  const sides = 'sides' in r && Array.isArray(r.sides) ? (r.sides as [number, number]).map((v) => ` ${v} cm`) : ['', ''];
  return r.left === r.right && !sides[0] ? `${GRADE_WORDS[r.left]}, both sides` : `Left${sides[0]}: ${GRADE_WORDS[r.left].toLowerCase()}. Right${sides[1]}: ${GRADE_WORDS[r.right].toLowerCase()}`;
}

/** "Compared with men your age", or the middle of both until the person says. */
export const againstWords = (sex: 'male' | 'female' | null): string =>
  (sex === 'male' ? 'Compared with men your age' : sex === 'female' ? 'Compared with women your age' : 'Compared with adults your age, the middle of men and women');
/** The line under the big number. Fewer than three ratings make no number, so it says how many are left. */
export const moreWords = (rated: number): string => (rated >= MIN_RATINGS ? `${rated} of 6 rated` : `${MIN_RATINGS - rated} more to get your rating`);
/** The comparison people stop at 64 (Japan's survey) and start at 19: say so instead of an empty number. */
export function ageGapWords(age: number | null): string | null {
  if (age === null) return null;
  if (age >= 65) return 'The people we compare with are 19 to 64. Your results still count for you: they show what moved.';
  return null;
}

// ── the next test: the screen's one main button ─────────────────────────────────────────────────────────────────────
/** Jump first because a phone or a tape is enough, then what needs a mat, three lines, and a wall. The long run is late on purpose. */
export const NEXT_ORDER: readonly BodyRating[] = ['jump', 'strength', 'agility', 'movement', 'endurance', 'speed'];
const FIRST: Record<BodyRating, EntryId> = { jump: 'longJump', strength: 'sitUps', agility: 'sideStep', movement: 'singleLeg', endurance: 'run12min', speed: 'sprint40yd' };
const CHECK_ORDER = ['singleLeg', 'ankle', 'landing', 'landingOneLeg'] as const;

export interface NextStep { entry: EntryId; rating: BodyRating; why: 'first' | 'more' | 'due'; /** Nothing is due: when it will be. */ wait: number | null }

export interface NextInput { prq: BodyPrq; age: number | null; sex: 'male' | 'female' | null; camera: boolean; now: Date }

/** The one test to take next. A person always has one: something to rate, something never tried, then the oldest one due. */
export function nextStep({ prq, age, sex, camera, now }: NextInput): NextStep | null {
  if (prq.who === 'none') return null;
  const row = (id: BodyRating) => prq.ratings.find((r) => r.id === id)!;
  const step = (entry: EntryId, rating: BodyRating, why: NextStep['why'], wait: number | null = null): NextStep => ({ entry, rating, why, wait });
  const jump = (e: EntryId): EntryId => (e === 'longJump' && camera && prq.who === 'adult' && (age === null || compare('cmjHips', 1, { age, sex })) ? 'cmjHips' : e);
  // grip needs a meter, so nobody is sent to it; the walk is the gentler way to the same rating once we know which distance
  const rates = (id: BodyRating): EntryId | null => {
    if (prq.who !== 'adult' || age === null) return null;
    const all = testsFor(id).filter((t) => t.id !== 'grip' && compare(t.id, 1, { age, sex }));
    const t = all.find((x) => x.id.startsWith('walk')) ?? all.find((x) => x.id === FIRST[id]) ?? all[0];
    return t ? jump(t.id) : null;
  };

  if (prq.who === 'adult') for (const id of NEXT_ORDER) {
    const r = row(id);
    if (id === 'movement') {
      const done = r.checks ?? [];
      const c = CHECK_ORDER.find((x) => !done.some((d) => d.check === x));
      if (done.length < MIN_MOVEMENT_CHECKS && c) return step(c, id, done.length ? 'more' : 'first');
    } else if (r.rating === null) {
      const t = rates(id);
      if (t) return step(t, id, r.state === 'untested' ? 'first' : 'more');
    }
  }
  for (const id of NEXT_ORDER) if (row(id).state === 'untested') return step(jump(FIRST[id]), id, 'first');

  // every rating has something: the one whose retest came, or comes, first
  const soon = NEXT_ORDER.map((id) => ({ id, r: row(id), at: row(id).lastAt! + RETEST_DAYS[id] * DAY })).sort((a, b) => a.at - b.at)[0];
  return step(retestEntry(soon.r), soon.id, 'due', soon.at > now.getTime() ? soon.at : null);
}

/** How a rating is taken again: the test it stands on, or the oldest movement check a person can do at home. */
export function retestEntry(r: RatingRow): EntryId {
  if (r.id !== 'movement') return r.tests[0]?.test ?? FIRST[r.id];
  const mine = [...(r.checks ?? [])].sort((a, b) => Date.parse(a.result.at) - Date.parse(b.result.at)).find((c) => (CHECK_ORDER as readonly string[]).includes(c.check));
  return (mine?.check as EntryId | undefined) ?? FIRST.movement;
}

export const nextWords = (n: NextStep, now: Date): string =>
  (n.wait ? `Next retest: ${ENTRIES[n.entry].name}, ${dayWords(n.wait, now)}` : n.why === 'due' ? `Time to retest: ${ENTRIES[n.entry].name}` : `Next: ${ENTRIES[n.entry].name}`);

// ── old typed numbers with no test name ─────────────────────────────────────────────────────────────────────────────
export const unnamedKey = (u: Unnamed): string => `${u.rating}|${u.at}`;
/** The tests an old number could have been: the right kind of number, and possible. */
export const couldBe = (u: Unnamed): TestId[] =>
  entriesFor(u.rating).flatMap((e) => (e.id in TESTS && inTestUnit(e.id as TestId, u.value, u.unit) !== null ? [e.id as TestId] : []));
/** Still to ask about: not settled on this phone, and at least one test fits. */
export const toName = (us: readonly Unnamed[], b: PhoneBody): Unnamed[] => us.filter((u) => !b.settled.includes(unnamedKey(u)) && couldBe(u).length > 0);

/** The label of a check or a test, in one place. */
export const nameOf = (id: TestId | keyof typeof MOVEMENT_CHECKS): string =>
  (id in ENTRIES ? ENTRIES[id as EntryId].name : id in TESTS ? TESTS[id as TestId].label : MOVEMENT_CHECKS[id as keyof typeof MOVEMENT_CHECKS].label);
