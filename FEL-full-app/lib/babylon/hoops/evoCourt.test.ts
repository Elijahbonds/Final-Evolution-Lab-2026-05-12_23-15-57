// lane/hoops-powers: the mode's court — every read is the game before when off, the card and the forms on, the AI's evolve reads,
// the counters, the HUD fields and the net page's view of them.
import { afterEach, describe, expect, it } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import { EvoCourt, formedRun } from './evoCourt';
import { METER_FULL, POWERS, APEX_GREEN } from './evolutions';
import { RULE_CARDS, seedOf } from './ruleCards';
import { makeCup, type Cup } from '../../hoops/lastForm';
import { TODAY_RUN, type RatedRun } from './ratedPlay';
import { hudForSide } from '../../net/perspective';
import { LocalInputSource } from '../core/PlayerSlot';

afterEach(() => resetFeelForTests());

const court = (over: Partial<ConstructorParameters<typeof EvoCourt>[0]> = {}) =>
  new EvoCourt({ mode: '3v3', tier: 'pro', search: '', seed: 7, heroForm: 'marksman', cardsPicked: false, ...over });
const fill = (c: EvoCourt, id: string) => { for (let i = 0; i < 12; i++) c.play(id, 'block'); };

describe('EvoCourt off: the game before, read for read', () => {
  it('a score-settled run has no evolutions and no card', () => {
    for (const q of ['?arena=1', '?mp=1', '?c=abc', '?signature=1', '?ranked=1']) {
      const c = new EvoCourt({ mode: '3v3', tier: 'elite', search: q, seed: 3, heroForm: 'slasher', cardsPicked: true });
      expect(c.on).toBe(false); expect(c.card).toBe(null);
      expect(c.points(3)).toBe(3); expect(c.points(2, true)).toBe(2); expect(c.target(21)).toBe(21);
      expect(c.greenK('me', 0, 1).k).toBe(1); expect(c.finishK('foe0', 1, null).k).toBe(1); expect(c.aiMistake('foe0', 1.3, 0.4, 1).m).toBe(1.3);
      expect(c.speedK('foe1')).toBe(1); expect(c.slideK('me')).toBe(1); expect(c.pokeK('foe2')).toBe(1); expect(c.blockAddM('me', 1)).toBe(0);
      expect(c.guardAdd([{ id: 'foe0', distToShooter: 1, distToRim: 1 }]).add).toBe(0); expect(c.passPickK('me')).toBe(1);
      expect(c.tick(1, { offTeam: 0, score: [0, 0], target: 21, roll: () => 0 })).toEqual([]);
      expect(c.evolve('me')).toBe(false);
    }
  });
  it('hoops.evoOn 0 and hoops.ruleCardsOn 0 turn each off', () => {
    setFeelUser(true); setFeelSession(null);
    setFeelOverride('hoops.evoOn', 0); setFeelOverride('hoops.ruleCardsOn', 0);
    const c = court({ cardsPicked: true });
    expect(c.on).toBe(false); expect(c.card).toBe(null); expect(c.hud(true)).toEqual({ ruleCard: '' });
  });
  it('the player switching cards off keeps the evolutions', () => {
    const c = court({ cardsPicked: false });
    expect(c.on).toBe(true); expect(c.card).toBe(null);
  });
});

describe('EvoCourt on', () => {
  it('the same seed deals the same card and the same AI forms (host and guest agree)', () => {
    const a = court({ cardsPicked: true, seed: 99 }), b = court({ cardsPicked: true, seed: 99 });
    expect(a.card?.id).toBe(b.card?.id);
    expect(['mate0', 'mate1', 'foe0', 'foe1', 'foe2'].map((id) => a.formOf(id))).toEqual(['mate0', 'mate1', 'foe0', 'foe1', 'foe2'].map((id) => b.formOf(id)));
    expect(a.formOf('me')).toBe('marksman');
    expect([a.formOf('mate0'), a.formOf('mate1')]).not.toContain('marksman');   // my mates are other forms
  });
  it('the hero form comes from the pick, else his ratings, else the Slasher', () => {
    expect(court({ heroForm: null, heroRatings: { speed: 50, handle: 50, shooting: 80, finishing: 50, defense: 50 } }).heroForm).toBe('marksman');
    expect(court({ heroForm: null, heroRatings: null }).heroForm).toBe('slasher');
    expect(court({ heroForm: null, heroPosition: 'big' }).heroForm).toBe('anchor');
  });
  it('a card prices the buckets and moves the target', () => {
    const c = court({ cardsPicked: true });
    const card = c.card!;
    expect(c.points(3)).toBe(card.three); expect(c.points(2)).toBe(card.two); expect(c.points(2, true)).toBe(card.dunk);
    expect(c.target(21)).toBe(Math.max(5, Math.round(21 * card.targetK)));
    expect(Object.keys(RULE_CARDS)).toContain(card.id);
  });
  it('plays charge, the press evolves only when full, and the power reads come on', () => {
    const c = court();
    expect(c.evolve('me')).toBe(false);
    fill(c, 'me');
    expect(c.ready('me')).toBe(true);
    expect(c.evolve('me')).toBe(true);
    expect(c.active('me')).toBe(true);
    expect(c.colorOf('me')).toBe(POWERS.apexSight.color);
    expect(c.greenK('me', 0.1, -1).k).toBeCloseTo(1 + APEX_GREEN, 6);   // open: the green opens
    const blind = c.greenK('me', 0.6, 0.9);                              // a hand in his eyes from in front: shut
    expect(blind.k).toBe(1); expect(blind.blinded).toBe(true);
  });
  it('a strip knocks an evolved man back; the tick runs his clock down', () => {
    const c = court();
    fill(c, 'me'); c.evolve('me');
    const left0 = c.squad!.slot('me')!.left;
    c.knock('me');
    expect(c.squad!.slot('me')!.left).toBeLessThan(left0);
    c.tick(100, { offTeam: 0, score: [0, 0], target: 21, roll: () => 1 });
    expect(c.active('me')).toBe(false);
  });
  it('the AI evolves on its own read (an ELITE rival when the game is close), never the human', () => {
    const c = court({ tier: 'elite' });
    for (const id of ['foe0', 'foe1', 'foe2']) fill(c, id);
    const ev = c.tick(0.1, { offTeam: 1, score: [10, 10], target: 21, roll: () => 0.5 });
    expect(ev.some((e) => e.kind === 'evolve' && e.id.startsWith('foe'))).toBe(true);
    fill(c, 'me');
    c.tick(30, { offTeam: 0, score: [10, 10], target: 21, roll: () => 0 });
    expect(c.active('me')).toBe(false);   // only the press evolves the player
  });
  it('hoops.evoAiOn 0: the AI never evolves', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('hoops.evoAiOn', 0);
    const c = court({ tier: 'elite' });
    for (const id of ['foe0', 'foe1', 'foe2']) fill(c, id);
    expect(c.tick(1, { offTeam: 1, score: [10, 10], target: 21, roll: () => 0 }).filter((e) => e.kind === 'evolve')).toEqual([]);
  });
  it('the HUD: my line, the trait, the teams, the wire — and an opponent page reads the teams swapped and never my own', () => {
    const c = court({ cardsPicked: true });
    const h = c.hud(true)!;
    expect(h.ruleCard).toBe(c.card!.id);
    expect(String(h.evoMe)).toMatch(c.card!.startFull ? /^APEX SIGHT READY$/ : /^APEX SIGHT \d+%$/);   // PRIMORDIAL START deals every meter full
    expect(h.evoMeForm).toBe('MARKSMAN');
    expect(String(h.evoMeTrait)).toMatch(/^\+.+ · −.+$/);
    expect(String(h.evoUs).split(';')).toHaveLength(2);
    expect(String(h.evoThem).split(';')).toHaveLength(3);
    expect(c.hud()).toBe(null);   // nothing new
    const theirs = hudForSide(h, false);
    expect(theirs.evoUs).toBe(h.evoThem); expect(theirs.evoThem).toBe(h.evoUs);
    expect(Object.keys(theirs).some((k) => k.startsWith('evoMe'))).toBe(false);
    expect(theirs.ruleCard).toBe(h.ruleCard);
    expect(hudForSide(h, true).evoUs).toBe(h.evoUs);
  });
  it('the 1v1 court is me and the rival', () => {
    const c = new EvoCourt({ mode: '1v1', tier: 'pro', search: '', seed: 5, heroForm: 'stopper', cardsPicked: false });
    expect(c.squad!.slots.map((s) => s.id)).toEqual(['me', 'foe']);
    expect(c.teamOf('foe')).toBe(1);
    expect(METER_FULL).toBe(100);
  });
});

describe('formedRun: the form is a lean on the ratings', () => {
  it('a guest gets the neutral athlete leaned; a rating-free run is untouched', () => {
    const guest: RatedRun = { ...TODAY_RUN, why: 'guest' };
    const leaned = formedRun(guest, 'marksman', '');
    expect(leaned.tuning.greenScale).toBeGreaterThan(TODAY_RUN.tuning.greenScale);
    expect(leaned.tuning.finishContestScale).toBeGreaterThan(TODAY_RUN.tuning.finishContestScale);   // the weakness: soft at the rim
    const free: RatedRun = { ...TODAY_RUN, why: 'ratingFree' };
    expect(formedRun(free, 'marksman', '')).toBe(free);
    expect(formedRun(guest, 'marksman', '?arena=1')).toBe(guest);
  });
});

describe('the EVOLVE press rides the slot', () => {
  it('L3 sets intent.evolve for one poll; every other intent is as before', () => {
    const src = new LocalInputSource();
    expect('evolve' in src.poll()).toBe(false);
    src.feed({ t: 'button', btn: 'LS', pressed: true });
    expect(src.poll().evolve).toBe(true);
    expect('evolve' in src.poll()).toBe(false);
  });
});

describe('the bracket hook', () => {
  it('the same seed deals each round its own card, from the spec or the link\'s ?round=', () => {
    const cards = [0, 1, 2, 3, 4, 5].map((round) => court({ cardsPicked: true, seed: 41, round }).card!.id);
    expect(new Set(cards).size).toBeGreaterThan(1);
    expect(court({ cardsPicked: true, seed: 41, search: '?round=3' }).card!.id).toBe(cards[3]);
  });
});

describe('the real bracket (Last Form Standing): a cup game deals its round\'s card', () => {
  afterEach(() => { delete (globalThis as { window?: unknown }).window; });
  const stored = (cup: Cup) => { (globalThis as { window?: unknown }).window = { sessionStorage: { getItem: () => JSON.stringify(cup), setItem: () => {}, removeItem: () => {} } }; };
  it('?cup=&m= reads the stored cup: its seed, the match\'s round; the same game deals the same card on every replay', () => {
    const cup = makeCup({ id: 'lfEvo', mode: 'threevthree', size: 4, humans: [{ name: 'Eli' }], tier: 'pro', seed: 3 });
    const final = cup.matches.findIndex((m) => m.round === 1);
    cup.matches[final] = { ...cup.matches[final], a: 't1', b: 't2' };   // both semis played: the final is open
    stored(cup);
    const semi = court({ cardsPicked: true, seed: undefined, search: '?cup=lfEvo&m=0' });
    const fin = court({ cardsPicked: true, seed: undefined, search: `?cup=lfEvo&m=${final}` });
    expect(semi.seed).toBe(seedOf('cup:lfEvo'));
    expect([semi.round, fin.round]).toEqual([0, 1]);
    expect(semi.card!.id).toBe(court({ cardsPicked: true, seed: seedOf('cup:lfEvo'), round: 0 }).card!.id);
    expect(fin.card!.id).toBe(court({ cardsPicked: true, seed: seedOf('cup:lfEvo'), round: 1 }).card!.id);
    expect(court({ cardsPicked: true, seed: undefined, search: `?cup=lfEvo&m=${final}` }).card!.id).toBe(fin.card!.id);
  });
  it('another cup\'s link, an online cup or no storage: a single game\'s seed, round 0', () => {
    const cup = makeCup({ id: 'lfEvo', mode: 'threevthree', size: 4, humans: [{ name: 'Eli' }], tier: 'pro', seed: 3 });
    stored(cup);
    expect(court({ seed: undefined, search: '?cup=other&m=0&seed=9' }).round).toBe(0);
    expect(court({ seed: undefined, search: '?cup=other&m=0&seed=9' }).seed).toBe(court({ seed: undefined, search: '?seed=9' }).seed);
    stored({ ...cup, online: true });
    expect(court({ seed: undefined, search: '?cup=lfEvo&m=0&seed=9' }).seed).toBe(court({ seed: undefined, search: '?seed=9' }).seed);
    delete (globalThis as { window?: unknown }).window;
    expect(court({ seed: undefined, search: '?cup=lfEvo&m=0&seed=9' }).round).toBe(0);
  });
});

describe('the banners fit a phone', () => {
  it('every evolve, ready, counter and end line is 36 characters or fewer (the banner draws ~15 px a character: a 732 px phone holds ~47; the rig clipped the old 52)', () => {
    const c = court();
    const lines: string[] = [];
    for (const id of ['me', 'mate0', 'foe0', 'foe1', 'foe2']) {
      for (const p of Object.keys(POWERS) as (keyof typeof POWERS)[]) {
        for (const e of [{ kind: 'evolve' }, { kind: 'ready' }, { kind: 'end' }, { kind: 'counter', counter: POWERS[p].counterName, sec: Infinity }, { kind: 'counter', counter: POWERS[p].counterName, sec: 6 }, { kind: 'counter', counter: 'KNOCKED BACK', sec: 0 }] as const) {
          const l = c.banner({ id, power: p, ...e });
          if (l) lines.push(l);
        }
      }
    }
    expect(lines.length).toBeGreaterThan(20);
    for (const l of lines) expect(l.length, l).toBeLessThanOrEqual(36);
  });
});

describe('the booth hook (lane/hoops-sound: mic.pbp)', () => {
  it('my moments and theirs reach the booth from my side; a team-mate\'s and their meters stay with the banner', () => {
    const c = court();
    expect(c.pbpOf({ kind: 'ready', id: 'me', power: 'apexSight' })).toEqual({ kind: 'evo.ready', side: 'us', power: 'APEX SIGHT' });
    expect(c.pbpOf({ kind: 'ready', id: 'foe0', power: 'hiveLink' })).toBeNull();
    expect(c.pbpOf({ kind: 'evolve', id: 'me', power: 'apexSight' })).toMatchObject({ kind: 'evo.on', side: 'us' });
    expect(c.pbpOf({ kind: 'evolve', id: 'foe1', power: 'titanShell' })).toMatchObject({ kind: 'evo.on', side: 'them' });
    expect(c.pbpOf({ kind: 'evolve', id: 'mate0', power: 'hiveLink' })).toBeNull();
    // a counter is told from the side that played it; a knock-back from the side that lost the form
    expect(c.pbpOf({ kind: 'counter', id: 'foe0', power: 'apexSight', counter: 'HAND IN THE EYES', sec: 0 })).toMatchObject({ kind: 'evo.counter', side: 'us' });
    expect(c.pbpOf({ kind: 'counter', id: 'me', power: 'apexSight', counter: 'HAND IN THE EYES', sec: 0 })).toMatchObject({ kind: 'evo.counter', side: 'them' });
    expect(c.pbpOf({ kind: 'counter', id: 'me', power: 'apexSight', counter: 'KNOCKED BACK', sec: 6 })).toMatchObject({ kind: 'evo.knocked', side: 'us' });
    expect(c.pbpOf({ kind: 'counter', id: 'foe2', power: 'fastTwitch', counter: 'KNOCKED BACK', sec: 6 })).toMatchObject({ kind: 'evo.knocked', side: 'them' });
    expect(c.pbpOf({ kind: 'end', id: 'me', power: 'apexSight' })).toMatchObject({ kind: 'evo.end', side: 'us' });
    expect(c.pbpOf({ kind: 'end', id: 'foe0', power: 'apexSight' })).toBeNull();
  });
});
