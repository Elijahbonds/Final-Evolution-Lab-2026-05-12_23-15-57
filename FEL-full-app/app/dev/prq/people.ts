// MADE-UP PEOPLE for the development page and its pictures. Nobody real; every number was chosen to show a part of the screen.
import { ENTRIES, readTyped, type EntryId, type Typed } from '@/lib/prq-real/entry';
import { addDraft, NOTHING, writeBody, writeMe, type Me, type PhoneBody, type Store } from '@/lib/prq-real/phone';
import type { SignalAthlete } from '@/lib/prq-real/coachSignals';
import type { PrqRealData } from '@/lib/prq-real/server';

export interface DevPerson { id: string; name: string; who: 'adult' | 'teen'; age: number; me: Me; account: PrqRealData | null; typed: readonly (readonly [EntryId, Typed, number])[] }

const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();
const born = (age: number) => new Date().getFullYear() - age;
const nothing = (dobYear: number | null, who: PrqRealData['who'] = 'adult'): PrqRealData => ({ who, dobYear, camera: false, results: [], movement: [], unnamed: [], lifts: [], hoops: null });
const zone = (made: number, taken: number) => ({ made, taken });

export const DEV_PEOPLE: readonly DevPerson[] = [
  {
    id: 'man', name: 'Made-up man, 34', who: 'adult', age: 34, me: { group: 'men', bodyKg: 84 },
    account: {
      ...nothing(born(34)), camera: true,
      results: [
        { test: 'cmjHips', value: 34.2, unit: 'cm', how: 'camera', at: ago(30), avg: 33.1, te: 0.9, clean: true },
        { test: 'cmjHips', value: 38, unit: 'cm', how: 'camera', at: ago(4), avg: 36.6, te: 0.9, clean: true },
        { test: 'sprint40yd', value: 5.3, unit: 's', how: 'coach', at: ago(9), avg: 5.36 },
      ],
      unnamed: [{ rating: 'speed', value: 4.8, unit: 'sec', at: ago(238) }],
      lifts: [{ lift: 'squat', name: 'Back squat', kg: 120, reps: 5, how: 'camera', at: ago(6) }, { lift: 'bench', name: 'Bench press', kg: 85, reps: 5, how: 'self', at: ago(8) }],
      hoops: { days: 28, total: zone(41, 96), zones: { rim: zone(14, 20), paint: zone(9, 17), mid: zone(8, 23), corner3: zone(6, 16), three: zone(4, 20) }, lastDay: ago(2), dribble: { sessions: 3, count: 1212, crossovers: 118 } },
    },
    typed: [
      ['sideStep', { t1: 53, t2: 56 }, 7], ['tDrill', { t1: 11.2, t2: 11.4 }, 7], ['sitUps', { t1: 25 }, 11], ['pushUps', { t1: 38 }, 11], ['shuttle20m', { t1: 60 }, 60],
      ['singleLeg', { left: 'meets', right: 'borderline' }, 12], ['ankle', { left: 10, right: 6.5 }, 12], ['landing', { both: 'meets' }, 12],
    ],
  },
  {
    id: 'woman', name: 'Made-up woman, 27', who: 'adult', age: 27, me: { group: null, bodyKg: null },
    account: nothing(born(27)),
    typed: [['longJump', { t1: 168, t2: 172 }, 3], ['sitUps', { t1: 21 }, 3]],
  },
  {
    id: 'teen', name: 'Made-up teen, 15', who: 'teen', age: 15, me: { group: null, bodyKg: null },
    account: nothing(null, 'teen'),
    typed: [['longJump', { t1: 190 }, 21], ['longJump', { t1: 206 }, 2], ['sprint20yd', { t1: 3.2, t2: 3.3 }, 2], ['singleLeg', { left: 'meets', right: 'meets' }, 2]],
  },
  {
    // everything tested this week, so what comes next is a workout: his lowest is Agility
    id: 'fresh', name: 'Made-up man, 29, all tested', who: 'adult', age: 29, me: { group: 'men', bodyKg: null },
    account: nothing(born(29)),
    typed: [
      ['longJump', { t1: 236, t2: 241 }, 4], ['sitUps', { t1: 30 }, 4], ['sideStep', { t1: 49, t2: 50 }, 4], ['shuttle20m', { t1: 88 }, 4],
      ['singleLeg', { left: 'meets', right: 'meets' }, 4], ['ankle', { left: 11, right: 10.5 }, 4], ['landing', { both: 'meets' }, 4],
    ],
  },
  { id: 'empty', name: 'Empty account, 41', who: 'adult', age: 41, me: { group: null, bodyKg: null }, account: nothing(born(41)), typed: [] },
];

/** What this person typed, into a phone's storage. */
export function fillPhone(store: Store, p: DevPerson): void {
  let b: PhoneBody = NOTHING;
  for (const [id, typed, days] of p.typed) {
    const r = readTyped(ENTRIES[id], typed);
    if (r.ok) b = addDraft(b, r.draft, null, new Date(Date.now() - days * DAY)).body;
  }
  writeBody(store, p.id, b); writeMe(store, p.id, p.me);
}

/** A made-up coach's roster for the attention board: one that went up, one that fell, one due, one with the week done, one who shares nothing. */
const full = { expectedPerWeek: 3, doneLast7: 3, programAgeDays: 40 };
export const DEV_ROSTER: readonly SignalAthlete[] = [
  { clientId: 'a', name: 'Athlete One', plan: { ...full, doneLast7: 2 }, results: [
    { test: 'cmjHips', value: 34.2, unit: 'cm', how: 'camera', at: ago(30), te: 0.9 }, { test: 'cmjHips', value: 38, unit: 'cm', how: 'camera', at: ago(4), te: 0.9 }] },
  { clientId: 'b', name: 'Athlete Two', plan: full, results: [
    { test: 'sprint40yd', value: 5.12, unit: 's', how: 'coach', at: ago(37) }, { test: 'sprint40yd', value: 5.48, unit: 's', how: 'coach', at: ago(3) }] },
  { clientId: 'c', name: 'Athlete Three', plan: { ...full, doneLast7: 1 }, results: [{ test: 'proAgility', value: 4.71, unit: 's', how: 'coach', at: ago(26) }] },
  { clientId: 'd', name: 'Athlete Four', plan: full, results: [] },
  { clientId: 'e', name: 'Athlete Five', plan: null, results: [] },
];
