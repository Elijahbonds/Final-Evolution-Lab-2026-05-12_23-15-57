/**
 * QUALITY PASS 13 — city people react to the player and remember them (audit Phase 12, first third). Headless: nothing here has
 * been seen; these pin the rules (which reaction, the caps, the memory, the lines), not how any of it looks.
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import {
  ASIDE_M, BUMP_M, CITY_PEOPLE_GREET_LINES, CITY_PEOPLE_REACT, CITY_PEOPLE_REACT_CAP, CITY_PEOPLE_REACT_CAP_PHONE, CITY_PEOPLE_REACT_COOLDOWN_S,
  CITY_PEOPLE_REACT_RADIUS_M, CityReactor, LINE_GAP_S, PlayerWatch, REACT_KINDS, REACT_SECONDS, REP_MAX, REP_NEUTRAL, RUN_MPS, SPORT_HOLD_S,
  STOP_DWELL_S, TRICK_AIR_S, chooseReaction, cityPeopleGreetLinesOn, cityPeopleReactOn, cityPeopleRememberOn, cityPeopleUi, cityReactCfg,
  cityReputationStep, peopleOfSeats, sawOf, setCityReputation,
  type ChoiceAsk, type ReactCfg, type ReactEvent, type ReactPerson, type SeatLike,
} from './cityReact';
import {
  CITY_MEMORY_KEY, CITY_PEOPLE_REMEMBER, MEMORY_MAX_CHARS, MEMORY_MAX_PEOPLE, MEMORY_PEOPLE, MEMORY_TIER_DAYS, NO_MEMORY, dayOf, openCityMemory,
  parseMemory, serializeMemory, tierOfDays, type MemoryStore, type PersonMemory,
} from './cityMemory';
import { AWAY_DAYS, allLines, cheerLine, greetingLine, whenOf } from './cityReactLines';
import { MAX_TURN_RAD, clipOf, mountCityReact, poseTarget, type ReactLife } from './cityReactView';
import { LIFE_STANDS, NPC_SCHEDULES, standSeats } from './cityLifePeople';
import { BANNED_WORDING } from '@/lib/mirror-loop/wording';

const CFG: ReactCfg = { radius: CITY_PEOPLE_REACT_RADIUS_M, cap: CITY_PEOPLE_REACT_CAP, cooldown: CITY_PEOPLE_REACT_COOLDOWN_S, lines: true };
const ask = (o: Partial<ChoiceAsk> = {}): ChoiceAsk => ({ dist: 3, inFront: true, facingThem: false, act: 'walked', actDoor: null, door: 'com.courts', posture: 'standing', fam: 0, rep: REP_NEUTRAL, cfg: CFG, roll: 0.1, roll2: 0.9, ...o });
const person = (key: string, x: number, z: number, o: Partial<ReactPerson> = {}): ReactPerson => ({ key, id: null, name: '', stand: 'square.east', seat: 0, door: '', x, y: 0, z, yaw: Math.PI, posture: 'standing', ...o });
/** A row of people along x at z = 0, all facing −z (toward a player standing at z < 0). */
const row = (n: number, gap = 1): ReactPerson[] => Array.from({ length: n }, (_, i) => person(`p${i}`, i * gap, 0, { seat: i }));

class FakeStore implements MemoryStore {
  data = new Map<string, string>();
  gets = 0; sets = 0; removes = 0;
  getItem(k: string): string | null { this.gets++; return this.data.get(k) ?? null; }
  setItem(k: string, v: string): void { this.sets++; this.data.set(k, v); }
  removeItem(k: string): void { this.removes++; this.data.delete(k); }
}

afterEach(() => resetFeelForTests());

describe('quality pass 13: the switches', () => {
  it('ship on (owner 2026-12-30), off at 0, and the two that build on reacting need it', () => {
    expect([CITY_PEOPLE_REACT, CITY_PEOPLE_REMEMBER, CITY_PEOPLE_GREET_LINES]).toEqual([1, 1, 1]);
    expect([cityPeopleReactOn(), cityPeopleRememberOn(), cityPeopleGreetLinesOn()]).toEqual([true, true, true]);
    setFeelUser(true); setFeelSession(null); setFeelOverride('city.peopleReact', 0);
    expect([cityPeopleReactOn(), cityPeopleRememberOn(), cityPeopleGreetLinesOn()]).toEqual([false, false, false]);
    expect(cityReactCfg(false)).toEqual({ radius: CITY_PEOPLE_REACT_RADIUS_M, cap: CITY_PEOPLE_REACT_CAP, cooldown: CITY_PEOPLE_REACT_COOLDOWN_S, lines: false });
    expect(cityReactCfg(true).cap).toBe(CITY_PEOPLE_REACT_CAP_PHONE);
    expect(CITY_PEOPLE_REACT_CAP_PHONE).toBeLessThan(CITY_PEOPLE_REACT_CAP);
  });
});

describe('quality pass 13: one reaction per person', () => {
  it('out of reach, or behind them and not close: they carry on', () => {
    expect(chooseReaction(ask({ dist: CFG.radius + 0.1 }))).toBe('none');
    expect(chooseReaction(ask({ dist: CFG.radius * 0.9, inFront: false }))).toBe('none');
    expect(chooseReaction(ask({ dist: CFG.radius * 0.3, inFront: false }))).toBe('glance');
  });
  it('a stranger glances; someone warmer waves; someone who knows you speaks first when lines are on', () => {
    expect(chooseReaction(ask({ fam: 0 }))).toBe('glance');
    expect(chooseReaction(ask({ fam: 1, roll2: 0.2 }))).toBe('glance');
    expect(chooseReaction(ask({ fam: 1, roll2: 0.9 }))).toBe('greet');
    expect(chooseReaction(ask({ fam: 1, roll2: 0.9, cfg: { ...CFG, lines: false } }))).toBe('wave');
    expect(chooseReaction(ask({ fam: 3 }))).toBe('greet');
    expect(chooseReaction(ask({ fam: 3, dist: 6.5 }))).toBe('wave');   // too far for a line
  });
  it('walking into someone: a standing person steps aside, a seated one only looks', () => {
    expect(chooseReaction(ask({ dist: BUMP_M }))).toBe('aside');
    expect(chooseReaction(ask({ dist: 0.2, posture: 'seated' }))).toBe('glance');
    expect(chooseReaction(ask({ dist: 0.2, inFront: false, roll: 0.99 }))).toBe('aside');   // whatever the roll, whichever way they face
  });
  it('stopping in front of someone and facing them is a hello, and everyone answers it', () => {
    for (const fam of [0, 1, 2, 3] as const) expect(chooseReaction(ask({ act: 'stopped', facingThem: true, fam, roll: 0.99 }))).toBe('greet');
    expect(chooseReaction(ask({ act: 'stopped', facingThem: true, roll: 0.99, cfg: { ...CFG, lines: false } }))).toBe('wave');
    expect(chooseReaction(ask({ act: 'stopped', facingThem: false, roll: 0.99 }))).toBe('none');
    expect(chooseReaction(ask({ act: 'greeted', roll: 0.99 }))).toBe('greet');
  });
  it('a jump near them, or a game at their court: a cheer from anyone who knows you, a look from a stranger', () => {
    expect(chooseReaction(ask({ act: 'trick', fam: 2 }))).toBe('cheer');
    expect(chooseReaction(ask({ act: 'trick', fam: 0, roll: 0.2 }))).toBe('glance');
    expect(chooseReaction(ask({ act: 'trick', fam: 0, roll: 0.8 }))).toBe('none');
    expect(chooseReaction(ask({ act: 'trick', fam: 2, inFront: false, dist: 6 }))).toBe('cheer');   // a jump is seen from behind too
    expect(chooseReaction(ask({ act: 'sport', actDoor: 'com.courts', door: 'com.courts', fam: 2 }))).toBe('cheer');
    // people at another place did not see the game: to them you just walked up
    expect(chooseReaction(ask({ act: 'sport', actDoor: 'com.courts', door: 'com.blossom', fam: 0 }))).toBe('glance');
  });
  it('running past: a look at most, a wave only from the warmest', () => {
    expect(chooseReaction(ask({ act: 'ran', fam: 0, roll: 0.1 }))).toBe('glance');
    expect(chooseReaction(ask({ act: 'ran', fam: 0, roll: 0.5 }))).toBe('none');
    expect(chooseReaction(ask({ act: 'ran', fam: 3, rep: 1 }))).toBe('wave');
  });
  it('REPUTATION shifts it: the same stranger, the same roll, a higher step handed in', () => {
    const at = (rep: number, o: Partial<ChoiceAsk> = {}) => chooseReaction(ask({ rep, roll: 0.5, roll2: 0.9, ...o }));
    expect(at(0)).toBe('none');           // New here: carries on (0.5 is past a stranger's 0.3)
    expect(at(1)).toBe('none');
    expect(at(2)).toBe('greet');          // Regular: someone speaks
    expect(at(2, { cfg: { ...CFG, lines: false } })).toBe('wave');
    expect(at(0, { act: 'trick' })).toBe('none');
    expect(at(1, { act: 'trick' })).toBe('cheer');
    expect(at(4, { act: 'ran' })).toBe('wave');
    // how often anyone reacts to a walk-up rises with every step, and never falls
    const share = (rep: number) => Array.from({ length: 200 }, (_, i) => chooseReaction(ask({ rep, roll: (i + 0.5) / 200 }))).filter((k) => k !== 'none').length;
    const shares = [0, 1, 2, 3, 4].map(share);
    for (let i = 1; i < shares.length; i++) expect(shares[i]).toBeGreaterThan(shares[i - 1]);
    expect(shares[0]).toBeGreaterThan(0);
  });
  it('KIND ONLY: at every input the answer is one of six kind things, never anything else', () => {
    expect(REACT_KINDS).toEqual(['none', 'glance', 'wave', 'aside', 'greet', 'cheer']);
    const seen = new Set<string>();
    for (const act of ['walked', 'ran', 'stopped', 'greeted', 'trick', 'sport', 'bumped'] as const) for (const fam of [0, 1, 2, 3] as const) for (let rep = 0; rep <= REP_MAX; rep++)
      for (const dist of [0.3, 2, 5, 9]) for (const inFront of [true, false]) for (const roll of [0.05, 0.5, 0.95]) for (const posture of ['standing', 'seated'] as const)
        seen.add(chooseReaction(ask({ act, fam, rep, dist, inFront, facingThem: inFront, roll, posture })));
    for (const k of seen) expect(REACT_KINDS).toContain(k);
    const src = ['cityReact.ts', 'cityReactView.ts', 'cityMemory.ts'].map((f) => readFileSync(`lib/adventure/city/${f}`, 'utf8')).join('\n').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
    expect(src).not.toMatch(/flee|chase|hostil|attack|wanted|scream|angry|punish|\bfear/i);
    // nothing in the view writes the player: nobody blocks, slows or moves you
    const view = readFileSync('lib/adventure/city/cityReactView.ts', 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
    expect(view).not.toMatch(/player\.(pos|vel|warp|facingYaw)\.?\w*\s*(=[^=]|\+=|-=)|\.pos\.(x|z)\s*=[^=]/);
  });
});

describe('quality pass 13: the reactor (caps, cooldowns, seeded)', () => {
  const step = (r: CityReactor, t: number, people: ReactPerson[], o: { act?: 'walked' | 'stopped' | 'trick'; x?: number; z?: number; fam?: 0 | 1 | 2 | 3; rep?: number } = {}): ReactEvent[] =>
    r.step(t, { people, player: { x: o.x ?? 2, z: o.z ?? -2, yaw: 0 }, act: o.act ?? 'walked', fam: () => o.fam ?? 3, rep: () => o.rep ?? 4 });
  const run = (seed: number, cfg: ReactCfg = CFG): string[] => {
    const r = new CityReactor(seed, cfg), log: string[] = [];
    for (let i = 0; i < 600; i++) for (const e of step(r, i * 0.1, row(6), { fam: 0, rep: 0, act: i % 50 < 25 ? 'walked' : 'trick', x: (i % 40) / 8 })) log.push(`${e.at.toFixed(1)} ${e.key} ${e.kind} ${e.roll.toFixed(6)}`);
    return log;
  };
  it('the same seed and the same walk give the same city; another seed gives another', () => {
    const a = run(13);
    expect(a.length).toBeGreaterThan(3);
    expect(run(13)).toEqual(a);
    expect(run(14)).not.toEqual(a);
  });
  it('never more than the cap at once, however many are near and however long you stand there', () => {
    for (const cap of [CITY_PEOPLE_REACT_CAP, CITY_PEOPLE_REACT_CAP_PHONE, 2]) {
      const r = new CityReactor(5, { ...CFG, cap, cooldown: 2 });
      let most = 0, total = 0;
      for (let i = 0; i < 900; i++) { total += step(r, i * 0.1, row(10, 0.6), { act: i % 30 < 10 ? 'trick' : 'walked' }).length; most = Math.max(most, r.active(i * 0.1).length); }
      expect(most).toBe(cap);
      expect(total).toBeGreaterThan(cap);
    }
    const none = new CityReactor(5, { ...CFG, cap: 0 });
    expect(step(none, 0, row(10))).toEqual([]);
  });
  it('the cap holds with everyone walked into at once (a step aside is not an exception)', () => {
    const r = new CityReactor(5, { ...CFG, cap: 1 });
    const crowd = Array.from({ length: 5 }, (_, i) => person(`q${i}`, 0.1 * i, 0));
    let most = 0;
    for (let i = 0; i < 200; i++) { step(r, i * 0.1, crowd, { x: 0.2, z: 0.1 }); most = Math.max(most, r.active(i * 0.1).length); }
    expect(most).toBe(1);
  });
  it('one person reacts, then carries on for the cooldown', () => {
    const r = new CityReactor(5, CFG), one = [person('a', 2, 0)];
    const times: number[] = [];
    for (let i = 0; i < 1200; i++) for (const e of step(r, i * 0.1, one)) times.push(e.at);
    expect(times.length).toBeGreaterThan(1);
    for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(REACT_SECONDS.glance + CITY_PEOPLE_REACT_COOLDOWN_S - 1e-6);
  });
  it('one line at a time: a second hello inside the gap is the turn alone', () => {
    const r = new CityReactor(5, { ...CFG, cap: 6 }), two = [person('a', 1.6, 0), person('b', 2.4, 0)];
    const kinds: string[] = [];
    for (let i = 0; i < 60; i++) for (const e of r.step(i * 0.1, { people: two, player: { x: 2, z: -2, yaw: 0 }, act: 'greeted', fam: () => 0, rep: () => 0 })) kinds.push(`${e.key}:${e.kind}`);
    expect(kinds).toEqual(['a:greet', 'b:wave']);
    expect(LINE_GAP_S).toBeGreaterThan(0);
  });
  it('who is on a seat: the named people take a stand\'s first seats, the same every load', () => {
    const st = LIFE_STANDS.find((s) => s.id === 'courts.side')!;
    const seats: SeatLike[] = standSeats(st, 6, false).map((s, i) => ({ stand: st.id, i, pos: s.pos, yaw: s.yaw, posture: s.posture }));
    const evening = peopleOfSeats(seats, 'evening');
    expect(evening.map((p) => p.id)).toEqual(['cass', 'ty', 'pilot', 'zo', 'stack', null]);
    expect(evening[5].key).toBe('courts.side#5');
    expect(evening.every((p) => p.door === 'com.courts')).toBe(true);
    expect(peopleOfSeats(seats, 'evening')).toEqual(evening);
    // a court regular is nobody in particular: unnamed, and not someone who remembers
    expect(peopleOfSeats(seats, 'midday').every((p) => p.id === null)).toBe(true);
    for (const id of MEMORY_PEOPLE) expect(NPC_SCHEDULES.find((n) => n.id === id)?.name).not.toBe('a court regular');
  });
  it('the player: running, stopping, a jump held a moment, a game held longer and only at its court', () => {
    const w = new PlayerWatch();
    expect(w.step(0.1, RUN_MPS, true).act).toBe('ran');
    expect(w.step(0.1, 3, true).act).toBe('walked');
    let a = w.step(0.1, 0, true);
    for (let t = 0; t < STOP_DWELL_S; t += 0.1) a = w.step(0.1, 0, true);
    expect(a.act).toBe('stopped');
    for (let t = 0; t <= TRICK_AIR_S; t += 0.1) a = w.step(0.1, 3, false);
    expect(a.act).toBe('trick');
    expect(w.step(1, 3, true).act).toBe('trick');
    expect(w.step(3, 3, true).act).toBe('walked');
    w.note('sport', undefined, 'com.courts');
    expect(w.step(SPORT_HOLD_S - 1, 3, true)).toEqual({ act: 'sport', door: 'com.courts' });
    expect(w.step(2, 3, true).act).toBe('walked');
    expect([sawOf('sport', false), sawOf('trick', true), sawOf('walked', true), sawOf('greeted', false), sawOf('ran', false), sawOf('stopped', false)]).toEqual(['game', 'jump', 'ride', 'hello', 'run', 'visit']);
  });
});

describe('quality pass 13: reputation is handed in, never imported', () => {
  it('no file of this pass imports lib/reputation', () => {
    for (const f of ['cityReact.ts', 'cityReactView.ts', 'cityMemory.ts', 'cityReactLines.ts']) expect(readFileSync(`lib/adventure/city/${f}`, 'utf8')).not.toMatch(/from ['"][^'"]*reputation/);
  });
  it('absent it is neutral; a source is clamped to the five steps; a broken one reads as neutral', () => {
    expect(cityReputationStep('com.courts')).toBe(REP_NEUTRAL);
    setCityReputation({ stepAt: (p) => (p === 'com.courts' ? 3 : 1) });
    expect([cityReputationStep('com.courts'), cityReputationStep(null)]).toEqual([3, 1]);
    setCityReputation(null);
    expect(cityReputationStep('com.courts')).toBe(REP_NEUTRAL);
    expect(cityReputationStep(null, { stepAt: () => 99 })).toBe(REP_MAX);
    expect(cityReputationStep(null, { stepAt: () => -3 })).toBe(0);
    expect(cityReputationStep(null, { stepAt: () => NaN })).toBe(REP_NEUTRAL);
    expect(cityReputationStep(null, { stepAt: () => { throw new Error('x'); } })).toBe(REP_NEUTRAL);
  });
});

describe('quality pass 13: memory on this device', () => {
  it('tier thresholds: stranger, familiar face, knows you, friend', () => {
    expect(MEMORY_TIER_DAYS).toEqual([1, 3, 7]);
    expect([0, 1, 2, 3, 6, 7, 500].map(tierOfDays)).toEqual([0, 1, 1, 2, 2, 3, 3]);
  });
  it('round-trips through a storage, a simulated reload included', () => {
    const store = new FakeStore();
    const first = openCityMemory(true, store);
    expect(first.tierAtLoad('unclejune')).toBe(0);
    first.note('unclejune', 100, 'visit');
    first.note('unclejune', 100, 'jump');    // the same day, a bigger thing: remembered, not a second day
    first.note('unclejune', 100, 'run');     // the same day, a smaller thing: nothing written
    expect(store.sets).toBe(2);
    expect(first.now('unclejune')).toEqual({ met: 1, day: 100, saw: 'jump' });
    expect(first.tierAtLoad('unclejune')).toBe(0);   // this visit: still who they knew when the city loaded
    // reload
    const second = openCityMemory(true, store);
    expect(second.seenAtLoad('unclejune')).toEqual({ met: 1, day: 100, saw: 'jump' });
    expect(second.tierAtLoad('unclejune')).toBe(1);
    second.note('unclejune', 101, 'game'); second.note('unclejune', 102, 'visit');
    expect(openCityMemory(true, store).tierAtLoad('unclejune')).toBe(2);
    for (let d = 103; d < 107; d++) openCityMemory(true, store).note('unclejune', d, 'visit');
    const friend = openCityMemory(true, store);
    expect(friend.tierAtLoad('unclejune')).toBe(3);
    expect(friend.seenAtLoad('unclejune')).toEqual({ met: 7, day: 106, saw: 'visit' });
    expect(friend.tierAtLoad('velvet')).toBe(0);
    // a clock set back does not rewrite the past; someone unnamed is never stored
    friend.note('unclejune', 50, 'game'); friend.note('courts.side#3', 107, 'game'); friend.note('hooper_a', 107, 'game');
    expect(openCityMemory(true, store).seenAtLoad('unclejune')).toEqual({ met: 7, day: 106, saw: 'visit' });
    expect(Object.keys(JSON.parse(store.data.get(CITY_MEMORY_KEY)!).p)).toEqual(['unclejune']);
    friend.clear();
    expect(store.data.has(CITY_MEMORY_KEY)).toBe(false);
    expect(openCityMemory(true, store).tierAtLoad('unclejune')).toBe(0);
  });
  it('corrupt, another version, oversized or bad rows: a fresh start, never a throw', () => {
    const good = serializeMemory(new Map<string, PersonMemory>([['scoop', { met: 2, day: 9, saw: 'game' }]]));
    expect(parseMemory(good).get('scoop')).toEqual({ met: 2, day: 9, saw: 'game' });
    for (const raw of [null, undefined, '', '{', 'null', '[]', '"x"', '{"v":2,"p":{"scoop":{"met":2,"day":9,"saw":"game"}}}', '{"v":1,"p":[]}', '{"v":1}', good + ' '.repeat(MEMORY_MAX_CHARS)])
      expect(parseMemory(raw).size).toBe(0);
    const rows = parseMemory(JSON.stringify({ v: 1, p: { scoop: { met: 2, day: 9, saw: 'game' }, velvet: { met: -1, day: 9, saw: 'game' }, cass: { met: 1, day: 9, saw: 'a secret' }, ty: { met: 1.5, day: 9, saw: 'run' }, nobody: { met: 1, day: 9, saw: 'run' }, zo: 'x', __proto__: { met: 1, day: 1, saw: 'run' } } }));
    expect([...rows.keys()]).toEqual(['scoop']);
    const store = new FakeStore();
    store.data.set(CITY_MEMORY_KEY, '{not json');
    const m = openCityMemory(true, store);
    expect(m.tierAtLoad('scoop')).toBe(0);
    m.note('scoop', 10, 'visit');
    expect(parseMemory(store.data.get(CITY_MEMORY_KEY)).get('scoop')).toEqual({ met: 1, day: 10, saw: 'visit' });
  });
  it('capped: never more people than there are named, never near the size limit', () => {
    const store = new FakeStore(), m = openCityMemory(true, store);
    for (const id of MEMORY_PEOPLE) m.note(id, 20_000, 'game');
    const raw = store.data.get(CITY_MEMORY_KEY)!;
    expect(MEMORY_PEOPLE.length).toBeLessThanOrEqual(MEMORY_MAX_PEOPLE);
    expect(raw.length).toBeLessThan(MEMORY_MAX_CHARS / 4);
    expect(parseMemory(raw).size).toBe(MEMORY_PEOPLE.length);
    const many = new Map<string, PersonMemory>(Array.from({ length: 100 }, (_, i) => [`x${i}`, { met: 1, day: i, saw: 'visit' as const }]));
    expect(Object.keys(JSON.parse(serializeMemory(many)).p)).toHaveLength(MEMORY_MAX_PEOPLE);
  });
  it('a storage that throws, or none at all (the server): nobody remembers, nothing breaks', () => {
    const angry: MemoryStore = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('full'); }, removeItem: () => { throw new Error('denied'); } };
    const m = openCityMemory(true, angry);
    expect(() => { m.note('scoop', 1, 'visit'); m.clear(); }).not.toThrow();
    expect(m.tierAtLoad('scoop')).toBe(0);
    expect(typeof window).toBe('undefined');   // this suite runs with no window, as the server does
    const ssr = openCityMemory(true);
    expect(() => ssr.note('scoop', 1, 'visit')).not.toThrow();
    expect(ssr.now('scoop')).toEqual({ met: 1, day: 1, saw: 'visit' });
  });
  it('off: NO_MEMORY, and the storage is never read or written', () => {
    const store = new FakeStore();
    const m = openCityMemory(false, store);
    expect(m).toBe(NO_MEMORY);
    m.note('scoop', 1, 'game'); m.clear();
    expect([m.on, m.tierAtLoad('scoop'), m.now('scoop')]).toEqual([false, 0, null]);
    expect([store.gets, store.sets, store.removes]).toEqual([0, 0, 0]);
  });
  it('the day is the player\'s own', () => {
    const d = new Date(2026, 11, 23, 0, 30), e = new Date(2026, 11, 23, 23, 30), f = new Date(2026, 11, 24, 0, 30);
    expect(dayOf(d)).toBe(dayOf(e));
    expect(dayOf(f)).toBe(dayOf(d) + 1);
  });
});

describe('quality pass 13: the line bank', () => {
  it('the line changes with the tier and names the last thing seen', () => {
    expect(greetingLine({ tier: 0, saw: 'jump', daysAgo: 1, rep: 0, roll: 0 })).toBe('Hey there.');   // a stranger remembers nothing
    expect(greetingLine({ tier: 1, saw: 'visit', daysAgo: 0, rep: 0, roll: 0 })).toBe('Back again.');
    expect(greetingLine({ tier: 1, saw: 'jump', daysAgo: 1, rep: 0, roll: 0 })).toBe('Back again. Saw that jump yesterday.');
    expect(greetingLine({ tier: 2, saw: 'game', daysAgo: 0, rep: 0, roll: 0 })).toBe('Hey, good to see you. Good game earlier.');
    expect(greetingLine({ tier: 3, saw: 'ride', daysAgo: 3, rep: 0, roll: 0 })).toBe('My friend. Good to see you. Saw you ride by the other day.');
    expect(greetingLine({ tier: 2, saw: 'game', daysAgo: AWAY_DAYS + 3, rep: 0, roll: 0 })).toBe('Been a while. Good to see you. Good game a while back.');
    expect(greetingLine({ tier: 0, saw: null, daysAgo: null, rep: 3, roll: 0 })).toBe('Hey. I hear good things about your game.');
    expect([0, 1, 2, 6, 7, 40].map(whenOf)).toEqual(['earlier', 'yesterday', 'the other day', 'the other day', 'a while back', 'a while back']);
    const a = { tier: 2 as const, saw: 'jump' as const, daysAgo: 1, rep: 1, roll: 0.42 };
    expect(greetingLine(a)).toBe(greetingLine({ ...a }));
    expect(cheerLine(0.99)).toBe('That was great!');
  });
  it('SWEEP: every line is short, plain and kind (no banned health word, no name, number, link, dare or cold word)', () => {
    const lines = allLines();
    expect(lines.length).toBeGreaterThan(100);
    const cold = /\b(hate|kill|stupid|dumb|ugly|fat|thin|skinny|weak|loser|lose|lost|bad|worse|worst|scared|afraid|police|cops?|wanted|arrest|gun|fight|hurt|pain|injur\w*|sick|heal\w*|doctor|diet|weight|calorie\w*|burn|muscle|buy|pay|money|coins?|free|win|bet|dare|must|should|late|missed|where were you|finally|lazy|kid|boy|girl|old|young|age|home|address|school|name)\b/i;
    for (const l of lines) {
      expect(l.length, l).toBeLessThanOrEqual(72);
      for (const re of BANNED_WORDING) expect(l, l).not.toMatch(new RegExp(re.source, 'i'));
      expect(l, l).not.toMatch(cold);
      expect(l, l).not.toMatch(/[0-9@#/<>{}$%]|https?:|www\./);
      expect(l, l).toMatch(/^[A-Z][A-Za-z ,.']*[.!]$/);
      // nobody's name in a line: the bubble's label carries the speaker, the line never names you or anyone
      for (const n of NPC_SCHEDULES) if (n.name !== 'a court regular') expect(l.toLowerCase(), l).not.toContain(n.name.toLowerCase());
    }
  });
});

describe('quality pass 13: the view on city-c8\'s people', () => {
  const stand = LIFE_STANDS.find((s) => s.id === 'blossom.bench')!;   // Uncle June's bench (morning to evening)
  const side = LIFE_STANDS.find((s) => s.id === 'courts.side')!;
  const fakeLife = (stands = [{ st: side, n: 6 }]): ReactLife & { poses: Array<[string, number, unknown]>; stirs: Array<[string, number, string]> } => {
    const seats: SeatLike[] = stands.flatMap(({ st, n }) => standSeats(st, n, false).map((s, i) => ({ stand: st.id, i, pos: s.pos, yaw: s.yaw, posture: s.posture })));
    const poses: Array<[string, number, unknown]> = [], stirs: Array<[string, number, string]> = [];
    return { poses, stirs, seats: () => seats, poseSeat: (s, i, p) => { poses.push([s, i, p]); }, stirSeat: (s, i, k) => { stirs.push([s, i, k]); }, stats: () => ({ part: 'evening' as const }) };
  };
  const mid = (st: typeof side): { x: number; z: number } => ({ x: (st.a[0] + st.b[0]) / 2, z: (st.a[2] + st.b[2]) / 2 });
  /** A spot `d` metres in front of a stand's middle (the way it faces). */
  const front = (st: typeof side, d: number): { x: number; z: number } => ({ x: mid(st).x + Math.sin(st.yaw) * d, z: mid(st).z + Math.cos(st.yaw) * d });

  it('SWITCHES OFF: nothing mounts, the storage is never touched, the page has no line', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('city.peopleReact', 0);
    const store = new FakeStore(), life = fakeLife();
    const seats = vi.spyOn(life, 'seats');
    expect(mountCityReact(null, { tier: 'desktop', life, player: { pos: { x: 0, z: 0 }, facingYaw: 0 }, store })).toBeNull();
    expect([store.gets, store.sets, store.removes]).toEqual([0, 0, 0]);
    expect(seats).not.toHaveBeenCalled();
    expect(life.poses).toEqual([]);
    expect(cityPeopleUi.getSnapshot()).toBeNull();
    // the mode mounts it in one line, only beside city-c8's people, and the page's line reads only the store
    const mode = readFileSync('lib/babylon/modes/CityMode.ts', 'utf8');
    expect(mode).toMatch(/const react = life \? mountCityReact\(/);
    expect(mode).toMatch(/react\?\.frame\(dt\);/);
    expect(mode).toMatch(/react\?\.dispose\(\);/);
    expect(readFileSync('app/play/city/peopleLine.tsx', 'utf8')).not.toMatch(/<button|onClick|localStorage|fetch\(/);
  });

  it('remember off: people react, the storage is still never touched', () => {
    const store = new FakeStore(), life = fakeLife();
    const p = front(side, 2);
    const v = mountCityReact(null, { tier: 'desktop', life, player: { pos: p, vel: { x: 0, z: 0 }, facingYaw: side.yaw + Math.PI, grounded: true }, cfg: CFG, remember: false, store, arrived: null, riding: () => false })!;
    for (let i = 0; i < 120; i++) v.frame(1 / 30);
    expect(v.stats().active.length).toBeGreaterThan(0);
    expect(v.stats().remembers).toBe(false);
    expect([store.gets, store.sets, store.removes]).toEqual([0, 0, 0]);
    v.dispose();
  });

  it('a first visit, then a reload: the same person says something else, about what they saw', () => {
    const store = new FakeStore();
    const visit = (date: Date, o: { jump?: boolean } = {}): string[] => {
      const life = fakeLife([{ st: stand, n: 1 }]);   // Uncle June alone on the bench
      const at = front(stand, 2);
      const player = { pos: { ...at }, vel: { x: 0, z: 0 }, facingYaw: stand.yaw + Math.PI, grounded: true };
      const v = mountCityReact(null, { tier: 'desktop', life, player, cfg: { ...CFG, cooldown: 2 }, remember: true, store, today: () => date, arrived: null, riding: () => false, seed: 3, reputation: { stepAt: () => 1 } })!;   // Seen around: a jump gets a look or a clap, never nothing
      const said: string[] = [];
      for (let i = 0; i < 600; i++) {
        if (o.jump) player.grounded = !(i > 188 && i < 215);   // in the air as the first hello's cooldown ends
        v.frame(1 / 30);
        const l = v.stats().line;
        if (l && said[said.length - 1] !== l) said.push(l);
      }
      expect(cityPeopleUi.getSnapshot() === null || cityPeopleUi.getSnapshot()!.who === 'Uncle June').toBe(true);
      v.dispose();
      expect(cityPeopleUi.getSnapshot()).toBeNull();
      return said;
    };
    const day1 = visit(new Date(2026, 11, 23, 12), { jump: true });
    expect(day1[0]).toMatch(/^Uncle June: (Hey there\.|Hi\. Nice to meet you\.|Hello\. Good to see a new face\.)$/);
    expect(day1.join(' ')).not.toMatch(/back|again/i);                       // a stranger all visit long, however often they speak
    expect(parseMemory(store.data.get(CITY_MEMORY_KEY)).get('unclejune')).toEqual({ met: 1, day: dayOf(new Date(2026, 11, 23, 12)), saw: 'jump' });
    const day2 = visit(new Date(2026, 11, 24, 12));
    expect(day2[0]).toMatch(/^Uncle June: (Back again\.|Hey, you are back\.|Good to see you again\.) (Saw that jump|Nice jump) yesterday\.$/);
    expect(parseMemory(store.data.get(CITY_MEMORY_KEY)).get('unclejune')?.met).toBe(2);
    // and with the storage wiped (another device), a stranger again
    store.data.clear();
    expect(visit(new Date(2026, 11, 25, 12))[0]).not.toMatch(/back|again|jump/i);
  });

  it('the view holds the cap, turns people toward you, puts every one back, and a phone gets fewer', () => {
    for (const [tier, cap] of [['desktop', 3], ['mobile', 1]] as const) {
      const life = fakeLife();
      const at = front(side, 1.5);
      const player = { pos: { ...at }, vel: { x: 0, z: 0 }, facingYaw: side.yaw + Math.PI, grounded: true };
      const v = mountCityReact(null, { tier, life, player, cfg: { ...CFG, cap, cooldown: 3 }, remember: false, arrived: 'com.courts', riding: () => false, reputation: { stepAt: (place) => (place === 'com.courts' ? 2 : 0) } })!;   // a Regular at this court
      let most = 0;
      for (let i = 0; i < 900; i++) { v.frame(1 / 30); most = Math.max(most, v.stats().active.length); }
      expect(most).toBe(cap);
      expect(v.stats().cap).toBe(cap);
      expect(life.stirs.length).toBeGreaterThan(0);   // you came back from a game at this court: someone claps
      expect(life.stirs.every(([, , k]) => k === 'make' || k === 'cheer')).toBe(true);
      const turned = life.poses.filter(([, , p]) => p !== null) as Array<[string, number, { yaw: number; dx: number; dz: number }]>;
      expect(turned.length).toBeGreaterThan(0);
      for (const [, , p] of turned) expect(Math.hypot(p.dx, p.dz)).toBeLessThanOrEqual(ASIDE_M + 1e-6);
      // walk away: everyone eases back and is handed back as laid (null), nobody is left turned
      player.pos.x += 500;
      for (let i = 0; i < 600; i++) v.frame(1 / 30);
      expect(v.stats().posed).toBe(0);
      const lastOf = new Map<string, unknown>();
      for (const [s, i, p] of life.poses) lastOf.set(`${s}#${i}`, p);
      for (const p of lastOf.values()) expect(p).toBeNull();
      v.dispose();
    }
  });

  it('inside a room nobody outside reacts, and dispose puts everyone back', () => {
    const life = fakeLife();
    let inside = false;
    const v = mountCityReact(null, { tier: 'desktop', life, player: { pos: front(side, 1.5), vel: { x: 0, z: 0 }, facingYaw: side.yaw + Math.PI, grounded: true }, cfg: CFG, remember: false, arrived: null, inRoom: () => inside, riding: () => false })!;
    for (let i = 0; i < 90; i++) v.frame(1 / 30);
    expect(v.stats().posed).toBeGreaterThan(0);
    inside = true; v.frame(1 / 30);
    expect(v.stats().posed).toBe(0);
    expect(cityPeopleUi.getSnapshot()).toBeNull();
    inside = false;
    for (let i = 0; i < 300; i++) v.frame(1 / 30);
    life.poses.length = 0;
    v.dispose();
    for (const [, , p] of life.poses) expect(p).toBeNull();
    life.poses.length = 0; v.frame(1); v.dispose();
    expect(life.poses).toEqual([]);
  });

  it('poses: a glance is a part turn, a wave a full one inside the limit, a seated person barely turns, only a standing one steps aside', () => {
    const home = { x: 0, z: 0, yaw: 0 }, right = { x: 5, z: 0 }, behind = { x: 0, z: -5 };
    const wave = poseTarget('wave', 'standing', home, right), glance = poseTarget('glance', 'standing', home, right);
    expect(wave.dyaw).toBeCloseTo(Math.PI / 2, 5);
    expect(glance.dyaw).toBeGreaterThan(0); expect(glance.dyaw).toBeLessThan(wave.dyaw);
    expect(Math.abs(poseTarget('wave', 'standing', home, behind).dyaw)).toBeCloseTo(MAX_TURN_RAD.standing, 5);
    expect(poseTarget('wave', 'seated', home, right).dyaw).toBeCloseTo(MAX_TURN_RAD.seated, 5);
    expect([wave.dx, wave.dz]).toEqual([0, 0]);
    const aside = poseTarget('aside', 'standing', home, { x: 0.3, z: 0 });
    expect(aside.dx).toBeCloseTo(-ASIDE_M, 5); expect(aside.dz).toBeCloseTo(0, 5);   // away from you
    expect(Math.hypot(poseTarget('aside', 'standing', home, { x: 0, z: 0 }).dx, poseTarget('aside', 'standing', home, { x: 0, z: 0 }).dz)).toBeCloseTo(ASIDE_M, 5);
    expect(poseTarget('aside', 'seated', home, { x: 0.3, z: 0 })).toMatchObject({ dx: 0, dz: 0 });
    expect(poseTarget('none', 'standing', home, right)).toEqual({ dyaw: 0, dx: 0, dz: 0 });
    // the crowd has no wave clip: only a cheer plays one
    expect([clipOf('wave', true), clipOf('greet', true), clipOf('glance', true), clipOf('aside', true)]).toEqual([null, null, null, null]);
    expect(clipOf('cheer', false)).toEqual({ kind: 'make', strength: 0.5 });
    expect(clipOf('cheer', true)).toEqual({ kind: 'cheer', strength: 0.5 });
  });

  it('the crowd can pose and stir ONE person, and city-c8\'s view hands that through', () => {
    const stands = readFileSync('lib/babylon/visual/crowd/crowdStands.ts', 'utf8');
    expect(stands).toMatch(/reactSeat\(seat: number, kind: ReactionKind, strength = 1\): void \{/);
    expect(stands).toMatch(/poseSeat\(seat: number, pose: \{ yaw: number; dx\?: number; dz\?: number \} \| null\): void \{/);
    const view = readFileSync('lib/adventure/city/cityLifeView.ts', 'utf8');
    expect(view).toMatch(/c\.crowd\.poseSeat\(k, pose\)/);
    expect(view).toMatch(/c\.crowd\.reactSeat\(k, kind, strength\)/);
  });
});

describe('quality pass 13: the crowd director can ask ONE fan', () => {
  it('reactOne starts one fan at once, leaves the others and the stagger count alone, and never the finish', async () => {
    const { CrowdDirector } = await import('@/lib/babylon/visual/crowd/crowdReact');
    const seats = Array.from({ length: 6 }, (_, i) => ({ home: 'standing' as const, along: i / 5 }));
    const d = new CrowdDirector(seats), twin = new CrowdDirector(seats);
    expect(d.reactOne(2, 'make', 0.5, 1, false)).toBe(true);
    expect(d.reactOne(2, 'make', 0.5, 1, false)).toBe(false);   // busy at the same rank: carries on
    expect(d.reactOne(99, 'make', 0.5, 1, false)).toBe(false);
    expect(d.reactOne(1, 'finish', 1, 1, false)).toBe(false);
    expect(d.tick(1).map((c) => [c.fan, c.clip])).toEqual([[2, 'stand_clap']]);
    expect([0, 1, 3, 4, 5].map((i) => d.clipOf(i))).toEqual(Array(5).fill('stand_idle'));
    // the crowd's own next reaction picks the same fans it would have without the one ask (fan 2 aside: it is busy)
    d.tick(50); twin.tick(50);
    d.react('dunk', 1, 60, false); twin.react('dunk', 1, 60, false);
    d.tick(61); twin.tick(61);
    expect([0, 1, 2, 3, 4, 5].map((i) => d.clipOf(i))).toEqual([0, 1, 2, 3, 4, 5].map((i) => twin.clipOf(i)));
    expect(d.done).toBe(false);
  });
});
