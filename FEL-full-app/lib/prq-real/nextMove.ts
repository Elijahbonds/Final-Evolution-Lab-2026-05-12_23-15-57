// "What to do next" on the Profile (prq.coachSignals): one thing, or nothing. Pure. The person's own results decide it, on their own device.
//
//   1. fewer than three ratings: the next test, because three make the body rating;
//   2. a rated test whose retest came: that test;
//   3. then the workout for the lowest of their ratings, from a program the owner approved (lib/signature) or, for somebody with no plan yet, the
//      program builder asked in their own words. Endurance has neither, so it gets none (see ASK);
//   4. then a rating that has no result yet; and with none of these, nothing.
// 13 to 17: only a test never taken or due. They have no rating, so no workout is chosen from one.
import { ENTRIES, type EntryId } from './entry';
import type { BodyNav } from './nav';
import { testHref } from './nav';
import { MIN_RATINGS, RATING_NAME, RETEST_DAYS, type BodyPrq } from './score';
import { dayWords, NEXT_ORDER, retestEntry, type NextStep } from './screen';
import type { BodyRating } from './tests';

/** What this account can open today, read by the page (nextDoors.ts). */
export interface Doors { programs: { id: string; title: string }[]; /** The account already keeps a built plan. */ plan: boolean }
export const NO_DOORS: Doors = { programs: [], plan: true };

export interface NextMove { kind: 'test' | 'workout'; rating: BodyRating; title: string; line: string; href: string; cta: string }

/** The owner's own programs, by what their blocks train. Conditioning is light in all of them, so none is offered for endurance. */
const PROGRAM: Partial<Record<BodyRating, string>> = { jump: 'vertical-jump', speed: 'athletic-foundation', agility: 'athletic-foundation', strength: 'athletic-foundation', movement: 'athletic-foundation' };
/** What the builder is asked. Not endurance: the builder files it under "Fitness and fat loss", and a body rating never points at body weight. */
const ASK: Partial<Record<BodyRating, string>> = { jump: 'I want to jump higher', speed: 'I want to get faster', agility: 'I want better agility', strength: 'I want to get stronger', movement: 'I want better mobility' };
const TRAIN: Record<BodyRating, string> = { jump: 'Train your jump', speed: 'Train your speed', agility: 'Train your agility', strength: 'Train your strength', endurance: 'Train your endurance', movement: 'Train how you move' };

export function nextMove({ prq, next, doors, planHere, nav, now }: {
  prq: BodyPrq; next: NextStep | null; doors: Doors; /** This phone keeps a built plan: a new one would replace it, so none is offered. */ planHere: boolean; nav: BodyNav; now: Date;
}): NextMove | null {
  if (prq.who === 'none') return null;
  const test = (entry: EntryId, rating: BodyRating, line: string): NextMove => ({ kind: 'test', rating, title: ENTRIES[entry].name, line, href: testHref(nav, ENTRIES[entry].slug), cta: 'Take the test' });
  const fresh = next && next.why !== 'due' ? next : null;
  if (prq.who === 'adult' && fresh && prq.rated < MIN_RATINGS) {
    const left = MIN_RATINGS - prq.rated;
    return test(fresh.entry, fresh.rating, left === 1 ? 'One more rating makes your body rating.' : `${left} more ratings make your body rating.`);
  }
  const waiting = NEXT_ORDER.flatMap((id) => { const r = prq.ratings.find((x) => x.id === id); return r?.due && r.lastAt !== null ? [{ r, late: now.getTime() - r.lastAt - RETEST_DAYS[id] * 86_400_000 }] : []; }).sort((a, b) => b.late - a.late)[0]?.r;
  if (waiting) return test(retestEntry(waiting), waiting.id, `You last took it on ${dayWords(waiting.lastAt!, now)}. Take it again to see what moved.`);
  if (prq.who === 'adult') {
    const low = NEXT_ORDER.flatMap((id) => { const r = prq.ratings.find((x) => x.id === id); return r?.rating != null ? [{ id, v: r.rating }] : []; }).sort((a, b) => a.v - b.v)[0];
    const program = low && doors.programs.find((p) => p.id === PROGRAM[low.id]);
    const line = low && `${RATING_NAME[low.id]} is the lowest of your ${prq.rated} ratings.`;
    if (low && program) return { kind: 'workout', rating: low.id, title: TRAIN[low.id], line: `${line} The ${program.title} program trains it.`, href: `/train/programs/${program.id}`, cta: 'Open the program' };
    if (low && ASK[low.id] && !doors.plan && !planHere) return { kind: 'workout', rating: low.id, title: TRAIN[low.id], line: `${line} Build a plan that trains it.`, href: `/train/build?q=${encodeURIComponent(ASK[low.id]!)}`, cta: 'Build the plan' };
  }
  return fresh ? test(fresh.entry, fresh.rating, prq.who === 'adult' ? `It adds ${RATING_NAME[fresh.rating]} to your body rating.` : 'You have not taken this one yet.') : null;
}
