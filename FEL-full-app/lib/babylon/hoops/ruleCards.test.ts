// lane/hoops-powers: the house rules — seeded (every page agrees), off where scores are compared, and the points / target they set.
import { afterEach, describe, expect, it } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import { RULE_CARDS, RULE_CARD_IDS, cardPoints, cardPointsFor, cardTarget, deckFor, ruleCardFor, ruleCardsRun, runSeed, seedOf } from './ruleCards';

afterEach(() => resetFeelForTests());

describe('rule cards', () => {
  it('the same seed and round always draw the same card; rounds differ; every card is reachable', () => {
    for (const seed of [7, 11, 13, 17, 23]) expect(ruleCardFor(seed).id).toBe(ruleCardFor(seed).id);
    const seen = new Set<string>();
    for (let s = 0; s < 400; s++) seen.add(ruleCardFor(s).id);
    expect([...seen].sort()).toEqual([...RULE_CARD_IDS].sort());
    const rounds = new Set([1, 2, 3, 4].map((r) => ruleCardFor(99, r).id));
    expect(rounds.size).toBeGreaterThan(1);   // a bracket's rounds are not all one rule
  });
  it('a room code seeds every page alike', () => {
    expect(seedOf('ROOM42')).toBe(seedOf('ROOM42')); expect(seedOf('ROOM42')).not.toBe(seedOf('ROOM43'));
    expect(runSeed('?net=ROOM42&peer=a')).toBe(seedOf('ROOM42'));
    expect(runSeed('?net=ROOM42&peer=b')).toBe(seedOf('ROOM42'));
    expect(runSeed('?seed=13')).toBe(13);
    expect(runSeed('', () => 5)).toBe(5);
  });
  it('points and targets: today without a card; each card as its line says', () => {
    expect(cardPoints(null, { three: true })).toBe(3); expect(cardPoints(null, { three: false, dunk: true })).toBe(2);
    expect(cardPointsFor(RULE_CARDS.longRange, 3)).toBe(4); expect(cardPointsFor(RULE_CARDS.longRange, 2)).toBe(2);
    expect(cardPointsFor(RULE_CARDS.rimQuake, 2, true)).toBe(4); expect(cardPointsFor(RULE_CARDS.rimQuake, 3)).toBe(3);
    expect(cardPointsFor(RULE_CARDS.onesAndTwos, 3)).toBe(2); expect(cardPointsFor(RULE_CARDS.onesAndTwos, 2)).toBe(1); expect(cardPointsFor(RULE_CARDS.onesAndTwos, 2, true)).toBe(1);
    expect(cardTarget(RULE_CARDS.onesAndTwos, 21)).toBe(15); expect(cardTarget(RULE_CARDS.shortGame, 21)).toBe(14); expect(cardTarget(RULE_CARDS.shortGame, 11)).toBe(7);
    expect(cardTarget(null, 21)).toBe(21); expect(cardPointsFor(null, 3)).toBe(3);
    for (const id of RULE_CARD_IDS) expect(RULE_CARDS[id].title).toMatch(/^[A-Z ]+$/);
  });
  it('without evolutions the evolution cards are not dealt', () => {
    const d = deckFor(false);
    expect(d).not.toContain('evoSurge'); expect(d).not.toContain('primordial'); expect(d).not.toContain('lockdownNight');
    for (let s = 0; s < 200; s++) expect(d).toContain(ruleCardFor(s, 0, d).id);
  });
  it('dealt only with the knob, the player setting and not in a score-settled run', () => {
    expect(ruleCardsRun('', true)).toBe(true);
    expect(ruleCardsRun('', false)).toBe(false);
    expect(ruleCardsRun('?arena=1', true)).toBe(false); expect(ruleCardsRun('?c=x', true)).toBe(false);
    expect(ruleCardsRun('?net=r&peer=a', true)).toBe(true);
    setFeelUser(true); setFeelSession(null); setFeelOverride('hoops.ruleCardsOn', 0);
    expect(ruleCardsRun('', true)).toBe(false);
  });
});
