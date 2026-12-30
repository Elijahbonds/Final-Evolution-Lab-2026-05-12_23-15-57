// quality pass 21 (audit Phase 14): the solo tournament, its device copy, the switches and the source of the pass. Headless:
// nothing here was seen or played. These pin: the field is the mode's own cast, a tournament is rebuilt from the player's results
// alone, a run counts once and only when the server accepted it, the device copy is versioned, capped and safe to corrupt, the
// switches ship 0 and touch nothing, and no file of the pass can reach another person, a server or a payout.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MODE_CAST } from '@/lib/babylon/core/athleteRoster';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import { HYPE_EVENTS } from '@/lib/hype';
import { BANNED_WORDING } from '@/lib/mirror-loop/wording';
import { eventInfo, eventToday, soloVenue } from './cast';
import {
  TOURNEY_HOME_HREF, TOURNEY_OFFERS_SHOWN, TOURNEY_OPEN_DAYS, enterTournament, leaveTournament, recordTournamentRun, tournamentBoard, type TourneyRun,
} from './index';
import { GAME_WORDS, TOURNEY_COPY, allTournamentLines, ordinal, roundHeading, roundName } from './lines';
import { formatById, problems, standings } from './model';
import {
  TOURNEY_KEY, TOURNEY_MAX_CHARS, TOURNEY_PAST_MAX, TOURNEY_SEEN_MAX, TOURNEY_VERSION, cleanSaved, emptySaved, readTourney, subscribeTourney, writeTourney, type TourneyStorage,
} from './progress';
import {
  EVENT_TOURNAMENTS, SOLO_DEFS, SOLO_RESULTS_MAX, VENUE_BRACKETS, YOU, castName, roundViews, soloDefByKey, soloNext, soloPlayed, soloRank, soloTournament, tableRows, type SoloResult,
} from './solo';
import { TOURNEY_REPUTATION, TOURNEY_SOLO, tournamentReputationOn, tournamentsOn } from './switches';

const ROOT = join(__dirname, '..', '..');
const MS = 86_400_000;
/** A plain day, and a day the Commons Cup falls on (day 2, then every 14). */
const D = 20_800;
const CUP_DAY = 20_806;
const at = (day: number) => () => day * MS + 1000;

class SpyStore implements TourneyStorage {
  data = new Map<string, string>(); gets = 0; sets = 0;
  getItem(k: string): string | null { this.gets++; return this.data.get(k) ?? null; }
  setItem(k: string, v: string): void { this.sets++; this.data.set(k, v); }
}
function switchesOn(...ids: string[]): void {
  resetFeelForTests(); setFeelUser(true); setFeelSession(null);
  if (!ids.includes('rep.reputation')) setFeelOverride('rep.reputation', 0);   // it ships 1 since 2026-12-30: here it is on only when named
  for (const id of ids) setFeelOverride(id, 1);
}
afterEach(() => resetFeelForTests());

const WIN: SoloResult = { won: true, score: 11, opp: 7 };
const LOSS: SoloResult = { won: false, score: 5, opp: 11 };
const def = (key: string) => soloDefByKey(key)!;
let runNo = 0;
const run = (mode: string, won = true, extra: Partial<TourneyRun> = {}): TourneyRun => ({ mode, accepted: true, sessionId: `sess_${++runNo}`, won, score: won ? 11 : 4, opponentScore: won ? 6 : 11, ...extra });

describe('the fields', () => {
  it('one bracket per city rival, and one tournament per big game on the hype calendar', () => {
    expect(VENUE_BRACKETS.map((d) => d.key)).toEqual(['ace', 'mako', 'lux', 'quill', 'grit', 'nyx', 'halo', 'dash'].map((h) => `venue:${h}`));
    expect(EVENT_TOURNAMENTS.map((d) => d.key)).toEqual(HYPE_EVENTS.map((e) => e.id));
    expect(new Set(SOLO_DEFS.map((d) => d.key)).size).toBe(SOLO_DEFS.length);
    // every kind of format is played somewhere
    expect(new Set(SOLO_DEFS.map((d) => formatById(d.format)!.kind))).toEqual(new Set(['single', 'roundRobin', 'ladder']));
  });
  it('every name in a draw is in the cast its mode already draws from, the host first; nobody is the player', () => {
    for (const d of SOLO_DEFS) {
      const v = soloVenue(d.host)!;
      expect(v, d.key).toBeTruthy();
      expect(d.field[0]).toBe(d.host);
      expect(new Set(d.field).size).toBe(d.field.length);
      for (const id of d.field) { expect(MODE_CAST[v.castMode], `${d.key} ${id}`).toContain(id); expect(id).not.toBe(YOU); }
      const f = formatById(d.format)!;
      expect(d.field.length + 1).toBeGreaterThanOrEqual(f.min); expect(d.field.length + 1).toBeLessThanOrEqual(f.max);
      expect(GAME_WORDS[d.host]).toBeTruthy();
      expect(v.href.startsWith('/play/')).toBe(true); expect(v.venue.length).toBeGreaterThan(0);
    }
    expect(MODE_CAST[YOU]).toBeUndefined();
  });
  it('a big game is played at its own venue, in its own game', () => {
    for (const d of EVENT_TOURNAMENTS) {
      const e = eventInfo(d.key)!, v = soloVenue(d.host)!;
      expect(e.place).toBe(v.place); expect(e.href).toBe(v.href);
    }
    expect(soloVenue('nobody')).toBeNull(); expect(eventInfo('nope')).toBeNull();
    expect(castName('mako')).toBe('Mako');
  });
});

describe('a solo tournament is rebuilt from the player results alone', () => {
  it('every one starts sound with the player as the last seed and a game to play', () => {
    for (const d of SOLO_DEFS) {
      const t = soloTournament(d, D)!;
      expect(problems(t), d.key).toEqual([]);
      expect(t.entrants.at(-1)).toMatchObject({ id: YOU, name: 'You', seed: d.field.length + 1 });
      expect(t.done).toBe(false);
      expect(soloNext(t), d.key).toBeTruthy();
      // nothing is waiting on anyone but the player
      expect(t.matches.filter((m) => m.winner === null && m.a && m.b && m.a !== YOU && m.b !== YOU && (t.kind !== 'single')).length, d.key).toBe(0);
    }
  });
  it('winning every game wins every tournament; the table says first', () => {
    for (const d of SOLO_DEFS) {
      const t = soloTournament(d, D, Array.from({ length: SOLO_RESULTS_MAX }, () => WIN))!;
      expect(t.done, d.key).toBe(true); expect(t.champion, d.key).toBe(YOU);
      expect(soloRank(t)).toEqual({ rank: 1, of: d.field.length + 1 });
      expect(problems(t)).toEqual([]);
      expect(soloPlayed(t)).toBeGreaterThanOrEqual(2);
    }
  });
  it('a knockout loss is the end: the rest is played out by the city, with a city champion', () => {
    const t = soloTournament(def('commons-cup'), D, [LOSS])!;
    expect(t.done).toBe(true); expect(t.champion).not.toBe(YOU); expect(t.champion).toBeTruthy();
    expect(soloNext(t)).toBeNull(); expect(soloRank(t).rank).toBeGreaterThan(4);
    expect(problems(t)).toEqual([]);
    // a later result that no longer fits is ignored
    expect(JSON.stringify(soloTournament(def('commons-cup'), D, [LOSS, WIN, WIN]))).toBe(JSON.stringify(t));
  });
  it('a table and a ladder go on after a loss', () => {
    const table = soloTournament(def('blossom-showcase'), D, [LOSS])!;
    expect(table.done).toBe(false); expect(soloNext(table)).toBeTruthy();
    const all = soloTournament(def('blossom-showcase'), D, [LOSS, WIN, WIN, WIN])!;
    expect(all.done).toBe(true); expect(standings(all).find((r) => r.id === YOU)).toMatchObject({ wins: 3, losses: 1, played: 4 });
    const ladder = soloTournament(def('floodlight-opener'), D, [LOSS, WIN])!;
    expect(ladder.done).toBe(false); expect(problems(ladder)).toEqual([]);
  });
  it('the same tournament, day and results always give the same draw; another day can give another', () => {
    for (const d of SOLO_DEFS) expect(JSON.stringify(soloTournament(d, D, [WIN, LOSS]))).toBe(JSON.stringify(soloTournament(d, D, [WIN, LOSS])));
    const champs = new Set(Array.from({ length: 30 }, (_, i) => soloTournament(def('commons-cup'), D + i, [LOSS])!.champion));
    expect(champs.size).toBeGreaterThan(1);
  });
  it('a score that does not fit the result keeps the result and drops the score; a result with no opponent score has none', () => {
    const odd = soloTournament(def('venue:ace'), D, [{ won: true, score: 2, opp: 9 }])!;
    const mine = odd.matches.find((m) => (m.a === YOU || m.b === YOU) && m.round === 0)!;
    expect(mine).toMatchObject({ winner: YOU, score: null, how: 'played' });
    const bare = soloTournament(def('venue:ace'), D, [{ won: false, score: 3, opp: null }])!;
    expect(bare.matches.find((m) => (m.a === YOU || m.b === YOU) && m.round === 0)).toMatchObject({ score: null, how: 'played' });
  });
  it('the Ring Hall Open has seven names in eight places: the top seed sits out the first round', () => {
    const t = soloTournament(def('ringhall-open'), D)!;
    expect(t.matches.filter((m) => m.how === 'bye').map((m) => m.winner)).toEqual(['grit']);
  });
  it('leaving forfeits the games not played and the rest is played out', () => {
    for (const d of SOLO_DEFS) {
      const t = soloTournament(d, D, [WIN], true)!;
      expect(t.done, d.key).toBe(true); expect(t.champion).not.toBe(YOU); expect(t.withdrawn).toEqual([YOU]);
      expect(problems(t), d.key).toEqual([]);
    }
  });
  it('the views: rounds with two sides a game, the player next game marked, and a table with a row each', () => {
    const t = soloTournament(def('commons-cup'), D)!;
    const rounds = roundViews(t);
    expect(rounds.map((r) => r.matches.length)).toEqual([4, 2, 1]);
    const yours = rounds.flatMap((r) => r.matches).filter((m) => m.state === 'yours');
    expect(yours.length).toBe(1); expect(yours[0].a.you || yours[0].b.you).toBe(true);
    expect(rounds[0].matches.filter((m) => m.state === 'done').length).toBe(3);
    expect(rounds[2].matches[0].state).toBe('waiting');
    expect(tableRows(t).length).toBe(8); expect(tableRows(t).filter((r) => r.you).length).toBe(1);
    const won = roundViews(soloTournament(def('commons-cup'), D, [WIN])!)[0].matches.find((m) => m.a.you || m.b.you)!;
    expect([won.a, won.b].find((s) => s.you)).toMatchObject({ state: 'won', points: 11 });
  });
});

describe('the device copy', () => {
  it('writes one versioned key and reads back only what fits', () => {
    const st = new SpyStore();
    expect(writeTourney({ active: { key: 'venue:ace', day: D, results: [WIN], left: false }, past: [{ key: 'commons-cup', day: D - 3, rank: 2, of: 8 }], seen: ['abc123'] }, st)).toBe(true);
    expect([...st.data.keys()]).toEqual([TOURNEY_KEY]);
    expect(JSON.parse(st.data.get(TOURNEY_KEY)!).v).toBe(TOURNEY_VERSION);
    expect(readTourney(st)).toEqual({ active: { key: 'venue:ace', day: D, results: [WIN], left: false }, past: [{ key: 'commons-cup', day: D - 3, rank: 2, of: 8 }], seen: ['abc123'] });
  });
  it('anything corrupt, of another version or of the wrong shape is a fresh start', () => {
    for (const raw of ['', 'not json', '[]', 'null', '42', '{"v":2,"active":{"key":"venue:ace","day":1}}', '{"v":1,"active":"x","past":7,"seen":{}}', `{"v":1,"pad":"${'x'.repeat(TOURNEY_MAX_CHARS)}"}`]) {
      const st = new SpyStore(); st.data.set(TOURNEY_KEY, raw);
      expect(readTourney(st), raw.slice(0, 30)).toEqual(emptySaved());
    }
    const throwing: TourneyStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('full'); } };
    expect(readTourney(throwing)).toEqual(emptySaved()); expect(writeTourney(emptySaved(), throwing)).toBe(false);
  });
  it('free text cannot get in or out: an unknown tournament, a bad day, a bad result and unknown fields are dropped', () => {
    const c = cleanSaved({
      v: 1, note: 'hello there', active: { key: 'my own cup', day: D, results: [] },
      past: [{ key: 'commons-cup', day: D, rank: 9, of: 8 }, { key: 'commons-cup', day: -1, rank: 1, of: 8 }, { key: 'nope', day: D, rank: 1, of: 4 }, { key: 'venue:ace', day: D, rank: 1, of: 4, name: 'typed' }],
      seen: ['ok1', 'has space', 'UPPER', 'x'.repeat(40), 7],
    });
    expect(c).toEqual({ active: null, past: [{ key: 'venue:ace', day: D, rank: 1, of: 4 }], seen: ['ok1'] });
    const a = cleanSaved({ v: 1, active: { key: 'venue:ace', day: D + 0.7, left: 'yes', name: 'typed', results: [{ won: true, score: 11, opp: 7, note: 'x' }, { won: 'yes', score: 1 }, { won: false, score: -3 }, { won: false, score: 4.9 }] } }).active!;
    expect(a).toEqual({ key: 'venue:ace', day: D, left: false, results: [{ won: true, score: 11, opp: 7 }, { won: false, score: 4, opp: null }] });
  });
  it('is capped: results, finished tournaments and run marks, the newest kept, and never over the size limit', () => {
    const many = cleanSaved({
      v: 1, active: { key: 'venue:ace', day: D, results: Array.from({ length: 50 }, () => WIN) },
      past: Array.from({ length: 40 }, (_, i) => ({ key: 'venue:ace', day: i, rank: 1, of: 4 })), seen: Array.from({ length: 200 }, (_, i) => `m${i}`),
    });
    expect(many.active!.results.length).toBe(SOLO_RESULTS_MAX);
    expect(many.past.length).toBe(TOURNEY_PAST_MAX); expect(many.past.at(-1)!.day).toBe(39);
    expect(many.seen.length).toBe(TOURNEY_SEEN_MAX); expect(many.seen.at(-1)).toBe('m199');
    const st = new SpyStore();
    expect(writeTourney({ active: { key: 'venue:ace', day: D, results: Array.from({ length: 50 }, () => ({ won: true, score: 9999, opp: 9999 })) }, past: many.past, seen: Array.from({ length: 200 }, (_, i) => `mmmmmmmmmmmm${i}`) } as never, st)).toBe(true);
    expect(st.data.get(TOURNEY_KEY)!.length).toBeLessThanOrEqual(TOURNEY_MAX_CHARS);
  });
  it('tells a listener when something is kept, and stops when asked', () => {
    let heard = 0; const stop = subscribeTourney(() => { heard++; });
    writeTourney(emptySaved(), new SpyStore()); expect(heard).toBe(1);
    stop(); writeTourney(emptySaved(), new SpyStore()); expect(heard).toBe(1);
  });
  it('is safe on the server: no window, no store, no throw', () => {
    expect(typeof window).toBe('undefined');
    expect(readTourney()).toEqual(emptySaved()); expect(writeTourney(emptySaved())).toBe(false);
    switchesOn('tourney.solo');
    expect(tournamentBoard({ now: at(D) })!.active).toBeNull();
    expect(enterTournament('venue:ace', { now: at(D) })).toBe(false);
    expect(recordTournamentRun(run('hoops1v1'), { now: at(D) })).toBeNull();
  });
});

describe('the switches', () => {
  it('ship 0, and the reputation credit needs the solo tournament', () => {
    expect([TOURNEY_SOLO, TOURNEY_REPUTATION]).toEqual([0, 0]);
    expect([tournamentsOn(), tournamentReputationOn()]).toEqual([false, false]);
    switchesOn('tourney.reputation'); expect([tournamentsOn(), tournamentReputationOn()]).toEqual([false, false]);
    switchesOn('tourney.solo'); expect([tournamentsOn(), tournamentReputationOn()]).toEqual([true, false]);
    switchesOn('tourney.solo', 'tourney.reputation'); expect([tournamentsOn(), tournamentReputationOn()]).toEqual([true, true]);
  });
  it('the two rows are in the panel, in their group, with no quote mark in a label or hint', () => {
    const rows = FEEL_KNOBS.filter((k) => k.group === 'Tournaments · quality pass 21');
    expect(rows.map((k) => k.id)).toEqual(['tourney.solo', 'tourney.reputation']);
    for (const k of rows) { expect(k.def).toBe(0); expect([k.min, k.max, k.step]).toEqual([0, 1, 1]); expect(`${k.label}${k.hint ?? ''}`).not.toMatch(/['"`’‘“”]/); }
  });
  it('with everything off: no board, nothing entered, nothing counted, and no store is read or written', () => {
    const st = new SpyStore(), rep = new SpyStore();
    st.data.set(TOURNEY_KEY, JSON.stringify({ v: 1, active: { key: 'venue:ace', day: D, results: [], left: false }, past: [], seen: [] }));
    const o = { store: st, now: at(D), rep: { store: rep, now: at(D) } };
    expect(tournamentBoard(o)).toBeNull();
    expect(enterTournament('venue:mako', o)).toBe(false);
    expect(leaveTournament(o)).toBe(false);
    expect(recordTournamentRun(run('hoops1v1'), o)).toBeNull();
    expect([st.gets, st.sets, rep.gets, rep.sets]).toEqual([0, 0, 0, 0]);
  });
});

describe('a tournament on a device', () => {
  const setup = (day = D) => { const st = new SpyStore(), rep = new SpyStore(); return { st, rep, o: { store: st, now: at(day), rep: { store: rep, now: at(day) } } }; };

  it('offers a few venue brackets, turning with the day; with hype off there is never a big game', () => {
    switchesOn('tourney.solo');
    const { o, rep } = setup();
    const b = tournamentBoard(o)!;
    expect(b.active).toBeNull(); expect(b.past).toEqual([]);
    expect(b.offers.length).toBe(TOURNEY_OFFERS_SHOWN);
    expect(b.offers.every((x) => !x.event && x.kind === 'single' && x.field === 4 && x.href.startsWith('/play/'))).toBe(true);
    expect(new Set(b.offers.map((x) => x.name)).size).toBe(TOURNEY_OFFERS_SHOWN);
    expect(tournamentBoard(setup(D + 1).o)!.offers[0].key).not.toBe(b.offers[0].key);
    // the Commons Cup day, hype off: still only venue brackets, and the reputation store is not looked at
    expect(tournamentBoard(setup(CUP_DAY).o)!.offers.some((x) => x.event)).toBe(false);
    expect(eventToday('com.courts', { now: at(CUP_DAY) })).toBeNull();
    expect([rep.gets, rep.sets]).toEqual([0, 0]);
  });
  it('on a big game day at its venue the tournament IS that event (hype on); the venue other game keeps its own bracket', () => {
    switchesOn('tourney.solo', 'rep.reputation', 'rep.hype');
    const { o } = setup(CUP_DAY);
    expect(eventToday('com.courts', o.rep)).toBe('commons-cup');
    const b = tournamentBoard(o)!;
    expect(b.offers[0]).toMatchObject({ key: 'commons-cup', name: 'The Commons Cup', event: true, kind: 'single', field: 8, href: '/play/threevthree', venue: 'The Commons Courts' });
    expect(b.offers.filter((x) => x.event).length).toBe(1);
    expect(enterTournament('venue:mako', o)).toBe(false);      // the 3v3 bracket there is the cup today
    expect(enterTournament('venue:ace', o)).toBe(true);        // the 1v1 bracket at the same place is still its own
    // the day after, the cup is not on
    switchesOn('tourney.solo', 'rep.reputation', 'rep.hype');
    expect(enterTournament('commons-cup', setup(CUP_DAY + 1).o)).toBe(false);
    expect(enterTournament('commons-cup', setup(CUP_DAY).o)).toBe(true);
  });
  it('enter, play the real game, and the bracket moves: a run counts once, only in that game, only when accepted', () => {
    switchesOn('tourney.solo');
    const { o, st, rep } = setup();
    expect(enterTournament('not a tournament', o)).toBe(false);
    expect(enterTournament('venue:ace', o)).toBe(true);
    expect(enterTournament('venue:grit', o)).toBe(false);      // one at a time
    let b = tournamentBoard(o)!;
    expect(b.offers).toEqual([]);
    expect(b.active).toMatchObject({ key: 'venue:ace', name: 'Commons Courts 1v1 Bracket', kind: 'single', done: false, of: 4 });
    expect(b.active!.next).toMatchObject({ opponentName: 'Ace', round: 'the semi-finals', href: '/play/onevone', label: 'Play at The Commons Courts' });

    const before = st.data.get(TOURNEY_KEY);
    expect(recordTournamentRun(run('hoops3v3'), o)).toBeNull();                              // another game
    expect(recordTournamentRun(run('hoops1v1', true, { accepted: false }), o)).toBeNull();   // the server did not accept it
    expect(recordTournamentRun(run('hoops1v1', true, { sessionId: null }), o)).toBeNull();   // no id
    expect(recordTournamentRun(run('hoops1v1', true, { versusPlayer: true }), o)).toBeNull();// a real player
    expect(st.data.get(TOURNEY_KEY)).toBe(before);

    const first = run('hoops1v1');
    const out = recordTournamentRun(first, o)!;
    expect(out).toMatchObject({ tournament: 'Commons Courts 1v1 Bracket', line: 'You got past Ace.', done: false, youWon: false, back: { href: TOURNEY_HOME_HREF } });
    expect(out.after).toMatch(/^Next: (Lux|Volt), the final\.$/);
    expect(out.next).toEqual({ href: '/play/onevone', label: 'Play at The Commons Courts' });
    expect(recordTournamentRun(first, o)).toBeNull();          // the same run again counts nothing
    expect(readTourney(st).active!.results.length).toBe(1);

    const last = recordTournamentRun(run('hoops1v1'), o)!;
    expect(last).toMatchObject({ done: true, youWon: true, next: null, after: 'You won Commons Courts 1v1 Bracket.' });
    b = tournamentBoard(o)!;
    expect(b.active).toMatchObject({ done: true, rank: 1, next: null, ending: 'You won Commons Courts 1v1 Bracket.' });
    expect(b.past).toEqual([{ key: 'venue:ace', day: D, line: 'Commons Courts 1v1 Bracket: you won it' }]);
    expect(b.offers.length).toBe(TOURNEY_OFFERS_SHOWN);        // finished: today offers are back
    expect(recordTournamentRun(run('hoops1v1'), o)).toBeNull();// nothing left to play
    expect(enterTournament('venue:grit', o)).toBe(true);
    expect(readTourney(st).past.length).toBe(1);
    // tourney.reputation is off: reputation was never touched
    expect([rep.gets, rep.sets]).toEqual([0, 0]);
  });
  it('losing a knockout game ends it with a city champion and a place; the run changes nothing but the bracket', () => {
    switchesOn('tourney.solo');
    const { o } = setup();
    enterTournament('venue:grit', o);
    const r = run('karateVersus', false);
    const copy = JSON.stringify(r);
    const out = recordTournamentRun(r, o)!;
    expect(JSON.stringify(r)).toBe(copy);
    expect(out).toMatchObject({ line: 'Grit went through this time.', done: true, youWon: false, next: null });
    expect(out.after).toMatch(/^(Grit|Blaze|Rook) took the title\. You finished (3rd|4th) of 4\.$/);
    expect(tournamentBoard(o)!.past[0].line).toMatch(/^Ring Hall Karate Bracket: (3rd|4th) of 4$/);
  });
  it('leaving: filed once, the bracket played out, and no run counts after', () => {
    switchesOn('tourney.solo');
    const { o, st } = setup();
    expect(leaveTournament(o)).toBe(false);
    enterTournament('venue:dash', o);
    expect(leaveTournament(o)).toBe(true); expect(leaveTournament(o)).toBe(false);
    const b = tournamentBoard(o)!;
    expect(b.active).toMatchObject({ done: true, left: true, next: null });
    expect(b.active!.ending).toMatch(/took the title\. You left this one\.$/);
    expect(readTourney(st).past.length).toBe(1);
    expect(recordTournamentRun(run('soccer'), o)).toBeNull();
  });
  it('an entered tournament lapses after a week, and one from the future is not believed', () => {
    switchesOn('tourney.solo');
    const { st } = setup();
    enterTournament('venue:ace', { store: st, now: at(D) });
    expect(tournamentBoard({ store: st, now: at(D + TOURNEY_OPEN_DAYS) })!.active).toBeTruthy();
    const late = { store: st, now: at(D + TOURNEY_OPEN_DAYS + 1) };
    expect(tournamentBoard(late)!.active).toBeNull(); expect(tournamentBoard(late)!.offers.length).toBe(TOURNEY_OFFERS_SHOWN);
    expect(recordTournamentRun(run('hoops1v1'), late)).toBeNull();
    expect(tournamentBoard({ store: st, now: at(D - 1) })!.active).toBeNull();
    expect(enterTournament('venue:lux', late)).toBe(true);
    expect(readTourney(st).past).toEqual([]);                  // a lapsed one is not filed as a finish
  });
  it('a title counts once at the venue through Reputation, only with tourney.reputation and rep.reputation on', () => {
    const win = (ids: string[]) => {
      switchesOn(...ids);
      const { o, rep } = setup();
      enterTournament('venue:ace', o);
      recordTournamentRun(run('hoops1v1'), o); const end = recordTournamentRun(run('hoops1v1'), o)!;
      expect(end.youWon).toBe(true);
      return rep;
    };
    expect(win(['tourney.solo', 'rep.reputation']).sets).toBe(0);
    expect(win(['tourney.solo', 'tourney.reputation']).sets).toBe(0);            // reputation itself is off
    const rep = win(['tourney.solo', 'tourney.reputation', 'rep.reputation']);
    expect(rep.sets).toBe(1);
    const kept = [...rep.data.values()].join('');
    expect(kept).toContain(`event:tournament:venue:ace@${D}`); expect(kept).toContain('com.courts');
    // a loss credits nothing
    switchesOn('tourney.solo', 'tourney.reputation', 'rep.reputation');
    const lost = setup(); enterTournament('venue:ace', lost.o); recordTournamentRun(run('hoops1v1', false), lost.o);
    expect(lost.rep.sets).toBe(0);
  });
});

describe('the words', () => {
  it('no line names a prize, a fee, a stake or a way to reach someone, and none is long', () => {
    for (const line of allTournamentLines()) {
      for (const re of BANNED_WORDING) expect(new RegExp(re.source, 'i').test(line), line).toBe(false);
      expect(/\b(chat|message|messages|dm|dms|invite|invites|friend request|follow|strangers?|nearby|find players|prize|prizes|reward|rewards|bet|bets|wager|stake|stakes|staked|entry fee|buy|cash|money|xp|coins?|credits?|shards?|kill|killed|dead|die|destroy|crush|enemy|enemies)\b/i.test(line), line).toBe(false);
      expect(line.length, line).toBeLessThanOrEqual(110);
    }
    expect(allTournamentLines().length).toBeGreaterThanOrEqual(40);
  });
  it('rounds are named from the end in a knockout and numbered otherwise; places read 1st, 2nd, 3rd, 11th', () => {
    expect([0, 1, 2, 3].map((i) => roundName('single', 4, i))).toEqual(['the first round', 'the quarter-finals', 'the semi-finals', 'the final']);
    expect(roundHeading('single', 2, 0)).toBe('Semi-finals'); expect(roundName('ladder', 6, 2)).toBe('Round 3'); expect(roundHeading('roundRobin', 5, 0)).toBe('Round 1');
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd']);
    expect(TOURNEY_COPY.venueBracket('The Ring Hall', 'Karate')).toBe('Ring Hall Karate Bracket');
  });
});

describe('the source of the pass: no way to reach a person, no server, no payout, one door to reputation and hype', () => {
  const libDir = join(ROOT, 'lib', 'tournaments'), uiDir = join(ROOT, 'components', 'tournaments');
  const files = [...readdirSync(libDir).map((f) => join(libDir, f)), ...readdirSync(uiDir).map((f) => join(uiDir, f))].filter((p) => /\.tsx?$/.test(p) && !/\.test\.tsx?$/.test(p));
  const name = (p: string) => p.slice(ROOT.length + 1);
  const code = (p: string) => readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\/|(^|[^:])\/\/[^\n]*/g, '$1');
  const imports = (p: string) => [...readFileSync(p, 'utf8').matchAll(/(?:from\s+|import\s*\(\s*|require\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)].map((m) => m[1]);

  it('found the files', () => {
    expect(files.map(name).sort()).toEqual([
      'components/tournaments/bracket.tsx', 'components/tournaments/run-feed.tsx', 'components/tournaments/tournament-card.tsx', 'components/tournaments/when-on.tsx',
      'lib/tournaments/cast.ts', 'lib/tournaments/index.ts', 'lib/tournaments/lines.ts', 'lib/tournaments/model.ts', 'lib/tournaments/progress.ts', 'lib/tournaments/solo.ts', 'lib/tournaments/switches.ts',
    ]);
  });
  it('none makes a network call or names a server route (control: the scanner sees one)', () => {
    const NET = /\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|['"]use server['"]|\/api\/|netd|p_cup|p_start|p_result/;
    expect(NET.test("await fetch('/api/x')")).toBe(true);
    for (const p of files) expect(NET.test(code(p)), name(p)).toBe(false);
  });
  it('none has a place to type or upload: no text box, no file input, no form, no editable element', () => {
    const TYPE = /<input|<textarea|<form|<select|contentEditable|type=["']file["']/i;
    expect(TYPE.test('<input value="x" />')).toBe(true);
    for (const p of files) expect(TYPE.test(code(p)), name(p)).toBe(false);
  });
  it('none imports a server, account, party, group, invite, money, reward or age module; only cast.ts reads lib/reputation and lib/hype', () => {
    const BAD = /(^|\/)(wallet|payments?|payouts?|stripe[\w-]*|economy[\w-]*|credits|ledger|ladder-payouts|session-payout|rewards|shop|store|seller|fees|entitlements|shard-packs|cosmetics|progression|player-level|mastery|season|streak|prq[\w-]*|arena[\w-]*|competition|sessions|db|prisma|auth|api|party|groups|crews|social|net|mp|age|account|profile|coach[\w-]*|mail)(\/|\.ts$|$)/;
    expect(BAD.test('@/lib/party/social/client')).toBe(true); expect(BAD.test('@/lib/arena')).toBe(true); expect(BAD.test('@/lib/wallet/x')).toBe(true);
    for (const p of files) for (const spec of imports(p)) {
      if (spec.startsWith('./')) continue;
      expect(BAD.test(spec.replace(/^@\//, '')), `${name(p)} -> ${spec}`).toBe(false);
      if (/(lib|components)\/(reputation|hype)(\/|$)/.test(spec)) expect(name(p), spec).toBe('lib/tournaments/cast.ts');
    }
  });
  it('the pure core (model, solo, lines) imports only its own folder and reads no clock, storage, switch or random number', () => {
    for (const f of ['model.ts', 'solo.ts', 'lines.ts']) {
      for (const spec of imports(join(libDir, f))) expect(spec.startsWith('./'), `${f} -> ${spec}`).toBe(true);
      expect(/\bDate\.now\b|\bnew Date\b|localStorage|sessionStorage|Math\.random|\bwindow\b|\bfeel\s*\(/.test(code(join(libDir, f))), f).toBe(false);
    }
    expect(imports(join(libDir, 'model.ts'))).toEqual([]); expect(imports(join(libDir, 'lines.ts'))).toEqual([]);
  });
  it('only progress.ts touches storage, and only its one key', () => {
    for (const p of files) expect(/localStorage|sessionStorage|indexedDB|document\.cookie/.test(code(p)), name(p)).toBe(name(p) === 'lib/tournaments/progress.ts');
    expect(TOURNEY_KEY).toBe('fel.tournaments.v1');
  });
  it('every link is a real game route or the card on Train', () => {
    for (const d of SOLO_DEFS) expect(soloVenue(d.host)!.href).toMatch(/^\/play\/[a-z0-9-]+$/);
    expect(TOURNEY_HOME_HREF).toBe('/train#tournaments');
  });
  it('the two mounts are behind the switch: the end card beside the Reputation feed, the card on Train; no route or schema file belongs to the pass', () => {
    const shell = readFileSync(join(ROOT, 'components', 'games', 'game-shell.tsx'), 'utf8');
    expect(shell).toContain('{tournamentsOn() && !arenaRefused && !arenaMatchId && <TournamentRunFeed mode={mode} run={result} recap={recap} />}');
    expect((shell.match(/TournamentRunFeed/g) ?? []).length).toBe(2);
    const train = readFileSync(join(ROOT, 'app', 'train', 'page.tsx'), 'utf8');
    expect((train.match(/<TournamentCard \/>/g) ?? []).length).toBe(1);
    expect(code(join(uiDir, 'tournament-card.tsx'))).toMatch(/if \(!on \|\| !board\) return null;/);
    const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.name === 'node_modules' || e.name.startsWith('.') ? [] : e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
    expect(walk(join(ROOT, 'app')).filter((p) => /tournament/i.test(p))).toEqual([]);
    expect(readFileSync(join(ROOT, 'prisma', 'schema.prisma'), 'utf8')).not.toMatch(/tournament/i);
  });
});
