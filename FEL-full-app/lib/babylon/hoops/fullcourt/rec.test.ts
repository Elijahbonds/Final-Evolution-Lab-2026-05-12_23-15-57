// five-on-five foundations (owner 2026-12-25): the place is "Evolution Rec"; its online games are worth "XP only until the game
// server exists" — XP and a win-loss record. No rank, no credits, no stakes. This file holds that as a rule: nothing that pays out
// or ranks is reachable from a 5-on-5 result.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { EVOLUTION_REC, REC_REWARDS, REC_REWARD_KINDS, recResult } from './rec';
import { simFiveOnFive } from './fiveSim';

const DIR = path.resolve(process.cwd(), 'lib/babylon/hoops/fullcourt');
const SOURCES = fs.readdirSync(DIR).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));
const importsOf = (file: string): string[] => [...fs.readFileSync(path.join(DIR, file), 'utf8').matchAll(/(?:from|import\()\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
/** Anything that ranks, pays or stakes: the ladder, the arena and its stakes, credits and the wallet, the store, payouts, the database. */
const PAYS = /rank|ladder|elo\b|leaderboard|arena|stake|wager|credit|wallet|coin|econom|payout|payment|stripe|store|prisma|\/api\/|fetch/i;

describe('Evolution Rec', () => {
  it('is the place\'s name', () => { expect(EVOLUTION_REC).toBe('Evolution Rec'); });
  it('a game there is worth XP and a win or a loss — and that is the whole list', () => {
    expect(REC_REWARDS).toEqual({ xp: true, record: true, rank: false, credits: false, stakes: false });
    expect(Object.isFrozen(REC_REWARDS)).toBe(true);
    expect([...REC_REWARD_KINDS].sort()).toEqual(['record', 'xp']);
  });
  it('a result carries the place, who won, the score, which XP grant and one win or one loss — no other key', () => {
    const win = recResult([61, 58], 0, 0)!, loss = recResult([61, 58], 0, 1)!;
    expect(win).toEqual({ place: 'Evolution Rec', won: true, score: { mine: 61, theirs: 58 }, xp: 'win', record: { wins: 1, losses: 0 } });
    expect(loss).toEqual({ place: 'Evolution Rec', won: false, score: { mine: 58, theirs: 61 }, xp: 'loss', record: { wins: 0, losses: 1 } });
    for (const r of [win, loss]) {
      expect(Object.keys(r).sort()).toEqual(['place', 'record', 'score', 'won', 'xp']);
      expect(Object.keys(r.record).sort()).toEqual(['losses', 'wins']);
      expect(JSON.stringify(r)).not.toMatch(/rank|rating|credit|coin|stake|wager|elo|ladder|points?"/i);
    }
    // every reward key on a result is one REC_REWARDS allows
    expect(Object.keys(win).filter((k) => k in REC_REWARDS).sort()).toEqual([...REC_REWARD_KINDS].sort());
  });
  it('an unfinished game is worth nothing', () => {
    expect(recResult([10, 10], null, 0)).toBeNull(); expect(recResult([10, 4], null, 1)).toBeNull();
  });
});

describe('nothing that ranks, pays or stakes is reachable from a 5-on-5 result', () => {
  it('rec.ts is a leaf: it imports only the court\'s types', () => {
    expect(importsOf('rec.ts')).toEqual(['./court']);
    expect(importsOf('court.ts')).toEqual([]);
  });
  it('no file of the full-court game imports a rank, a credit, a stake, the arena, the store, a route or the database', () => {
    expect(SOURCES).toContain('rec.ts'); expect(SOURCES).toContain('fiveSim.ts'); expect(SOURCES).toContain('rules.ts');
    for (const f of SOURCES) for (const spec of importsOf(f)) expect(`${f} imports ${spec}`).not.toMatch(new RegExp(`imports .*(${PAYS.source})`, 'i'));
    // and none of them calls the network or the database itself
    for (const f of SOURCES) expect(`${f}: ${/\bfetch\(|prisma\.|XMLHttpRequest|navigator\.sendBeacon/.test(fs.readFileSync(path.join(DIR, f), 'utf8'))}`).toBe(`${f}: false`);
  });
  it('the headless game hands each team exactly that result, and nothing else that could be paid on', () => {
    const r = simFiveOnFive({ seed: 5, config: { length: { kind: 'clock', periods: 4, periodSec: 30, overtimeSec: 20 } } });
    expect(r.finished).toBe(true);
    const [a, b] = r.rewards;
    expect(a).toEqual(recResult(r.score, r.winner, 0)); expect(b).toEqual(recResult(r.score, r.winner, 1));
    expect(a!.won).toBe(!b!.won); expect(a!.record.wins + b!.record.wins).toBe(1); expect(a!.record.losses + b!.record.losses).toBe(1);
    expect(Object.keys(r).filter((k) => /rank|credit|stake|wager|coin|elo|payout/i.test(k))).toEqual([]);
    const cut = simFiveOnFive({ seed: 5, maxSimSec: 5 });
    expect(cut.finished).toBe(false); expect(cut.rewards).toEqual([null, null]);
  });
});
