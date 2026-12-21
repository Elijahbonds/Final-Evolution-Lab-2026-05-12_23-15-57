// lane/combat-hud: the three tiers' table, the pick, the fairness caps and the beat — pure.
import { describe, expect, it } from 'vitest';
import {
  FINISHER_MAX_SHARE, KEPT_NAMES, SPECIAL_MAX_SHARE, SUPER_BEAT, SUPER_DEFS, SUPER_MODES, SUPER_TIERS, ULTIMATE_MAX_SHARE, UltimateLedger,
  COMBAT_BARS2, COMBAT_CLIP_STINGERS, COMBAT_ULTIMATES, combatBars2On, combatClipStingersOn, combatUltimatesOn,
  meterAfter, pickSuper, superCall, superDamageFor, supersOf, validateSupers, type SuperAsk, type SuperDef,
} from './supers';
import { SPECIAL_ATTACK } from '../core/FightCore';
import { HITSTOP_MAX_MS } from '@/lib/a11y/reducedMotion';
import { SHOWDOWN } from '../modes/showdownRules';

const ask = (o: Partial<SuperAsk> = {}): SuperAsk => ({ stickAway: false, meter01: 0, foeHp01: 1, foeStaggered: false, inReach: true, ultimateUsed: false, ...o });

describe('supers: the table', () => {
  it('lints clean: every fighting mode has a special, a finisher and an ultimate', () => {
    expect(validateSupers()).toEqual([]);
    for (const m of SUPER_MODES) for (const t of SUPER_TIERS) expect(supersOf(m)[t].tier).toBe(t);
    expect(SUPER_MODES).not.toContain('physics_arena');   // frozen (OWNER-DECISIONS 2026-12-03)
  });

  it('names: a [PLACEHOLDER] court word, or a super the mode already shipped', () => {
    for (const d of SUPER_DEFS) expect(d.name.startsWith('[PLACEHOLDER] ') || KEPT_NAMES.has(d.name), d.id).toBe(true);
    expect(supersOf('karate_vs').ultimate.name).toBe(SPECIAL_ATTACK.label);   // the DRAGON is Karate VS's ultimate, as shipped
    expect(supersOf('showdown').ultimate.damage).toBe(SHOWDOWN.ultDmg);       // Showdown's ultimate keeps its 38
    expect(supersOf('karate_vs').ultimate.damage).toBe(SPECIAL_ATTACK.dmg);    // and the DRAGON its 26
    expect(superCall(supersOf('duel').special)).toBe('BASELINE CUT');
    expect(superCall(supersOf('karate_vs').ultimate)).toBe('DRAGON');
  });

  it('the lint catches a name from another game, a free special, an ultimate over the cap and a finisher that does not finish', () => {
    const base = supersOf('duel');
    const bad = (d: Partial<SuperDef>, tier: 'special' | 'finisher' | 'ultimate') => validateSupers(SUPER_DEFS.map((x) => (x.id === base[tier].id ? { ...x, ...d } : x)));
    expect(bad({ name: '[PLACEHOLDER] Kamehameha' }, 'special').join()).toMatch(/another game/);
    expect(bad({ name: '[PLACEHOLDER] Ankle Breaker' }, 'special').join()).toMatch(/another game/);
    expect(bad({ name: 'Full-Court Press' }, 'ultimate').join()).toMatch(/PLACEHOLDER/);
    expect(bad({ cost01: 0 }, 'special').join()).toMatch(/part of the meter/);
    expect(bad({ damage: 45 }, 'ultimate').join()).toMatch(/one ultimate/);
    expect(bad({ damage: 10 }, 'finisher').join()).toMatch(/covers its threshold/);
    expect(validateSupers(SUPER_DEFS.filter((x) => x.id !== 'karate.finisher')).join()).toMatch(/karate: no finisher/);
  });

  it('fairness caps: no special over 20, no ultimate over 40, no finisher over 30 (of 100 health)', () => {
    for (const d of SUPER_DEFS) {
      const cap = d.tier === 'ultimate' ? ULTIMATE_MAX_SHARE : d.tier === 'special' ? SPECIAL_MAX_SHARE : FINISHER_MAX_SHARE;
      expect(d.damage / 100, d.id).toBeLessThanOrEqual(cap);
      expect(superDamageFor(d, 100), d.id).toBe(d.damage);
      expect(superDamageFor(d, 900), d.id).toBeLessThanOrEqual(Math.round(900 * cap));   // a boss's pool: the same share
    }
  });
});

describe('supers: the pick (HEAVY read by context)', () => {
  it('nothing on a plain heavy: no meter, a healthy foe, the stick neutral', () => {
    expect(pickSuper('karate_vs', ask())).toBeNull();
    expect(pickSuper('karate_vs', ask({ meter01: 0.9 }))).toBeNull();   // a near-full meter is still a plain heavy
  });
  it('the special: the stick pulled back with enough meter; not without', () => {
    expect(pickSuper('duel', ask({ stickAway: true, meter01: 0.4 }))?.tier).toBe('special');
    expect(pickSuper('duel', ask({ stickAway: true, meter01: 0.39 }))).toBeNull();
    expect(pickSuper('duel', ask({ stickAway: true, meter01: 1 }))?.tier).toBe('special');   // pulled back at a full meter: save the ultimate
  });
  it('the ultimate: a full meter, once (the ledger), and the mode\'s licence', () => {
    expect(pickSuper('showdown', ask({ meter01: 1 }))?.tier).toBe('ultimate');
    expect(pickSuper('showdown', ask({ meter01: 1, ultimateUsed: true }))).toBeNull();
    expect(pickSuper('karate_vs', ask({ meter01: 1, ultimateLicensed: false }))).toBeNull();
  });
  it('the finisher: low AND staggered AND in reach, and it wins over the rest', () => {
    expect(pickSuper('karate_vs', ask({ foeHp01: 0.2, foeStaggered: true }))?.tier).toBe('finisher');
    expect(pickSuper('karate_vs', ask({ foeHp01: 0.2, foeStaggered: true, meter01: 1, stickAway: true }))?.tier).toBe('finisher');
    expect(pickSuper('karate_vs', ask({ foeHp01: 0.2 }))).toBeNull();                                   // not staggered
    expect(pickSuper('karate_vs', ask({ foeHp01: 0.5, foeStaggered: true }))).toBeNull();              // not low
    expect(pickSuper('karate_vs', ask({ foeHp01: 0.2, foeStaggered: true, inReach: false }))).toBeNull();
    expect(pickSuper('karate_vs', ask({ foeHp01: 0, foeStaggered: true }))).toBeNull();                 // already down
  });
  it('the meter: a special spends its share, an ultimate empties it, a finisher spends nothing', () => {
    const s = supersOf('karate_vs');
    expect(meterAfter(s.special, 100, 100)).toBe(60);
    expect(meterAfter(s.special, 50, 100)).toBe(10);
    expect(meterAfter(s.ultimate, 100, 100)).toBe(0);
    expect(meterAfter(s.finisher, 70, 100)).toBe(70);
    expect(meterAfter(supersOf('adventure').special, 0.5, 1)).toBeCloseTo(0.1);
  });
  it('the ledger: an ultimate per key, cleared each round', () => {
    const l = new UltimateLedger();
    l.spend('me');
    expect(l.spent('me')).toBe(true);
    expect(l.spent('foe')).toBe(false);
    l.spend('p1>boss');
    expect(l.count).toBe(2);
    l.newRound();
    expect(l.spent('me')).toBe(false);
  });
});

describe('supers: the beat and the switches', () => {
  it('a bigger tier is a bigger beat; only the finisher and the ultimate swing the camera and flash', () => {
    expect(SUPER_BEAT.special.hitStopMs).toBeLessThan(SUPER_BEAT.finisher.hitStopMs);
    expect(SUPER_BEAT.finisher.hitStopMs).toBeLessThanOrEqual(SUPER_BEAT.ultimate.hitStopMs);
    for (const t of SUPER_TIERS) expect(SUPER_BEAT[t].hitStopMs, t).toBeLessThanOrEqual(HITSTOP_MAX_MS);   // the repo cap (JuiceKit clamps to it anyway)
    expect(SUPER_BEAT.special.swing || SUPER_BEAT.special.impactFrame).toBe(false);
    expect(SUPER_BEAT.ultimate.swing && SUPER_BEAT.ultimate.impactFrame).toBe(true);
    for (const t of SUPER_TIERS) expect(SUPER_BEAT[t].hitStopMs).toBeLessThanOrEqual(150);   // a hit-stop, never a pause
  });
  it('every switch reads its constant with the panel closed; the stingers ship 0', () => {
    expect(combatBars2On()).toBe(COMBAT_BARS2 >= 0.5);
    expect(combatUltimatesOn()).toBe(COMBAT_ULTIMATES >= 0.5);
    expect(combatClipStingersOn()).toBe(false);
    expect(COMBAT_CLIP_STINGERS).toBe(0);
  });
  it('only ultimates carry a stinger slot, one file per ultimate id', () => {
    for (const d of SUPER_DEFS) expect(!!d.stinger, d.id).toBe(d.tier === 'ultimate');
  });
});
