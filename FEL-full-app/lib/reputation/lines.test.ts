// quality pass 14: the tone sweep. Every word Reputation and Rivalries can show, and every line a rival can say, is read against a
// banned-word list: kid-safe, respectful, plain. No insult, no threat, no shame, no crime, no money, nothing about who you are.
import { describe, expect, it } from 'vitest';
import { REP_TIERS } from './ledger';
import { HEAT_NAMES, REP_COPY, RIVAL_AFTER, RIVAL_REMATCH, RIVAL_SPECIAL, afterGameLine, allLines, rematchLine, seedOf, specialLine } from './lines';
import { REP_PLACES } from './places';
import { RIVAL_CAST } from './rivals';

/** Whole words (and their plain endings) that may not appear. */
const BANNED = [
  // insult and shame
  'loser', 'losers', 'stupid', 'dumb', 'idiot', 'trash', 'garbage', 'pathetic', 'weak', 'worthless', 'useless', 'lame', 'clown', 'scrub', 'noob', 'bum',
  'suck', 'sucks', 'sucked', 'embarrass', 'embarrassing', 'embarrassed', 'shame', 'ashamed', 'cry', 'crying', 'baby', 'coward', 'scared', 'afraid', 'fear',
  'hate', 'ugly', 'fat', 'slow', 'fail', 'failed', 'failure', 'quit', 'quitter', 'lazy', 'bad',
  // threat and harm
  'kill', 'killed', 'die', 'dead', 'death', 'destroy', 'destroyed', 'crush', 'crushed', 'smash', 'hurt', 'pain', 'blood', 'bleed', 'break', 'broke',
  'beatdown', 'punish', 'punished', 'revenge', 'payback', 'enemy', 'war', 'fight', 'attack', 'threat', 'watch your back', 'shut up', 'own you', 'owned',
  // crime, the wanted-level register this replaces
  'wanted', 'police', 'cop', 'cops', 'crime', 'steal', 'stole', 'rob', 'gun', 'weapon', 'chase', 'gang', 'jail', 'arrest',
  // money and stakes
  'bet', 'bets', 'wager', 'gamble', 'money', 'cash', 'pay', 'paid', 'prize', 'coins', 'credits', 'stake', 'stakes', 'buy',
  // who the player is
  'kid', 'kiddo', 'boy', 'girl', 'son', 'age', 'old', 'young', 'address', 'school',
  // rough words
  'damn', 'hell', 'crap', 'heck', 'freaking', 'wtf', 'omg',
];
const hit = (line: string): string | null => {
  const low = ` ${line.toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ')} `;
  return BANNED.find((w) => low.includes(` ${w} `)) ?? null;
};

describe('the sweep itself', () => {
  it('catches a banned word and passes a clean line (the control)', () => {
    expect(hit('You are trash.')).toBe('trash');
    expect(hit('I will CRUSH you!')).toBe('crush');
    expect(hit('Watch your back, okay')).toBe('watch your back');
    expect(hit('I bet you cannot.')).toBe('bet');
    expect(hit('Good game. You earned that one.')).toBeNull();
    expect(hit('You are getting better and better.')).toBeNull();   // "bet" inside a word is not the word
  });
});

describe('every line', () => {
  const everything = [...allLines(), ...REP_TIERS.map((t) => t.name), ...REP_PLACES.map((p) => p.name), ...RIVAL_CAST.flatMap((r) => [r.name, r.style])];
  it('covers every pool in the file', () => {
    const pools = [...RIVAL_AFTER.playerWon, ...RIVAL_AFTER.rivalWon, ...RIVAL_REMATCH, RIVAL_SPECIAL.settled, RIVAL_SPECIAL.eased, RIVAL_SPECIAL.welcomeBack];
    for (const pool of pools) for (const line of pool) expect(allLines()).toContain(line);
    expect(allLines().length).toBeGreaterThan(60);
  });
  it('is clean of every banned word', () => {
    const found = everything.map((line) => ({ line, word: hit(line) })).filter((x) => x.word);
    expect(found).toEqual([]);
  });
  it('is short, plain and never shouts', () => {
    for (const line of everything) {
      expect(line.trim().length, line).toBeGreaterThan(0);
      expect(line.split(/\s+/).length, line).toBeLessThanOrEqual(24);
      expect(/[A-Z]{4,}/.test(line), line).toBe(false);
      expect(line.includes('!!'), line).toBe(false);
      expect(/[’'"]/.test(line), line).toBe(false);   // plain words, no contractions to trip a young reader or a label
    }
  });
  it('a rival has a line for every heat, win or lose, and a rematch offer that names the venue', () => {
    expect(HEAT_NAMES.length).toBe(6);
    for (let h = 0; h <= 5; h++) {
      expect(RIVAL_AFTER.playerWon[h].length).toBeGreaterThanOrEqual(2);
      expect(RIVAL_AFTER.rivalWon[h].length).toBeGreaterThanOrEqual(2);
      for (const line of RIVAL_REMATCH[h]) expect(line).toContain('{venue}');
      expect(rematchLine(h, 'The Ring Hall', 'grit:1')).toContain('The Ring Hall');
      expect(rematchLine(h, 'The Ring Hall', 'grit:1')).not.toContain('{venue}');
    }
  });
  it('losing lines never gloat and winning lines never sulk: both sides thank or look ahead', () => {
    for (const pool of RIVAL_AFTER.rivalWon) for (const line of pool) expect(/\b(too easy|told you|again and again|every time)\b/i.test(line), line).toBe(false);
    expect(RIVAL_SPECIAL.eased.every((l) => /tip|closer/i.test(l))).toBe(true);
    expect(RIVAL_SPECIAL.settled.every((l) => /respect|real thing/i.test(l))).toBe(true);
  });
  it('picking a line is deterministic and stays inside its pool, at any heat', () => {
    expect(seedOf('ace:1')).toBe(seedOf('ace:1'));
    expect(afterGameLine(true, 3, 'ace:20000:4')).toBe(afterGameLine(true, 3, 'ace:20000:4'));
    for (const h of [-3, 0, 2.7, 5, 99, Number.NaN]) {
      const lvl = Math.min(5, Math.max(0, Math.floor(Number.isFinite(h) ? h : 0)));
      expect(RIVAL_AFTER.playerWon[lvl]).toContain(afterGameLine(true, h, 'x'));
      expect(RIVAL_AFTER.rivalWon[lvl]).toContain(afterGameLine(false, h, 'x'));
    }
    expect(RIVAL_SPECIAL.settled).toContain(specialLine('settled', 'ace'));
    expect(REP_COPY.record(3, 'Ace', 2)).toBe('You 3, Ace 2');
  });
});
