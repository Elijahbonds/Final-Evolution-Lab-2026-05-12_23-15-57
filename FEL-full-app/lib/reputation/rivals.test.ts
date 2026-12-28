// quality pass 14: rivalries. The cast is the game's own, heat rises with close games and cools with time, one-sided runs settle
// or ease, at most three are live, and the rival offers the rematch at a named venue with a link to the real game.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  HEAT_CLEAR, HEAT_CLOSE, HEAT_COOL_AFTER_DAYS, HEAT_COOL_EVERY_DAYS, HEAT_DAY_CAP, HEAT_MAX, HEAT_WIDE, ONE_SIDED_RUN, REMATCH_DAYS, RIVAL_CAST,
  RIVAL_LIVE_MAX, RIVAL_MEETS_TO_START, SETTLED_HEAT, coolRivals, emptyRivalState, heatLevel, liveRivals, marginOf, meetRival, rematchProposals,
  rivalById, rivalForMode, venueOf, type RivalGame, type RivalState,
} from './rivals';
import { REP_PLACES, placeById, placeForMode } from './places';
import { ATHLETE_ROSTER, MODE_CAST } from '@/lib/babylon/core/athleteRoster';

const ROOT = join(__dirname, '..', '..');
const D = 20_000;
const close = (rivalId: string, won: boolean): RivalGame => ({ rivalId, won, score: won ? 11 : 10, opponentScore: won ? 10 : 11 });
const wide = (rivalId: string, won: boolean): RivalGame => ({ rivalId, won, score: won ? 21 : 2, opponentScore: won ? 2 : 21 });
/** Meet a rival once a day from `day`, results in order. */
function series(s: RivalState, rivalId: string, results: boolean[], day: number, make = close, gap = 1): RivalState {
  results.forEach((won, i) => { s = meetRival(s, make(rivalId, won), day + i * gap).state; });
  return s;
}

describe('the cast', () => {
  it('is the game own named opponents: every rival is a roster body from the cast its mode already draws', () => {
    const roster = new Set(ATHLETE_ROSTER.map((a) => a.key));
    expect(RIVAL_CAST.length).toBeGreaterThanOrEqual(6);
    expect(new Set(RIVAL_CAST.map((r) => r.id)).size).toBe(RIVAL_CAST.length);
    expect(new Set(RIVAL_CAST.map((r) => r.mode)).size).toBe(RIVAL_CAST.length);   // one rival per mode
    for (const r of RIVAL_CAST) {
      expect(roster.has(r.id), r.id).toBe(true);
      expect(MODE_CAST[r.castMode], r.castMode).toBeTruthy();
      expect(MODE_CAST[r.castMode].includes(r.id), `${r.id} in ${r.castMode}`).toBe(true);
      expect(r.name.toLowerCase()).toBe(r.id);
    }
  });
  it('every rival is at home at a real place that hosts its mode, and its rematch link is a real route for that mode', () => {
    for (const r of RIVAL_CAST) {
      expect(placeById(r.place), r.place).toBeTruthy();
      expect(placeForMode(r.mode)?.id).toBe(r.place);
      expect(venueOf(r)).toBe(placeById(r.place)!.name);
      expect(existsSync(join(ROOT, 'app', ...r.href.split('/').filter(Boolean), 'page.tsx')), r.href).toBe(true);
      const loader = readFileSync(join(ROOT, 'app', ...r.href.split('/').filter(Boolean), '_components', 'loader.tsx'), 'utf8');
      expect(loader.includes(`mode="${r.mode}"`), `${r.href} hosts ${r.mode}`).toBe(true);
    }
    expect(rivalForMode('hoops1v1')?.id).toBe('ace'); expect(rivalForMode('golf')).toBeUndefined(); expect(rivalById('zzz')).toBeUndefined();
  });
  it('the Venice place is the city own skate park', () => {
    const src = readFileSync(join(ROOT, 'lib', 'adventure', 'city', 'citySportsLinks.ts'), 'utf8');
    const ven = REP_PLACES.find((p) => p.id === 'ven.skate')!;
    expect(src).toContain(`id: 'ven.skate', name: '${ven.name}`);
  });
});

describe('how close a game was', () => {
  it('a basket or a round is close, a blowout is wide, the rest is clear, and no opponent score is clear', () => {
    expect(marginOf(11, 10)).toBe('close'); expect(marginOf(21, 19)).toBe('close'); expect(marginOf(3, 2)).toBe('close');
    expect(marginOf(21, 15)).toBe('clear');
    expect(marginOf(21, 2)).toBe('wide'); expect(marginOf(0, 11)).toBe('wide');
    expect(marginOf(11, undefined)).toBe('clear'); expect(marginOf(11, null)).toBe('clear'); expect(marginOf(Number.NaN, 4)).toBe('clear');
  });
});

describe('becoming a rival', () => {
  it('takes a few meetings: before that there is a record, no heat and nothing live', () => {
    let s = emptyRivalState();
    for (let i = 0; i < RIVAL_MEETS_TO_START - 1; i++) {
      const m = meetRival(s, close('ace', i % 2 === 0), D + i);
      expect(m.justLive).toBe(false); s = m.state;
    }
    expect(s.rivals.ace.live).toBe(false); expect(s.rivals.ace.heat).toBe(0); expect(s.rivals.ace.met).toBe(RIVAL_MEETS_TO_START - 1);
    expect(liveRivals(s, D + 5)).toEqual([]);
    const m = meetRival(s, close('ace', true), D + RIVAL_MEETS_TO_START - 1);
    expect(m.justLive).toBe(true); expect(m.state.rivals.ace.live).toBe(true); expect(m.state.rivals.ace.heat).toBeGreaterThan(0);
  });
  it('an unknown rival counts nothing', () => {
    const m = meetRival(emptyRivalState(), close('nobody', true), D);
    expect(m.counted).toBe(false); expect(m.state.rivals).toEqual({});
  });
  it('keeps the head-to-head, the last result and the streak', () => {
    const s = series(emptyRivalState(), 'ace', [true, true, false, false, false, true], D, close, 10);
    const r = s.rivals.ace;
    expect([r.wins, r.losses, r.met]).toEqual([3, 3, 6]);
    expect(r.lastResult).toBe('won'); expect(r.lastMargin).toBe('close'); expect(r.streak).toBe(1); expect(r.lastDay).toBe(D + 50);
    expect(series(emptyRivalState(), 'ace', [false, false], D).rivals.ace.streak).toBe(-2);
  });
});

describe('heat', () => {
  /** Ace as a fresh rival: met twice (no heat yet), long enough ago that the next game is no rematch. */
  const warm = (): RivalState => series(emptyRivalState(), 'ace', [true, true], D - 40);
  it('a close game raises it the most, a blowout the least', () => {
    const rise = (g: RivalGame) => meetRival(warm(), g, D).state.rivals.ace.heat;
    const c = rise(close('ace', true)), m = rise({ rivalId: 'ace', won: true, score: 21, opponentScore: 15 }), w = rise(wide('ace', true));
    expect(c).toBe(HEAT_CLOSE); expect(m).toBe(HEAT_CLEAR); expect(w).toBe(HEAT_WIDE);
    expect(c).toBeGreaterThan(m); expect(m).toBeGreaterThan(w);
  });
  it('a rematch within a few days and trading wins each add more; a big stage adds a full step', () => {
    const base = meetRival(warm(), close('ace', true), D).state;                       // heat 1, player won
    const later = meetRival(base, wide('ace', true), D + REMATCH_DAYS + 10);            // no rematch, same winner
    const soon = meetRival(base, wide('ace', true), D + REMATCH_DAYS);                  // a rematch
    const traded = meetRival(base, wide('ace', false), D + REMATCH_DAYS + 10);          // the other way from the last
    expect(soon.rematch).toBe(true); expect(later.rematch).toBe(false);
    expect(soon.state.rivals.ace.heat).toBeGreaterThan(later.state.rivals.ace.heat);
    expect(traded.state.rivals.ace.heat).toBeGreaterThan(later.state.rivals.ace.heat);
    const stage = meetRival(base, { ...wide('ace', true), stage: true }, D + REMATCH_DAYS + 10);
    expect(stage.state.rivals.ace.heat - later.state.rivals.ace.heat).toBeCloseTo(1, 5);
  });
  it('one day can add only so much, however many games are played: heat cannot be farmed in a sitting', () => {
    let s = warm();
    for (let i = 0; i < 200; i++) s = meetRival(s, close('ace', i % 2 === 0), D).state;
    expect(s.rivals.ace.heat).toBeLessThanOrEqual(HEAT_DAY_CAP);
    expect(s.rivals.ace.dayHeat).toBe(HEAT_DAY_CAP);
    // and the fastest any schedule can reach the top is HEAT_MAX / HEAT_DAY_CAP days
    let days = 1;
    while (s.rivals.ace.heat < HEAT_MAX) { for (let i = 0; i < 50; i++) s = meetRival(s, close('ace', i % 2 === 0), D + days).state; days++; }
    expect(days).toBeGreaterThanOrEqual(Math.ceil(HEAT_MAX / HEAT_DAY_CAP));
    expect(s.rivals.ace.heat).toBe(HEAT_MAX);
    expect(heatLevel(s.rivals.ace.heat)).toBe(5);
  });
  it('cools with time: nothing for two weeks, then a step a week, never below 0, and the rivalry is kept', () => {
    let s = warm();
    for (let d = 0; d < 4; d++) for (let i = 0; i < 6; i++) s = meetRival(s, close('ace', i % 2 === 0), D + d).state;
    const last = D + 3, hot = s.rivals.ace.heat;
    expect(hot).toBe(HEAT_MAX);
    expect(coolRivals(s, last + HEAT_COOL_AFTER_DAYS - 1)).toBe(s);
    expect(coolRivals(s, last + HEAT_COOL_AFTER_DAYS).rivals.ace.heat).toBe(hot - 1);
    expect(coolRivals(s, last + HEAT_COOL_AFTER_DAYS + HEAT_COOL_EVERY_DAYS).rivals.ace.heat).toBe(hot - 2);
    const cold = coolRivals(s, last + 1000);
    expect(cold.rivals.ace.heat).toBe(0);
    expect(cold.rivals.ace.live).toBe(true);                                   // kept, not deleted
    expect([cold.rivals.ace.wins, cold.rivals.ace.losses]).toEqual([s.rivals.ace.wins, s.rivals.ace.losses]);
    // cooling twice on the same day, or day by day, is the same as cooling once
    const once = coolRivals(s, last + 30);
    expect(coolRivals(once, last + 30)).toBe(once);
    let step = s; for (let d = last; d <= last + 30; d++) step = coolRivals(step, d);
    expect(step.rivals.ace.heat).toBe(once.rivals.ace.heat);
    // and it can heat up again
    expect(meetRival(cold, close('ace', true), last + 1001).state.rivals.ace.heat).toBeGreaterThan(0);
  });
});

describe('one-sided runs', () => {
  it('five wins in a row settle the rivalry with respect: heat drops to 1, it steps back, the record stays', () => {
    let s = emptyRivalState();
    let settledAt = -1;
    for (let i = 0; i < ONE_SIDED_RUN; i++) { const m = meetRival(s, close('ace', true), D + i); if (m.justSettled) settledAt = i + 1; s = m.state; }
    expect(settledAt).toBe(ONE_SIDED_RUN);
    const r = s.rivals.ace;
    expect(r.settled).toBe(true); expect(r.live).toBe(false); expect(r.heat).toBeLessThanOrEqual(SETTLED_HEAT); expect(r.wins).toBe(ONE_SIDED_RUN);
    // more wins do not feed it
    const more = meetRival(s, close('ace', true), D + 9);
    expect(more.justSettled).toBe(false); expect(more.state.rivals.ace.heat).toBe(r.heat); expect(more.state.rivals.ace.live).toBe(false);
    // the rival wins one: it wakes up again
    const back = meetRival(more.state, close('ace', false), D + 10);
    expect(back.state.rivals.ace.settled).toBe(false); expect(back.state.rivals.ace.live).toBe(true);
  });
  it('five losses in a row make the rival ease off (a flag, never a punishment), until the player wins one', () => {
    let s = emptyRivalState();
    let easedAt = -1;
    for (let i = 0; i < ONE_SIDED_RUN; i++) { const m = meetRival(s, close('ace', false), D + i); if (m.justEased) easedAt = i + 1; s = m.state; }
    expect(easedAt).toBe(ONE_SIDED_RUN);
    expect(s.rivals.ace.eased).toBe(true); expect(s.rivals.ace.live).toBe(true);
    expect(meetRival(s, close('ace', true), D + 9).state.rivals.ace.eased).toBe(false);
  });
});

describe('at most three at once', () => {
  it('a fourth rival stepping up sends the coolest one back, kept with its record', () => {
    let s = emptyRivalState();
    // ace: hot; mako, lux: cooler; then quill steps up
    s = series(s, 'ace', [true, false, true, false, true, false], D);
    s = series(s, 'mako', [true, false, true], D + 10, wide, 10);
    s = series(s, 'lux', [true, false, true, false], D + 10);
    expect(liveRivals(s, D + 40).map((x) => x.def.id).sort()).toEqual(['ace', 'lux', 'mako']);
    const coolest = liveRivals(s, D + 40).slice(-1)[0].def.id;
    s = series(s, 'quill', [true, false, true], D + 40);
    const live = liveRivals(s, D + 43).map((x) => x.def.id);
    expect(live.length).toBe(RIVAL_LIVE_MAX);
    expect(live).toContain('quill'); expect(live).not.toContain(coolest);
    expect(s.rivals[coolest].met).toBeGreaterThan(0); expect(s.rivals[coolest].live).toBe(false);
    for (let i = 0; i < 40; i++) s = meetRival(s, close(RIVAL_CAST[i % RIVAL_CAST.length].id, i % 3 === 0), D + 50 + i).state;
    expect(liveRivals(s, D + 100).length).toBeLessThanOrEqual(RIVAL_LIVE_MAX);
  });
});

describe('the rematch offer', () => {
  it('every live rival proposes the next game at their named venue, with the real route, hottest first', () => {
    let s = emptyRivalState();
    s = series(s, 'ace', [true, false, true, false, true], D);
    s = series(s, 'grit', [true, false, true], D, wide, 10);
    const offers = rematchProposals(s, D + 21);
    expect(offers.map((o) => o.rivalId)).toEqual(['ace', 'grit']);
    expect(offers[0]).toMatchObject({ name: 'Ace', venue: 'The Commons Courts', href: '/play/onevone' });
    expect(offers[1]).toMatchObject({ name: 'Grit', venue: 'The Ring Hall', href: '/play/karate-vs' });
    expect(offers[0].heat).toBeGreaterThanOrEqual(offers[1].heat);
    expect(rematchProposals(emptyRivalState(), D)).toEqual([]);
  });
  it('is deterministic: the same games on the same days give the same state', () => {
    const run = () => series(series(emptyRivalState(), 'ace', [true, false, false, true, true, false, true], D), 'halo', [false, true, true, false], D + 3, wide, 2);
    expect(run()).toEqual(run());
  });
});
