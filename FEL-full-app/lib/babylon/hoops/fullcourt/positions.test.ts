// five-on-five foundations (owner 2026-12-25: "Your build decides"): five players' heights and ratings in, PG / SG / SF / PF / C
// out, each once. No picker.
import { describe, it, expect } from 'vitest';
import { positionsFromBuilds, seatsFromBuilds, sizeIndex, pointIndex, SIZE_IN_PER_RATING, type PositionBuild } from './positions';
import { ROLE_IDS } from './roles';
import { NEUTRAL_ATHLETE, NEUTRAL_RATINGS, startingRatings, HEIGHT_MIN_IN, HEIGHT_MAX_IN, RATING_MIN, RATING_MAX, HOOPS_RATING_IDS, type HoopsRatings } from '../ratings';

const build = (heightIn: number, r: Partial<HoopsRatings> = {}): PositionBuild => ({ heightIn, ratings: { ...NEUTRAL_RATINGS, ...r } });
/** The builder's own starting athletes (hoops/ratings startingRatings): what a real player's build looks like. */
const made = (position: 'guard' | 'wing' | 'big', heightIn: number): PositionBuild => ({ heightIn, ratings: startingRatings(position, heightIn) });
const once = (roles: readonly string[]) => expect([...roles].sort()).toEqual([...ROLE_IDS].sort());
const mk = (seed: number) => { let s = seed >>> 0; return () => { s += 0x6D2B79F5; let r = Math.imul(s ^ (s >>> 15), 1 | s); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };

describe('positions from the build', () => {
  it('an ordinary five: the short handler runs the point, the tall finisher is the centre', () => {
    const five = [made('big', 80), made('guard', 71), made('wing', 76), made('guard', 73), made('big', 78)];
    expect(positionsFromBuilds(five)).toEqual(['C', 'PG', 'SF', 'SG', 'PF']);
    expect(seatsFromBuilds(five)).toEqual([1, 3, 2, 4, 0]);                      // who sits in PG, SG, SF, PF, C
  });
  it('FIVE IDENTICAL BUILDS: still one of each, in the order they came', () => {
    const same = Array.from({ length: 5 }, () => ({ heightIn: NEUTRAL_ATHLETE.heightIn, ratings: { ...NEUTRAL_ATHLETE.ratings } }));
    expect(positionsFromBuilds(same)).toEqual(['PG', 'SG', 'SF', 'PF', 'C']);
    expect(seatsFromBuilds(same)).toEqual([0, 1, 2, 3, 4]);
  });
  it('FIVE CENTRES: one of each; the smallest of them brings the ball up and the biggest stays at the rim', () => {
    const bigs = [made('big', 80), made('big', 80), made('big', 79), made('big', 80), made('big', 78)];
    const roles = positionsFromBuilds(bigs);
    once(roles);
    expect(roles[4]).toBe('PG'); expect(roles[2]).toBe('SG');                    // 6'6" and 6'7": the two smallest
    expect([roles[0], roles[1], roles[3]]).toEqual(['SF', 'PF', 'C']);            // three the same: the order they came
    const maxed = Array.from({ length: 5 }, () => made('big', HEIGHT_MAX_IN));
    expect(positionsFromBuilds(maxed)).toEqual(['PG', 'SG', 'SF', 'PF', 'C']);
  });
  it('five point guards: one of each too', () => {
    const smalls = Array.from({ length: 5 }, () => made('guard', HEIGHT_MIN_IN));
    expect(positionsFromBuilds(smalls)).toEqual(['PG', 'SG', 'SF', 'PF', 'C']);
  });
  it('height decides between heights; at the same height the ratings do', () => {
    expect(SIZE_IN_PER_RATING).toBe(0.1);
    expect(sizeIndex(build(76))).toBe(76);
    expect(sizeIndex(build(76, { finishing: 70, defense: 70 }))).toBeCloseTo(78, 9); expect(sizeIndex(build(76, { speed: 70, handle: 70 }))).toBeCloseTo(74, 9);
    // the same height: the finisher-defender is the centre, the quick handler a guard
    const sameHeight = [build(76, { finishing: 80, defense: 80 }), build(76), build(76, { speed: 80, handle: 80 }), build(76, { finishing: 60 }), build(76, { handle: 60 })];
    expect(positionsFromBuilds(sameHeight)).toEqual(['C', 'SF', 'PG', 'PF', 'SG']);
    // a taller man is bigger than a shorter one whatever the ratings inside the builder's range say (4 inches beats the widest lean)
    const lean = SIZE_IN_PER_RATING * (RATING_MAX - RATING_MIN);
    expect(lean).toBeLessThanOrEqual(HEIGHT_MAX_IN - HEIGHT_MIN_IN);
    expect(sizeIndex(build(80, { speed: 60, handle: 60 }))).toBeGreaterThan(sizeIndex(build(76, { finishing: 60, defense: 60 })));
  });
  it('the two guards: the one whose handle beats his shooting by more is the point', () => {
    const a = build(72, { handle: 55, shooting: 80 }), b = build(73, { handle: 80, shooting: 50 });
    expect(pointIndex(b)).toBeGreaterThan(pointIndex(a));
    expect(positionsFromBuilds([a, b, build(76), build(78), build(80)]).slice(0, 2)).toEqual(['SG', 'PG']);
    expect(positionsFromBuilds([b, a, build(76), build(78), build(80)]).slice(0, 2)).toEqual(['PG', 'SG']);
    // equal: the smaller keeps the point
    expect(positionsFromBuilds([build(73), build(72), build(76), build(78), build(80)]).slice(0, 2)).toEqual(['SG', 'PG']);
  });
  it('ANY five builds: five different positions, the same answer every time, and no build is changed', () => {
    const rng = mk(20261226);
    for (let n = 0; n < 500; n++) {
      const five = Array.from({ length: 5 }, () => {
        const ratings = {} as HoopsRatings;
        for (const id of HOOPS_RATING_IDS) ratings[id] = RATING_MIN + Math.floor(rng() * (RATING_MAX - RATING_MIN + 1));
        return { heightIn: HEIGHT_MIN_IN + Math.floor(rng() * (HEIGHT_MAX_IN - HEIGHT_MIN_IN + 1)), ratings };
      });
      const before = JSON.stringify(five);
      const roles = positionsFromBuilds(five);
      once(roles);
      expect(positionsFromBuilds(five)).toEqual(roles); expect(JSON.stringify(five)).toBe(before);
      const seats = seatsFromBuilds(five);
      expect([...seats].sort()).toEqual([0, 1, 2, 3, 4]);
      seats.forEach((who, k) => expect(roles[who]).toBe(ROLE_IDS[k]));
      // the centre is never smaller than the point guard
      expect(sizeIndex(five[seats[4]])).toBeGreaterThanOrEqual(sizeIndex(five[seats[0]]));
    }
  });
  it('a short hand fills from the point up; a bench is placed as a second five', () => {
    expect(positionsFromBuilds([])).toEqual([]);
    expect(positionsFromBuilds([build(80)])).toEqual(['PG']);
    expect(positionsFromBuilds([build(80), build(72), build(76)])).toEqual(['SF', 'PG', 'SG']);
    const ten = positionsFromBuilds(Array.from({ length: 10 }, (_, i) => build(70 + i)));
    once(ten.slice(0, 5)); once(ten.slice(5));
  });
});
