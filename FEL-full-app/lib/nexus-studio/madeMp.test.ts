// lane/made-mp (WORLD-LOCATIONS-SPEC §4e): the player fields, the multi-seat match, the seat bots, the publish gate's multiplayer
// check, the test pad and the wire. The fixtures are the ten offline drafts (tests/helpers/aiMode.ts) compiled as the Studio does.
import { describe, expect, it } from 'vitest';
import { compileAiModeEdits, sanitizeAiModeEdits } from './aiModeEdits';
import { MODE_DEF_KIND, PLAYER_LIMITS, SYNC_KEYS, modeSeats, newModeDef, sanitizeModeDef, type StudioModeDef } from './modeDef';
import { createTargetAttackRun } from './modeInterpreter';
import { createMadeMatch } from './modeMatch';
import { BOT, botAim, botSeatAim, matchPlayedToEnd, playMatchWithBots, playWithBot } from './modeBot';
import { MULTI_GATE_SEED, multiplayerGate } from './publishGate';
import { AIM_SPEED, P2_KEYS, createTestPad, keysToVel, testPadSeats } from './testPad';
import { MADE_ENVELOPE, SYNC_WIRE, gameKeysOf, packSync, readMadeFrame, viewOfMatch } from './madeSync';
import { newProject, newVenue, parseProject, serializeProject } from './doc';
import { MODE_DESCRIPTIONS, OFFLINE_DRAFTS } from '@/tests/helpers/aiMode';

/** The offline drafts that compile (nine of ten), as defs. */
const FIXTURES: StudioModeDef[] = (() => {
  const out: StudioModeDef[] = [];
  MODE_DESCRIPTIONS.forEach((d, i) => {
    const { edits } = sanitizeAiModeEdits(OFFLINE_DRAFTS[i]);
    const c = compileAiModeEdits({ activeVenueId: 'v1' }, edits, d);
    if (c) out.push(c.def);
  });
  return out;
})();
const multi = (def: StudioModeDef, extra: Record<string, unknown>): StudioModeDef => sanitizeModeDef({ ...JSON.parse(JSON.stringify(def)), ...extra })!;

describe('the player fields: additive and optional (every existing def and saved def loads unchanged)', () => {
  it('there are nine compiled fixtures, and none carries a player field', () => {
    expect(FIXTURES).toHaveLength(9);
    for (const d of FIXTURES) for (const k of ['players', 'teams', 'spawns', 'sync', 'authority', 'lateJoin', 'spectators']) expect(d, k).not.toHaveProperty(k);
  });
  it('every existing def round-trips through the sanitiser byte for byte (no key appears)', () => {
    for (const d of [...FIXTURES, newModeDef('Fresh')]) {
      const json = JSON.stringify(d);
      expect(JSON.stringify(sanitizeModeDef(JSON.parse(json)))).toBe(json);
    }
  });
  it('a saved project with modes reads and writes exactly as before', () => {
    let p = newProject('P', newVenue('Court', { spec: 'tennis', target: 'tiebreak' }));
    const modes = FIXTURES.slice(0, 8).map((d) => ({ ...d, venueId: p.venues[0].id }));
    p = { ...p, modes };
    const back = parseProject(serializeProject(p));
    expect(back.ok).toBe(true);
    if (back.ok) { expect(JSON.stringify(back.project.modes)).toBe(JSON.stringify(modes)); expect(back.dropped).toBe(0); }
  });
  it('an existing def reads as one seat: solo, nothing to sync differently, authority the host', () => {
    const s = modeSeats(FIXTURES[0]);
    expect(s).toMatchObject({ min: 1, max: 1, teams: [], teamOf: [null], spawns: [[0, 0]], sync: [...SYNC_KEYS], authority: 'host', lateJoin: false, spectators: 0, multiplayer: false });
  });
  it('the fields are clamped: 1–6 players, min ≤ max, 2–3 teams fitting the seats, spawns inside the board, a closed sync list, watchers fitting the room', () => {
    const d = multi(FIXTURES[0], {
      players: { min: 9, max: 40 }, teams: [{ size: 5, color: '#FF0000' }, { size: 5, color: 'red' }, { size: 1 }, { size: 2 }],
      spawns: [[99, 99], [-99, -99], ['x', null], [1, 1], [0, 0], [0, 0], [0, 0], [0, 0]],
      sync: ['score', 'chat', 'score', 'players', 'anything'], authority: 'client', lateJoin: 'yes', spectators: 50,
    });
    expect(d.players).toEqual({ min: 6, max: 6 });
    expect(d.teams).toEqual([{ size: 2, color: '#ff0000' }, { size: 3, color: '#f97316' }, { size: 1, color: '#a3e635' }]);
    expect(d.spawns).toHaveLength(6);
    expect(d.spawns![0]).toEqual([d.params.board.halfW, 3]);
    expect(d.spawns![1]).toEqual([-d.params.board.halfW, -3]);
    expect(d.spawns![2]).toEqual([0, 0]);
    expect(d.sync).toEqual(['players', 'score']);   // closed (chat and anything dropped), unique, canonical order
    expect(d.authority).toBe('host');
    expect(d.lateJoin).toBe(false);
    expect(d.spectators).toBe(0);                    // six players already fill netd's room of six
    const e = multi(FIXTURES[0], { players: { min: 2, max: 3 }, spectators: 50, lateJoin: true });
    expect(e.spectators).toBe(PLAYER_LIMITS.room - 3);
    expect(e.lateJoin).toBe(true);
  });
  it('teams need the seats: more teams than seats, or teams without players, are dropped; seats alternate between teams', () => {
    expect(multi(FIXTURES[0], { teams: [{ size: 1 }, { size: 1 }] }).teams).toBeUndefined();
    const t = multi(FIXTURES[0], { players: { min: 2, max: 4 }, teams: [{ size: 2 }, { size: 2 }] });
    expect(modeSeats(t).teamOf).toEqual([0, 1, 0, 1]);
    const u = multi(FIXTURES[0], { players: { min: 1, max: 5 }, teams: [{ size: 3 }, { size: 1 }] });
    expect(u.players).toEqual({ min: 1, max: 4 });   // with teams the seats are the teams' sizes
    expect(modeSeats(u).teamOf).toEqual([0, 1, 0, 0]);
  });
  it('a kind or version this Studio does not read is still refused, with or without player fields', () => {
    expect(sanitizeModeDef({ kind: 'other', players: { max: 2 } })).toBeNull();
    expect(sanitizeModeDef({ kind: MODE_DEF_KIND, version: 2, players: { max: 2 } })).toBeNull();
  });
});

describe('the multi-seat match: one seat IS the solo game, bit for bit', () => {
  it('every fixture, two seeds: a one-seat bot match has the solo bot run\'s digest, score and result', () => {
    for (const def of FIXTURES) for (const seed of [7, 8]) {
      const solo = playWithBot(def, seed).result;
      const one = playMatchWithBots(def, seed, 1).result;
      expect(one.digest, def.name).toBe(solo.digest);
      expect(one.standings[0].score).toBe(solo.score);
      expect(one.standings[0].hits).toBe(solo.hits);
      expect(one.reason).toBe(solo.reason);
      expect(one.elapsed).toBe(solo.elapsed);
      expect(one.winners.includes(0)).toBe(solo.won);
      expect(one.practice).toBe(true);
      expect(one.rewards).toBe('none');
    }
  });
  it('seat 0\'s bot picks what the solo bot picks', () => {
    const run = createTargetAttackRun(FIXTURES[0], { seed: 1 });
    const s = run.snapshot();
    expect(botSeatAim(s, 0, 0.5)).toEqual(botAim(s, 0.5));
  });
  it('the same def, seed and seats give the same match twice (deterministic), and seats are named in the log', () => {
    const def = multi(FIXTURES[1], { players: { min: 2, max: 3 } });
    const a = playMatchWithBots(def, 11), b = playMatchWithBots(def, 11);
    expect(a.result.digest).toBe(b.result.digest);
    expect(a.result.log.some((l) => / s2 /.test(l) || /\|s2 /.test(l))).toBe(true);
    expect(a.result.seats).toBe(3);
  });
  it('a shared board: a target hit by one seat is gone for the others; every seat shoots; scores are per seat', () => {
    const def = multi(FIXTURES[0], { players: { min: 2, max: 4 } });
    const r = playMatchWithBots(def, 3).result;
    expect(r.standings).toHaveLength(4);
    for (const st of r.standings) expect(st.shots).toBeGreaterThan(0);
    const totalHits = r.standings.reduce((s, x) => s + x.hits, 0);
    expect(totalHits).toBeLessThanOrEqual(def.targets.length);   // no rule spawns in fixture 1: each target falls once
    expect(r.winners.length).toBeGreaterThanOrEqual(0);
  });
  it('teams: the totals add their seats; the winners are the top team\'s seats', () => {
    const def = multi(FIXTURES[4], { players: { min: 2, max: 4 }, teams: [{ size: 2 }, { size: 2 }] });
    const r = playMatchWithBots(def, 5).result;
    const t0 = r.standings.filter((s) => s.team === 0).reduce((a, s) => a + s.score, 0);
    const t1 = r.standings.filter((s) => s.team === 1).reduce((a, s) => a + s.score, 0);
    expect(r.teamScores).toEqual([t0, t1]);
    if (r.winnerTeam !== null) for (const w of r.winners) expect(r.standings[w].team).toBe(r.winnerTeam);
  });
  it('late join only when the def allows it; a seat that leaves keeps its points and the round still ends', () => {
    const noLate = createMadeMatch(multi(FIXTURES[0], { players: { min: 1, max: 2 } }), { seed: 1, seats: 2, active: 1 });
    expect(noLate.join(1)).toBe(true);   // before the start: a free seat
    const m = createMadeMatch(multi(FIXTURES[0], { players: { min: 1, max: 2 } }), { seed: 1, seats: 2, active: 1 });
    m.tick(0.1);
    expect(m.join(1)).toBe(false);
    const late = createMadeMatch(multi(FIXTURES[0], { players: { min: 1, max: 2 }, lateJoin: true }), { seed: 1, seats: 2, active: 1 });
    late.tick(0.1);
    expect(late.join(1)).toBe(true);
    late.leave(1);
    expect(late.snapshot().seats[1].in).toBe(false);
    for (let i = 0; i < 2000 && !late.done; i++) { late.aim(0, 0, 1.2); late.press(0); late.tick(1 / 60); }
    expect(late.done).toBe(true);
  });
  it('input for a seat that is not in, or not a seat, moves nothing', () => {
    const m = createMadeMatch(multi(FIXTURES[0], { players: { min: 1, max: 3 } }), { seed: 1, seats: 3, active: 1 });
    m.aim(2, 1, 1); m.press(2); m.press(-1); m.press(9); m.press(1.5);
    const s = m.snapshot();
    expect(s.seats[2].phase).toBe('out');
    expect(s.seats[2].aim).toEqual([0, 1.2]);
  });
});

describe('the publish gate\'s multiplayer check (§4e: a seeded bot match with every seat filled must finish)', () => {
  it('a solo def is not checked (exactly as before)', () => {
    for (const d of FIXTURES) expect(multiplayerGate(d)).toEqual({ ok: true, problems: [], checked: false, seats: 1 });
  });
  it('every fixture made for 2, 4 and 6 seats passes: it finishes and every seat shoots', () => {
    for (const d of FIXTURES) for (const max of [2, 4, 6]) {
      const g = multiplayerGate(multi(d, { players: { min: 1, max } }));
      expect(g.checked).toBe(true);
      expect(g.problems, `${d.name} × ${max}`).toEqual([]);
    }
  });
  it('refusals, with reasons: nothing to do; nothing synced', () => {
    const empty = sanitizeModeDef({ ...newModeDef('Empty'), winLine: 0, players: { min: 2, max: 2 } })!;
    const g = multiplayerGate(empty);
    expect(g.ok).toBe(false);
    expect(g.problems.join(' ')).toMatch(/nothing to shoot at/);
    const quiet = multiplayerGate(multi(FIXTURES[0], { players: { min: 2, max: 2 }, sync: [] }));
    expect(quiet.problems.join(' ')).toMatch(/sync list is empty/);
  });
  it('a round that ends before every seat plays is refused (a rule ends it as it starts)', () => {
    const def = multi(FIXTURES[0], {
      players: { min: 2, max: 3 },
      rules: [{ name: 'Sudden', nodes: [{ id: 'a', kind: 'onRoundStart', params: {} }, { id: 'b', kind: 'endRound', params: { result: 'win' } }], edges: [{ from: 'a', to: 'b' }] }],
    });
    expect(def.rules).toHaveLength(1);
    const g = multiplayerGate(def);
    expect(g.ok).toBe(false);
    expect(g.problems.join(' ')).toMatch(/never got a shot/);
  });
  it('the gate is seeded: the same def gives the same answer, and its seed is fixed', () => {
    expect(MULTI_GATE_SEED).toBe(7);
    const d = multi(FIXTURES[2], { players: { min: 2, max: 4 } });
    expect(multiplayerGate(d)).toEqual(multiplayerGate(d));
    expect(matchPlayedToEnd(playMatchWithBots(d, MULTI_GATE_SEED).result)).toBe(true);
  });
});

describe('the test pad: bots in the extra seats, a second local player', () => {
  const def = multi(FIXTURES[0], { players: { min: 1, max: 4 } });
  it('the seats: the maker, the local player 2 when asked, then bots (or empty)', () => {
    expect(testPadSeats(def)).toEqual(['maker', 'bot', 'bot', 'bot']);
    expect(testPadSeats(def, { local2: true })).toEqual(['maker', 'local2', 'bot', 'bot']);
    expect(testPadSeats(def, { local2: true, bots: false, seats: 3 })).toEqual(['maker', 'local2', 'empty']);
    expect(testPadSeats(FIXTURES[0], { local2: true })).toEqual(['maker']);   // a solo def has one seat
  });
  it('player 2\'s keys move only their reticle; the maker\'s pointer aims theirs; bots play their own', () => {
    const pad = createTestPad(def, 9, { local2: true });
    const vel = keysToVel(new Set([P2_KEYS.right, P2_KEYS.up]), P2_KEYS);
    expect(vel).toEqual([AIM_SPEED, AIM_SPEED]);
    let s = pad.step(0.5, new Map([[0, { at: [-2, 2] as [number, number] }], [1, { vel }]]));
    expect(s.seats[0].aim).toEqual([-2, 2]);
    expect(s.seats[1].aim[0]).toBeCloseTo(0 + AIM_SPEED * 0.5, 5);
    // run to the end with both locals pressing now and then: it ends, and every seat took a shot
    for (let i = 0; i < BOT.maxTicks && !pad.done; i++) s = pad.step(BOT.dt, new Map([[0, { presses: i % 40 === 0 ? 1 : 0 }], [1, { presses: i % 50 === 0 ? 1 : 0 }]]));
    const r = pad.result()!;
    expect(matchPlayedToEnd(r)).toBe(true);
    for (const st of r.standings) expect(st.shots).toBeGreaterThan(0);
  });
});

describe('the wire: only the def\'s sync list crosses', () => {
  const def = multi(FIXTURES[1], { players: { min: 2, max: 3 } });
  const m = createMadeMatch(def, { seed: 2 });
  for (let i = 0; i < 120; i++) { m.press(1); m.tick(1 / 60); }
  const snap = m.snapshot();
  it('every subset of the sync list packs exactly its letters, and nothing else', () => {
    for (let mask = 0; mask < 16; mask++) {
      const sync = SYNC_KEYS.filter((_, i) => mask & (1 << i));
      const frame = { t: 'made', from: 'h1', sent: 0, tick: 0, def: def.id, ver: 1, seats: {}, ...packSync(snap, sync) };
      expect(gameKeysOf(frame).sort()).toEqual(sync.map((k) => SYNC_WIRE[k]).sort());
    }
  });
  it('a client reads only what its def lists, even if more was sent; values clamped; junk dropped', () => {
    const all = { t: 'made', ...packSync(snap, SYNC_KEYS), end: 'nope', evil: { run: 'x' } };
    const v = readMadeFrame(all, { params: def.params, sync: ['score'] });
    expect(Object.keys(v).sort()).toEqual(['end', 'score']);
    expect(v.end).toBeNull();
    const garbage = readMadeFrame({ c: ['x', 1e9, [1, 'a']], p: [[1e9, -1e9, 99, 7]], o: { g: [['<script>', 1, 1, 1, 1, 0]], b: 'no' }, s: { v: [[1, 2, 3, 4]], ln: [1, 'ok', 'x'.repeat(500)], w: [0, 0, 99] } }, def);
    expect(garbage.timer).toEqual({ clock: 0, timeLeft: 3600, shotsLeft: [1, -1] });
    expect(garbage.players![0].aim[0]).toBe(def.params.board.halfW + 2);
    expect(garbage.players![0].phase).toBe('out');
    expect(garbage.objects!.targets[0].id).toBe('?');
    expect(garbage.objects!.balls).toEqual([]);
    expect(garbage.score!.lines).toEqual(['ok', 'x'.repeat(120)]);
    expect(garbage.score!.winners).toEqual([0, 5]);
  });
  it('the host\'s own view is the full frame through the same reader', () => {
    const v = viewOfMatch(snap, def, null, null);
    expect(v.players).toHaveLength(3);
    expect(v.objects!.targets.length).toBe(snap.targets.length);
    expect(v.score!.seats.map((s) => s.score)).toEqual(snap.seats.map((s) => s.score));
    expect(MADE_ENVELOPE).toContain('seats');
  });
});
