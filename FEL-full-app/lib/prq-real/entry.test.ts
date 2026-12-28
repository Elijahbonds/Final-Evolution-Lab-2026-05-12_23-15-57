// The typed tests: every rating can be reached with a tape measure and a phone, a slip is caught, and what is typed stays readable.
import { describe, expect, it } from 'vitest';
import { ASK_JUMPED, ASK_UNUSUAL, ENTRIES, ENTRY_IDS, entriesFor, entryBySlug, readTyped, WHY_EMPTY, WHY_IMPOSSIBLE, WHY_PICK, WHY_SIDES, type EntryId, type Typed } from './entry';
import { compare } from './norms';
import { addDraft, atOf, bodyKey, forgetBody, meKey, NOTHING, readBody, readMe, sexOf, UNSAID, without, writeBody, writeMe, type PhoneBody, type Store } from './phone';
import { bodyPrq } from './score';
import { changeWords, couldBe, nextStep, resultWords, toName, unnamedKey, type NextInput } from './screen';
import { BEEPS, RUNS, runSeconds, speedKmh } from './shuttle';
import { BODY_RATINGS, TESTS, TEST_IDS, type TestId } from './tests';

const NOW = new Date('2026-12-27T12:00:00Z');
const store = (): Store & { map: Map<string, string> } => { const map = new Map<string, string>(); return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); } }; };
const take = (b: PhoneBody, id: EntryId, typed: Typed, day: string | null = null): PhoneBody => {
  const r = readTyped(ENTRIES[id], typed);
  if (!r.ok) throw new Error(`${id}: ${r.why}`);
  return addDraft(b, r.draft, day, NOW).body;
};

describe('the catalogue', () => {
  it('has a how-to page for every test the ratings know, with plain steps and its own address', () => {
    for (const t of TEST_IDS) expect(ENTRIES[t]?.rating, t).toBe(TESTS[t].rating);
    expect(new Set(ENTRY_IDS.map((id) => ENTRIES[id].slug)).size).toBe(ENTRY_IDS.length);
    for (const id of ENTRY_IDS) {
      const e = ENTRIES[id];
      expect(entryBySlug(e.slug)?.id).toBe(id);
      expect(e.need.length, id).toBeGreaterThan(0);
      expect(e.steps.length, id).toBeGreaterThan(2);
      for (const s of [...e.steps, e.counts, e.line]) for (const sentence of s.split(/[.:?] /)) expect(sentence.split(' ').length, sentence).toBeLessThanOrEqual(24);
      if (e.usual && id in TESTS) { const [lo, hi] = TESTS[id as TestId].range; expect(e.usual[0] >= lo && e.usual[1] <= hi, id).toBe(true); }
    }
  });
  it('every rating has at least one, and five of the six can be rated from typed tests alone', () => {
    for (const r of BODY_RATINGS) expect(entriesFor(r).length, r).toBeGreaterThan(0);
    let b = take(NOTHING, 'longJump', { t1: 215 });
    b = take(b, 'sideStep', { t1: 50 }); b = take(b, 'sitUps', { t1: 24 }); b = take(b, 'shuttle20m', { t1: 60 });
    b = take(b, 'singleLeg', { left: 'meets', right: 'borderline' }); b = take(b, 'ankle', { left: 9, right: 9 }); b = take(b, 'landing', { both: 'meets' });
    const p = bodyPrq({ dobYear: 1992, sex: 'male' }, b.results, b.movement, NOW);
    expect([p.rated, p.overall !== null, p.ratings.find((r) => r.rating === null)?.id]).toEqual([5, true, 'speed']);
  });
});

describe('what is typed', () => {
  it('the best try is kept with the average beside it; lower is better on a stopwatch', () => {
    expect(readTyped(ENTRIES.longJump, { t1: 210, t2: 220 })).toMatchObject({ ok: true, ask: null, draft: { value: 220, avg: 215, unit: 'cm' } });
    expect(readTyped(ENTRIES.sprint40yd, { t1: 5.4, t2: 5.3, t3: 5.5 })).toMatchObject({ draft: { value: 5.3, avg: 5.4 } });
    expect(readTyped(ENTRIES.sitUps, { t1: 25 })).toMatchObject({ draft: { value: 25 } });
  });
  it('two hands are averaged, two calves count the leg with fewer, a drop-off is the last against the first', () => {
    expect(readTyped(ENTRIES.grip, { left: 44, right: 48 })).toMatchObject({ draft: { value: 46, sides: [44, 48] } });
    expect(readTyped(ENTRIES.calfRaise, { left: 22, right: 27 })).toMatchObject({ draft: { value: 22, sides: [22, 27] } });
    expect(readTyped(ENTRIES.dropOff, { first: 11, last: 12.1 })).toMatchObject({ draft: { value: 10, unit: 'pct' } });
    expect(readTyped(ENTRIES.ankle, { left: 10, right: 6 })).toMatchObject({ draft: { check: 'ankle', left: 'meets', right: 'borderline', sides: [10, 6] } });
  });
  it('nothing, half a test and an impossible number are refused, and say which box', () => {
    expect(readTyped(ENTRIES.longJump, {})).toEqual({ ok: false, why: WHY_EMPTY, field: 't1' });
    expect(readTyped(ENTRIES.landing, {})).toEqual({ ok: false, why: WHY_PICK, field: 'both' });
    expect(readTyped(ENTRIES.grip, { left: 44 })).toEqual({ ok: false, why: WHY_SIDES, field: 'right' });
    expect(readTyped(ENTRIES.longJump, { t1: 215, t2: 900 })).toEqual({ ok: false, why: WHY_IMPOSSIBLE, field: 't2' });
    expect(readTyped(ENTRIES.sitUps, { t1: 25.5 })).toMatchObject({ ok: false });
    expect(readTyped(ENTRIES.sprint40yd, { t1: Number.NaN })).toMatchObject({ ok: false });
    for (const id of ENTRY_IDS) for (const v of [-1, 1e9, Number.POSITIVE_INFINITY]) {
      expect(readTyped(ENTRIES[id], Object.fromEntries(ENTRIES[id].fields.map((f) => [f.id, v]))).ok, `${id} ${v}`).toBe(false);
    }
  });
  it('possible and unusual is asked about, never refused: the wrong unit, or a long way from last time', () => {
    expect(readTyped(ENTRIES.longJump, { t1: 70 })).toMatchObject({ ok: true, ask: ASK_UNUSUAL });   // 70 inches typed as cm
    expect(readTyped(ENTRIES.sitUps, { t1: 25 }, 14)).toMatchObject({ ok: true, ask: ASK_JUMPED });
    expect(readTyped(ENTRIES.sitUps, { t1: 25 }, 23)).toMatchObject({ ok: true, ask: null });
  });
});

describe('this phone', () => {
  it('keeps, reads back, undoes and forgets; one account never reads another’s', () => {
    const s = store(), r = readTyped(ENTRIES.longJump, { t1: 210, t2: 220 });
    if (!r.ok) throw new Error('refused');
    const { body, id } = addDraft(NOTHING, r.draft, '2026-12-20', NOW);
    expect(writeBody(s, 'a', body)).toBe(true);
    expect(readBody(s, 'a')).toEqual(body);
    expect(body.results[0]).toMatchObject({ how: 'self', phone: true, at: atOf('2026-12-20', NOW) });
    expect(readBody(s, 'b')).toEqual(NOTHING);
    expect(without(body, id)).toEqual(NOTHING);
    forgetBody(s, 'a');
    expect(s.map.size).toBe(0);
  });
  it('two saves in the same moment are two results', () => {
    const b = take(take(NOTHING, 'sitUps', { t1: 20 }), 'sitUps', { t1: 21 });
    expect(new Set(b.results.map((r) => r.id)).size).toBe(2);
  });
  it('a row that is not ours is dropped, and a claimed camera is only ever "you logged it"', () => {
    const s = store();
    s.setItem(bodyKey('a'), JSON.stringify({ results: [{ id: '1', test: 'sitUps', value: 25, unit: 'count', how: 'camera', clean: true, at: '2026-12-20' }, { id: '2', test: 'sitUps', value: 9999, unit: 'count', at: '2026-12-20' }, { id: '3', test: 'toString', value: 1, unit: 's', at: '2026-12-20' }, null, 'x'], movement: [{ id: '4', check: 'constructor', at: '2026-12-20' }], settled: [1, 'k'] }));
    const b = readBody(s, 'a');
    expect(b.results.map((r) => [r.id, r.how, r.clean])).toEqual([['1', 'self', undefined]]);
    expect([b.movement, b.settled]).toEqual([[], ['k']]);
    s.setItem(bodyKey('a'), 'not json');
    expect(readBody(s, 'a')).toEqual(NOTHING);
  });
  it('blocked storage is said, never thrown', () => {
    const shut: Store = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); }, removeItem() { throw new Error('no'); } };
    expect([writeBody(shut, 'a', NOTHING), writeBody(null, 'a', NOTHING), readBody(shut, 'a')]).toEqual([false, false, NOTHING]);
    forgetBody(shut, 'a');
  });
  it('the comparison group and body weight: optional, changeable, and clearing leaves nothing behind', () => {
    const s = store();
    expect([readMe(s, 'a'), sexOf(null), sexOf('both'), sexOf('women'), sexOf('men')]).toEqual([UNSAID, null, null, 'female', 'male']);
    writeMe(s, 'a', { group: 'women', bodyKg: 71 });
    expect([...s.map.keys()]).toEqual([meKey('a')]);
    writeMe(s, 'a', { group: 'both', bodyKg: null });
    expect(readMe(s, 'a')).toEqual({ group: 'both', bodyKg: null });
    writeMe(s, 'a', UNSAID);
    expect(s.map.size).toBe(0);
    s.setItem(meKey('a'), JSON.stringify({ group: 'x', bodyKg: 4 }));
    expect(readMe(s, 'a')).toEqual(UNSAID);
  });
});

describe('the next test', () => {
  const ask = (b: PhoneBody, over: Partial<NextInput> = {}, dobYear = 1992) => {
    const sex = over.sex === undefined ? 'male' : over.sex;
    return nextStep({ prq: bodyPrq({ dobYear, sex, teen: dobYear > 2008 }, b.results, b.movement, NOW), age: dobYear > 2008 ? null : 2026 - dobYear, sex, camera: false, now: NOW, ...over });
  };
  it('walks an adult to five ratings, then speed, then waits for the first retest', () => {
    const typed: Partial<Record<EntryId, Typed>> = { longJump: { t1: 215 }, sitUps: { t1: 25 }, sideStep: { t1: 50 }, singleLeg: { left: 'meets', right: 'meets' }, ankle: { left: 9, right: 9 }, landing: { both: 'meets' }, walk1500: { t1: 720 }, sprint40yd: { t1: 5.3 } };
    let b = NOTHING; const seen: EntryId[] = [];
    for (let n = ask(b); n && n.why !== 'due'; n = ask(b)) { seen.push(n.entry); b = take(b, n.entry, typed[n.entry]!); }
    expect(seen).toEqual(['longJump', 'sitUps', 'sideStep', 'singleLeg', 'ankle', 'landing', 'walk1500', 'sprint40yd']);
    expect(ask(b)).toMatchObject({ entry: 'longJump', why: 'due', wait: NOW.getTime() + 14 * 86_400_000 });
    expect(ask(b, { now: new Date('2027-01-20') })).toMatchObject({ why: 'due', wait: null });
  });
  it('the camera jump when saving is on and there is a comparison; the shuttle until we know which walk; never grip', () => {
    expect(ask(NOTHING, { camera: true })?.entry).toBe('cmjHips');
    expect(ask(NOTHING, { camera: true }, 2006)?.entry, 'nobody of 20 in the jump table').toBe('longJump');
    const all = take(take(take(take(take(take(NOTHING, 'longJump', { t1: 215 }), 'sitUps', { t1: 25 }), 'sideStep', { t1: 50 }), 'singleLeg', { left: 'meets', right: 'meets' }), 'ankle', { left: 9, right: 9 }), 'landing', { both: 'meets' });
    expect([ask(all, { sex: null })?.entry, ask(all, { sex: 'female' })?.entry]).toEqual(['shuttle20m', 'walk1000']);
    for (const y of [1950, 1975, 1992, 2006, 2011]) expect(ask(NOTHING, {}, y)?.entry).not.toBe('grip');
  });
  it('a teen and a 70-year-old still get one', () => {
    expect(ask(NOTHING, { sex: null }, 2011)).toMatchObject({ entry: 'longJump', why: 'first' });
    expect(ask(NOTHING, {}, 1956)?.entry).toBe('singleLeg');   // nothing compares at 70; Movement still rates
  });
});

describe('words', () => {
  it('results as people say them', () => {
    expect([resultWords('cmjHips', 38), resultWords('longJump', 215), resultWords('sprint40yd', 5.3), resultWords('walk1500', 719.6), resultWords('grip', 46), resultWords('sitUps', 25), resultWords('run12min', 2400), resultWords('dropOff', 8)])
      .toEqual(['38.0 cm (15.0 in)', '215 cm (7 ft 1 in)', '5.30 s', '12:00', '46.0 kg (101 lb)', '25 in 30 s', '2,400 m', '8 %']);
  });
  it('a change is said only when it beat the test’s own error', () => {
    const w = (vs: number[]) => { const p = bodyPrq({ dobYear: 1992, sex: 'male' }, vs.map((value, i) => ({ test: 'sitUps' as const, value, unit: 'reps', how: 'self' as const, at: new Date(NOW.getTime() - (vs.length - i) * 7 * 86_400_000).toISOString() })), [], NOW); return changeWords(p.ratings.find((r) => r.id === 'strength')!.tests[0]); };
    expect([w([20]), w([20, 21]), w([20, 26])]).toEqual([null, { text: 'About the same as before', better: null }, { text: '6 better', better: true }]);
  });
  it('an old number is offered only the tests it could be, once', () => {
    const u = { rating: 'speed' as const, value: 4.8, unit: 'sec', at: '2026-05-03T00:00:00Z' };
    expect(couldBe(u)).toEqual(['sprint40yd', 'sprint20yd', 'sprint10yd', 'sprint30m', 'sprint20m', 'sprint10m']);
    expect(toName([u, { ...u, value: 4000 }], NOTHING)).toEqual([u]);
    expect(toName([u], { ...NOTHING, settled: [unnamedKey(u)] })).toEqual([]);
  });
});

describe('the shuttle beeps', () => {
  it('247 runs over 21 levels, and the speeds are the ones that give the record sheet’s runs', () => {
    expect([RUNS.length, BEEPS.length, BEEPS[6].level, BEEPS[7].level, BEEPS[14].level, BEEPS[246].level]).toEqual([21, 247, 1, 2, 2, 21]);
    RUNS.forEach((runs, i) => expect(Math.floor(60 / runSeconds(i + 1) + 1e-9) + 1, `level ${i + 1}`).toBe(runs));
    expect(Math.floor(60 / (72 / 8.5)) + 1, 'an 8.5 km/h start would make level 1 longer than the sheet').toBe(8);
    expect([speedKmh(1), speedKmh(2), speedKmh(21)]).toEqual([8, 9, 18.5]);
    for (let i = 1; i < BEEPS.length; i++) expect(BEEPS[i].at).toBeGreaterThan(BEEPS[i - 1].at);
    expect(compare('shuttle20m', 60, { age: 34, sex: 'male' })).not.toBeNull();
  });
});
