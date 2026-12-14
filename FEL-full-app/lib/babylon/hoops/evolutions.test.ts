// lane/hoops-powers: the forms are trades, the evolutions are earned and countered, the AI stays gentle at ROOKIE, the net form round-trips.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import {
  ARCHETYPES, ARCHETYPE_IDS, CHARGE, EvoSquad, KNOCKBACK_SEC, METER_FULL, MIRROR_PASS_DRAIN_SEC, NO_MODS, POWERS, POWER_IDS, TEAM_SHARE, TIER_EVO,
  aiForms, aiMistake, aiWantsEvolve, apexBlinded, evoLine, evoMomentum, evoRun, evoSec, evoSpeed, formFromRatings, formRatings, hiveTrapped, powerMods,
  scoreSettledRun, shellHolds, streakChargeK, twitchWalled,
} from './evolutions';
import { NEUTRAL_RATINGS } from './ratings';

afterEach(() => resetFeelForTests());
const squad = (opts: { startFull?: boolean } = {}) => new EvoSquad([
  { id: 'me', team: 0, arch: 'marksman', tier: 'hero', human: true }, { id: 'mate0', team: 0, arch: 'anchor', tier: 'pro' },
  { id: 'foe0', team: 1, arch: 'stopper', tier: 'pro' }, { id: 'foe1', team: 1, arch: 'slasher', tier: 'rookie' },
], opts);

describe('the forms', () => {
  it('five forms, five evolutions, one each, every name original and in capitals', () => {
    expect(ARCHETYPE_IDS).toHaveLength(5);
    expect(new Set(ARCHETYPE_IDS.map((a) => ARCHETYPES[a].power)).size).toBe(5);
    for (const p of POWER_IDS) { expect(POWERS[p].name).toMatch(/^[A-Z ]+$/); expect(POWERS[p].counter.length).toBeGreaterThan(5); expect(POWERS[p].color).toMatch(/^#[0-9a-f]{6}$/); }
    // never another game's names (the brief's list, and the words around them)
    const text = JSON.stringify({ ARCHETYPES, POWERS }).toLowerCase();
    for (const banned of ['in the zone', 'game breaker', 'gamebreaker', 'knockout', 'ankle breaker', 'takeover']) expect(text).not.toContain(banned);
  });
  it('every form is a trade: its lean adds up to 0, with a real strength and a real weakness', () => {
    for (const a of ARCHETYPE_IDS) {
      const l = ARCHETYPES[a].lean;
      expect(Object.values(l).reduce((s, v) => s + v, 0), a).toBe(0);
      expect(Math.max(...Object.values(l)), a).toBeGreaterThanOrEqual(14);
      expect(Math.min(...Object.values(l)), a).toBeLessThanOrEqual(-10);
      expect(ARCHETYPES[a].strengths.length).toBeGreaterThan(0); expect(ARCHETYPES[a].weaknesses.length).toBeGreaterThan(0);
      const ai = ARCHETYPES[a].ai;   // the AI's trade: something better and something worse than 1 / 0
      const better = [ai.jumperMistake < 1, ai.finishContestK < 1, ai.guardContestAdd > 0, ai.speedK > 1].filter(Boolean).length;
      const worse = [ai.jumperMistake > 1, ai.finishContestK > 1, ai.guardContestAdd < 0, ai.speedK < 1].filter(Boolean).length;
      expect(better, a).toBeGreaterThan(0); expect(worse, a).toBeGreaterThan(0);
    }
  });
  it('formRatings leans inside 40–90, and evoFormK 0 leaves the ratings alone', () => {
    expect(formRatings(NEUTRAL_RATINGS, 'marksman')).toEqual({ speed: 50, handle: 54, shooting: 66, finishing: 40, defense: 40 });
    expect(formRatings({ ...NEUTRAL_RATINGS, shooting: 85 }, 'marksman').shooting).toBe(90);
    expect(formRatings(NEUTRAL_RATINGS, 'stopper', 0)).toEqual(NEUTRAL_RATINGS);
  });
  it('formFromRatings reads a builder athlete: a big anchors; else the strongest rating', () => {
    expect(formFromRatings(NEUTRAL_RATINGS, 'big')).toBe('anchor');
    expect(formFromRatings({ ...NEUTRAL_RATINGS, shooting: 70 }, 'wing')).toBe('marksman');
    expect(formFromRatings({ ...NEUTRAL_RATINGS, defense: 70 }, 'guard')).toBe('stopper');
    expect(formFromRatings({ ...NEUTRAL_RATINGS, handle: 70 }, 'guard')).toBe('conductor');
    expect(formFromRatings({ ...NEUTRAL_RATINGS, finishing: 70, speed: 70 }, 'wing')).toBe('slasher');
    expect(formFromRatings(NEUTRAL_RATINGS, 'wing')).toBe('slasher');
    expect(formFromRatings(null)).toBe('slasher');
  });
  it('aiForms: seeded, distinct on a team', () => {
    expect(aiForms(7, 3)).toEqual(aiForms(7, 3));
    expect(new Set(aiForms(11, 3)).size).toBe(3);
  });
});

describe('the evolutions and their counters', () => {
  it('each power moves only its own numbers; strength 0 is the game before', () => {
    for (const p of POWER_IDS) expect(powerMods(p, 0)).toEqual(NO_MODS);
    expect(powerMods('apexSight', 1).greenK).toBeCloseTo(1.35);
    expect(powerMods('fastTwitch', 1)).toMatchObject({ speedK: 1.08, finishContestK: 0.65, greenK: 1 });
    expect(powerMods('titanShell', 1)).toMatchObject({ blockReachAddM: 0.25, guardContestAdd: 0.15, finishContestK: 0.75 });
    expect(powerMods('mirrorSkin', 1)).toMatchObject({ slideK: 1.1, pokeK: 1.2, guardContestAdd: 0.15 });
    expect(powerMods('hiveLink', 1)).toMatchObject({ assistGreenK: 1.25, passPickK: 0.65 });
    expect(powerMods('apexSight', 0.5).greenK).toBeCloseTo(1.175);
  });
  it('the counters read the floor', () => {
    expect(apexBlinded(0.5, 0.9)).toBe(true); expect(apexBlinded(0.5, -0.5)).toBe(false); expect(apexBlinded(0.3, 1)).toBe(false);
    expect(twitchWalled(1.2, 0.9, 0.4)).toBe(true); expect(twitchWalled(1.2, 0.9, 2.5)).toBe(false); expect(twitchWalled(2.4, 0.9, 0)).toBe(false);
    expect(shellHolds(2)).toBe(true); expect(shellHolds(5)).toBe(false);
    expect(hiveTrapped([1.5, 2.0, 5])).toBe(true); expect(hiveTrapped([1.5, 3])).toBe(false);
  });
  it('the streak and the overdrive never stack with an evolution', () => {
    expect(evoMomentum(1.1, true)).toBe(1); expect(evoMomentum(1.1, false)).toBe(1.1); expect(evoMomentum(0.94, false)).toBe(0.94);
    expect(evoSpeed(1.08, 1.2)).toBe(1.2); expect(evoSpeed(1, 1.2)).toBe(1.2); expect(evoSpeed(1.08, 1)).toBe(1.08);
    expect(aiMistake(1, 1.35)).toBeCloseTo(1 / 1.35); expect(aiMistake(1, 1)).toBe(1);
    expect(streakChargeK('cold')).toBe(1); expect(streakChargeK('on_fire')).toBe(1.5);
  });
});

describe('the meter (EvoSquad)', () => {
  it('fills from plays (the actor fully, his team-mates a share, the other team nothing), never past full, never on its own', () => {
    const s = squad();
    s.charge('me', 'three');
    expect(s.slot('me')!.meter).toBe(CHARGE.three);
    expect(s.slot('mate0')!.meter).toBeCloseTo(CHARGE.three * TEAM_SHARE * TIER_EVO.pro.rate);
    expect(s.slot('foe0')!.meter).toBe(0);
    s.tick(60); expect(s.slot('me')!.meter).toBe(CHARGE.three);   // time alone fills nothing
    for (let i = 0; i < 10; i++) s.charge('me', 'block');
    expect(s.slot('me')!.meter).toBe(METER_FULL); expect(s.ready('me')).toBe(true);
    expect(s.drain().filter((e) => e.kind === 'ready').map((e) => e.id)).toContain('me');
  });
  it('evolves only from a full meter, for evoSec, then ends; nothing charges while evolved', () => {
    const s = squad();
    expect(s.activate('me')).toBe(false);
    for (let i = 0; i < 10; i++) s.charge('me', 'steal');
    expect(s.activate('me')).toBe(true); expect(s.active('me')).toBe(true); expect(s.slot('me')!.meter).toBe(0);
    expect(s.mods('me').greenK).toBeCloseTo(1.35);
    s.charge('me', 'three'); expect(s.slot('me')!.meter).toBe(0);
    s.tick(evoSec() - 1); expect(s.active('me')).toBe(true);
    s.tick(1.01); expect(s.active('me')).toBe(false); expect(s.mods('me')).toEqual(NO_MODS);
    expect(s.drain().map((e) => e.kind)).toEqual(['ready', 'evolve', 'end']);
  });
  it('counters peel time: a pass against Mirror Skin, a knock-back; the other team only', () => {
    const s = squad({ startFull: true });
    expect(s.activate('foe0')).toBe(true);
    s.passCompleted(1); expect(s.slot('foe0')!.left).toBe(evoSec());   // his own team's pass: nothing
    s.passCompleted(0); expect(s.slot('foe0')!.left).toBe(evoSec() - MIRROR_PASS_DRAIN_SEC);
    s.peel('foe0', KNOCKBACK_SEC, 'KNOCKED BACK'); expect(s.slot('foe0')!.left).toBe(evoSec() - MIRROR_PASS_DRAIN_SEC - KNOCKBACK_SEC);
    s.peel('foe0', Infinity, 'END'); expect(s.active('foe0')).toBe(false);
  });
  it('ROOKIE stays gentle: slower to charge, half strength', () => {
    const s = squad({ startFull: true });
    s.activate('foe1'); s.activate('me');
    expect(s.strength('foe1')).toBe(0.5); expect(s.strength('me')).toBe(1);
    expect(TIER_EVO.rookie.rate).toBeLessThan(TIER_EVO.pro.rate);
  });
  it('the knobs: evoChargeK 0 fills nothing, evoPowerK scales strength', () => {
    setFeelUser(true); setFeelSession(null);
    setFeelOverride('hoops.evoChargeK', 0);
    const s = squad(); s.charge('me', 'block'); expect(s.slot('me')!.meter).toBe(0);
    setFeelOverride('hoops.evoPowerK', 0);
    const t = squad({ startFull: true }); t.activate('me'); expect(t.mods('me')).toEqual(NO_MODS);
  });
  it('the net form round-trips the state a drawing page shows', () => {
    const s = squad(); s.charge('me', 'three'); for (let i = 0; i < 6; i++) s.charge('foe0', 'steal'); s.activate('foe0');
    const back = EvoSquad.fromNet(s.toNet());
    expect(back.map((b) => b.id)).toEqual(['me', 'mate0', 'foe0', 'foe1']);
    expect(back[0]).toMatchObject({ arch: 'marksman', meter: CHARGE.three, left: 0 });
    expect(back[2]).toMatchObject({ arch: 'stopper', meter: 0, left: evoSec(), fired: 1 });
    expect(EvoSquad.fromNet('')).toEqual([]); expect(EvoSquad.fromNet('x:nope:1:2:3')).toEqual([]);
  });
  it('evoLine says the state', () => {
    expect(evoLine('marksman', 40, 0)).toBe('APEX SIGHT 40%');
    expect(evoLine('marksman', 100, 0)).toBe('APEX SIGHT READY');
    expect(evoLine('anchor', 0, 12.2)).toBe('TITAN SHELL 13s');
  });
});

describe('the AI evolves by its tier', () => {
  const r = (o: Partial<Parameters<typeof aiWantsEvolve>[2]> = {}) => ({ offence: true, margin: 0, toWin: 15, heldSec: 0, roll: 0.5, ...o });
  it('never for a person', () => { expect(aiWantsEvolve('hero', 'apexSight', r({ heldSec: 99, roll: 0 }))).toBe(false); });
  it('ROOKIE waits, then rarely', () => {
    expect(aiWantsEvolve('rookie', 'apexSight', r({ heldSec: 2, roll: 0 }))).toBe(false);
    expect(aiWantsEvolve('rookie', 'apexSight', r({ heldSec: 7, roll: 0.01 }))).toBe(true);
    expect(aiWantsEvolve('rookie', 'apexSight', r({ heldSec: 7, roll: 0.5 }))).toBe(false);
  });
  it('PRO plays it on its own end of the floor', () => {
    expect(aiWantsEvolve('pro', 'apexSight', r({ heldSec: 2 }))).toBe(true);
    expect(aiWantsEvolve('pro', 'apexSight', r({ heldSec: 2, offence: false }))).toBe(false);
    expect(aiWantsEvolve('pro', 'mirrorSkin', r({ heldSec: 2, offence: false }))).toBe(true);
    expect(aiWantsEvolve('pro', 'titanShell', r({ heldSec: 2, offence: false }))).toBe(true);
  });
  it('ELITE holds it for a close game', () => {
    expect(aiWantsEvolve('elite', 'apexSight', r({ margin: 8, toWin: 12, heldSec: 5 }))).toBe(false);
    expect(aiWantsEvolve('elite', 'apexSight', r({ margin: 2, toWin: 12, heldSec: 0 }))).toBe(true);
    expect(aiWantsEvolve('elite', 'apexSight', r({ margin: -8, toWin: 12 }))).toBe(true);
    expect(aiWantsEvolve('elite', 'apexSight', r({ margin: 8, toWin: 12, heldSec: 26 }))).toBe(true);
  });
});

describe('where evolutions play', () => {
  it('never in a score-settled run (a stake, a challenge, the ladder, ranked); online play keeps them', () => {
    for (const q of ['?arena=1', '?mp=x', '?c=abc', '?signature=1', '?ranked=1']) { expect(scoreSettledRun(q), q).toBe(true); expect(evoRun(q), q).toBe(false); }
    for (const q of ['', '?net=room&peer=a', '?party=1', '?tier=elite']) { expect(scoreSettledRun(q), q).toBe(false); expect(evoRun(q), q).toBe(true); }
  });
  it('earned in play only: the module reaches no wallet, store, economy or purchase code', () => {
    const src = readFileSync('lib/babylon/hoops/evolutions.ts', 'utf8');
    const imports = [...src.matchAll(/^import .* from '([^']+)'/gm)].map((m) => m[1]);
    expect(imports).toEqual(['../../feel-panel/feel', './ratings']);
    const code = src.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*\*)/.test(l)).join('\n');   // the comments say what it is NOT; the code must not reach it
    expect(code).not.toMatch(/wallet|\/store|economy|purchase|checkout|fetch\(/i);
  });
});

describe('the AI forms trade, they do not tilt', () => {
  it('across the five forms every AI trade averages to the game before (a team of forms is no better or worse on average)', () => {
    const ais = ARCHETYPE_IDS.map((a) => ARCHETYPES[a].ai);
    const mean = (f: (x: (typeof ais)[number]) => number) => ais.reduce((t, x) => t + f(x), 0) / ais.length;
    expect(Math.abs(mean((x) => x.jumperMistake) - 1)).toBeLessThanOrEqual(0.005);
    expect(Math.abs(mean((x) => x.finishContestK) - 1)).toBeLessThanOrEqual(0.005);
    expect(Math.abs(mean((x) => x.speedK) - 1)).toBeLessThanOrEqual(0.005);
    expect(Math.abs(mean((x) => x.guardContestAdd))).toBeLessThanOrEqual(0.005);
  });
});

describe('the rally charge (hoops.evoRallyK): shown, and only behind', () => {
  it('at 1 the score changes nothing; above 1 only a side 6 or more down charges faster, and it says so', () => {
    const at = (k: number | null, score: [number, number]) => {
      resetFeelForTests(); setFeelUser(true); setFeelSession(null); if (k !== null) setFeelOverride('hoops.evoRallyK', k);
      const s = squad(); s.setScore(score); s.charge('me', 'make'); s.charge('foe0', 'make');
      return { me: s.slot('me')!.meter, foe: s.slot('foe0')!.meter, rally: [s.rallying(0), s.rallying(1)] };
    };
    const even = at(null, [0, 0]);
    expect(at(null, [2, 14])).toEqual(even);   // the default: no rally
    expect(at(1.5, [5, 10])).toEqual(even);   // 5 down: not yet
    const down = at(1.5, [4, 10]);
    expect(down.me).toBeCloseTo(even.me * 1.5, 6); expect(down.foe).toBe(even.foe); expect(down.rally).toEqual([true, false]);
    const up = at(1.5, [12, 3]);
    expect(up.foe).toBeCloseTo(even.foe * 1.5, 6); expect(up.me).toBe(even.me); expect(up.rally).toEqual([false, true]);
  });
});
