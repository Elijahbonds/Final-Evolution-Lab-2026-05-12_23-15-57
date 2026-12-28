// quality pass 21: the tournament card, the draw and the end card note as markup (no screen was seen: these check structure and
// words, not looks). With every switch at its shipped 0 the mounted pieces draw nothing and never touch a device store.
import { afterEach, describe, expect, it } from 'vitest';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { enterTournament, leaveTournament, recordTournamentRun, tournamentBoard, type TourneyStorage } from '@/lib/tournaments';
import { TOURNEY_COPY } from '@/lib/tournaments/lines';
import { BracketView, TableView } from './bracket';
import { TournamentRunFeed, TournamentRunNote, runForTournament } from './run-feed';
import { TournamentCard, TournamentCardView } from './tournament-card';

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&quot;/g, '"');
const count = (s: string, re: RegExp): number => (s.match(re) ?? []).length;
const MS = 86_400_000, D = 20_800;
const now = () => D * MS + 1000;

class SpyStore implements TourneyStorage {
  data = new Map<string, string>(); gets = 0; sets = 0;
  getItem(k: string): string | null { this.gets++; return this.data.get(k) ?? null; }
  setItem(k: string, v: string): void { this.sets++; this.data.set(k, v); }
}
function switchesOn(...ids: string[]): void {
  resetFeelForTests(); setFeelUser(true); setFeelSession(null);
  for (const id of ids) setFeelOverride(id, 1);
}
afterEach(() => resetFeelForTests());
let n = 0;
const run = (mode: string, won = true) => ({ mode, accepted: true, sessionId: `s${++n}`, won, score: won ? 11 : 3, opponentScore: won ? 5 : 11 });

describe('with the switch at its shipped 0', () => {
  it('the card and the end card feed draw nothing and never touch a store', () => {
    const st = new SpyStore();
    expect(html(h(TournamentCard, { store: st, now }))).toBe('');
    expect(html(h(TournamentRunFeed, { mode: 'hoops1v1', run: { score: 11, opponentScore: 3, won: true }, recap: { sessionId: 'abc' }, store: st, now }))).toBe('');
    expect([st.gets, st.sets]).toEqual([0, 0]);
  });
  it('switched on, the server render still draws nothing (the device is read after mount)', () => {
    switchesOn('tourney.solo');
    const st = new SpyStore();
    expect(html(h(TournamentCard, { store: st, now }))).toBe('');
    expect(st.gets).toBe(0);
  });
});

describe('the card', () => {
  it('before entering: today tournaments, each with one Enter control, no link, and nothing to type', () => {
    switchesOn('tourney.solo');
    const board = tournamentBoard({ store: new SpyStore(), now })!;
    const entered: string[] = [];
    const out = html(h(TournamentCardView, { board, onEnter: (k: string) => entered.push(k) }));
    expect(out).toContain('id="tournaments"'); expect(out).toContain(TOURNEY_COPY.title); expect(out).toContain(TOURNEY_COPY.sub);
    expect(count(out, /data-tourney-offer=/g)).toBe(4); expect(count(out, /<button /g)).toBe(4); expect(count(out, /data-tourney-enter=/g)).toBe(4);
    expect(count(out, /<a /g)).toBe(0);
    expect(out).not.toMatch(/<input|<textarea|<form|<select/);
    expect(out).toContain(TOURNEY_COPY.standIn); expect(out).toContain(TOURNEY_COPY.onDevice);
    for (const o of board.offers) { expect(out).toContain(o.name); expect(out).toContain(o.venue); }
  });
  it('entered: the draw, the player next game with ONE link to the real game, and a way to leave', () => {
    switchesOn('tourney.solo', 'rep.reputation', 'rep.hype');
    const st = new SpyStore(); const o = { store: st, now: () => 20_806 * MS + 5 };   // the Commons Cup day
    expect(enterTournament('commons-cup', o)).toBe(true);
    const board = tournamentBoard(o)!;
    const out = html(h(TournamentCardView, { board, onLeave: () => undefined }));
    expect(out).toContain('data-tourney-active="commons-cup"'); expect(out).toContain('The Commons Cup'); expect(out).toContain(TOURNEY_COPY.bigGame);
    expect(count(out, /data-bracket-round=/g)).toBe(3); expect(count(out, /data-bracket-match=/g)).toBe(7);
    expect(count(out, /data-match-state="yours"/g)).toBe(1);
    expect(out).toContain('Quarter-finals'); expect(out).toContain('Semi-finals'); expect(out).toContain('>Final<');
    expect(count(out, /<a /g)).toBe(1); expect(out).toContain('href="/play/threevthree"'); expect(out).toContain('Play at The Commons Courts');
    expect(out).toContain('Your game: Mako, the quarter-finals');
    expect(count(out, /data-tourney-leave/g)).toBe(1); expect(count(out, /data-tourney-offer=/g)).toBe(0);
    expect(out).not.toContain('data-testid="tournament-table"');   // a knockout shows the draw, not a table
  });
  it('a table shows the draw and the table; a ladder shows the rungs; a finished one shows how it ended and today offers again', () => {
    switchesOn('tourney.solo', 'rep.reputation', 'rep.hype');
    const table = { store: new SpyStore(), now: () => (9 + 21 * 990) * MS + 5 };      // a Blossom Showcase day
    expect(enterTournament('blossom-showcase', table)).toBe(true);
    let out = html(h(TournamentCardView, { board: tournamentBoard(table)! }));
    expect(out).toContain('data-testid="tournament-bracket"'); expect(out).toContain('data-testid="tournament-table"'); expect(out).toContain(TOURNEY_COPY.table);
    expect(count(out, /data-table-row=/g)).toBe(5); expect(count(out, /<button /g)).toBe(0);   // no handler handed in: no dead control

    const ladder = { store: new SpyStore(), now: () => (23 + 28 * 742) * MS + 5 };     // a Floodlight Opener day
    expect(enterTournament('floodlight-opener', ladder)).toBe(true);
    out = html(h(TournamentCardView, { board: tournamentBoard(ladder)! }));
    expect(out).not.toContain('data-testid="tournament-bracket"'); expect(out).toContain(TOURNEY_COPY.rungs); expect(count(out, /data-table-row=/g)).toBe(6);
    expect(out).toContain('data-table-row="you" data-table-rank="6"');

    expect(leaveTournament(ladder)).toBe(true);
    out = html(h(TournamentCardView, { board: tournamentBoard(ladder)!, onEnter: () => undefined, onLeave: () => undefined }));
    expect(out).toContain('data-tourney-done="1"'); expect(out).toContain('data-tourney-ending'); expect(out).toContain(TOURNEY_COPY.youLeft);
    expect(count(out, /data-tourney-leave/g)).toBe(0); expect(count(out, /<a /g)).toBe(0);
    expect(count(out, /data-tourney-offer=/g)).toBeGreaterThan(0); expect(out).toContain(TOURNEY_COPY.past);
  });
});

describe('the draw and the table', () => {
  it('a decided game shows its winner and points; a bye says so; an open place says to be decided', () => {
    switchesOn('tourney.solo', 'rep.reputation', 'rep.hype');
    const o = { store: new SpyStore(), now: () => (16 + 28 * 742) * MS + 5 };          // a Ring Hall Open day: seven names in eight places
    expect(enterTournament('ringhall-open', o)).toBe(true);
    recordTournamentRun(run('karateVersus'), o);
    const b = tournamentBoard(o)!.active!;
    const out = html(h(BracketView, { rounds: b.rounds }));
    expect(count(out, /data-match-how="bye"/g)).toBe(1); expect(out).toContain(TOURNEY_COPY.bye);
    expect(out).toContain('data-side-state="won"'); expect(out).toContain('data-side-state="lost"');
    expect(out).toMatch(/data-bracket-side="you" data-side-state="won"[^]*?data-side-points[^>]*>11</);
    expect(out).toContain(TOURNEY_COPY.waiting);
    const t = html(h(TableView, { rows: b.table, heading: 'x' }));
    expect(count(t, /data-table-row=/g)).toBe(7); expect(t).toContain('1 won, 0 lost');
  });
});

describe('the end card note', () => {
  it('a run is accepted only when the server answered, paid it and gave it an id', () => {
    const r = { score: 11, opponentScore: 4, won: true };
    expect(runForTournament('hoops1v1', r, null).accepted).toBe(false);
    expect(runForTournament('hoops1v1', r, { noPlay: true, sessionId: 'a' }).accepted).toBe(false);
    expect(runForTournament('hoops1v1', r, { unpaid: 'NOT_SAVED', sessionId: 'a' }).accepted).toBe(false);
    expect(runForTournament('hoops1v1', r, { sessionId: '' }).accepted).toBe(false);
    expect(runForTournament('hoops1v1', r, { sessionId: 'a' })).toEqual({ mode: 'hoops1v1', accepted: true, sessionId: 'a', won: true, score: 11, opponentScore: 4, versusPlayer: false });
  });
  it('says who went through and what is next, with real links only', () => {
    switchesOn('tourney.solo');
    const o = { store: new SpyStore(), now };
    enterTournament('venue:ace', o);
    const first = html(h(TournamentRunNote, { outcome: recordTournamentRun(run('hoops1v1'), o)! }));
    expect(first).toContain('You got past Ace.'); expect(first).toContain('Next: ');
    expect(count(first, /<a /g)).toBe(2); expect(first).toContain('href="/play/onevone"'); expect(first).toContain('href="/train#tournaments"');
    const last = html(h(TournamentRunNote, { outcome: recordTournamentRun(run('hoops1v1'), o)! }));
    expect(last).toContain('data-tournament-done="1"'); expect(last).toContain('You won Commons Courts 1v1 Bracket.');
    expect(count(last, /<a /g)).toBe(1);
    expect(last).not.toMatch(/<button|<input/);
  });
});
