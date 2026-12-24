// lane/combat-hud (owner 2026-12-17: specials, finishers, ultimates): the bot fights the brief asks for — "fair: a bot match must not
// end on one ultimate". Headless, on the code that ships:
//   - the story's and the BR's A2 combat (createCombatSystem, the real press → swing → resolve → applyHit, A3's meter spend): bots mash
//     with full meters against each other; no fighter goes from full health to down on one ultimate, an ultimate is thrown once per
//     foe, a finisher only ever lands on a low, staggered body, and the meter is spent by A3 (the field's owner) on the blow;
//   - the duels (Karate VS, Mixed Combat, Duel, Showdown): every ultimate is under every rival's powered body at every tier, and under
//     the player's 100, so a round cannot end on one from full — and a full-meter bot taking every super it is offered over a round
//     needs more than its one ultimate to finish it.
import { describe, expect, it } from 'vitest';
import { setFeelOverride, resetFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { createCombatSystem, seededRng, type SuperEvent } from '@/lib/babylon/adventure/combat';
import { createArena, makeActor } from '@/lib/babylon/adventure/combat/testArena';
import { createStatsSystem, statsSetupForParty } from '@/lib/babylon/adventure/stats';
import { emptyAdventureSave, type DamageEvent } from '@/lib/babylon/adventure/contracts';
import { makeActor as makeRigActor, makeRig } from '@/lib/babylon/adventure/partner/testRig';
import { RIVAL_POWER_BASE, RIVAL_TIER_POWER, rivalPower } from '@/lib/babylon/core/FightCore';
import { SUPER_MODES, pickSuper, superById, superDamageFor, supersOf, UltimateLedger, type SuperMode } from './supers';

const withKnobs = <T,>(v: Record<string, number>, f: () => T): T => {
  setFeelUser(true); setFeelSession(null);
  for (const [k, x] of Object.entries(v)) setFeelOverride(k, x);
  try { return f(); } finally { for (const k of Object.keys(v)) resetFeelOverride(k); setFeelUser(false); }
};

/** Two bots, one each side, a minute of mashing with the meters kept topped up (the worst case for a one-shot). */
function storyBrawl(mode: 'adventure' | 'adventure_br', seed: number) {
  const ar = createArena();
  const combat = createCombatSystem({ seed, supers: mode });
  const a = ar.add(makeActor('a', { x: 0, z: 0 }, { hp: 400, team: 1, level: 8 }));
  const b = ar.add(makeActor('b', { x: 0, z: 1.6 }, { hp: 400, team: 2, level: 8, facingYaw: Math.PI }));
  const ev: SuperEvent[] = [];
  const kos: { who: string; viaUlt: boolean; hpBefore: number }[] = [];
  const hpBefore = new Map<string, number>([['a', a.stats.hp.cur], ['b', b.stats.hp.cur]]);
  const ults = new Map<string, number>();
  const finisherOn: number[] = [];
  ar.bus.on('damage', (e) => {
    const sup = e.via?.startsWith('super:') ? superById(e.via.slice(6)) : undefined;
    const t = ar.actors.get(e.targetId)!;
    if (sup?.tier === 'finisher' && e.outcome === 'hit') finisherOn.push((t.stats.hp.cur + e.amount) / t.stats.hp.max);
    if (t.stats.hp.cur <= 0) kos.push({ who: t.id, viaUlt: sup?.tier === 'ultimate', hpBefore: hpBefore.get(t.id) ?? 0 });
  });
  const rng = seededRng(seed);
  for (let k = 0; k < 60 * 60; k++) {
    for (const [me, foe] of [[a, b], [b, a]] as const) {
      hpBefore.set(foe.id, foe.stats.hp.cur);
      if (k % 20 === 0) me.stats.special = 1;   // the meter, topped up (A3's regen stood in for)
      const i = ar.input(me.id);
      const dx = foe.pos.x - me.pos.x, dz = foe.pos.z - me.pos.z, d = Math.hypot(dx, dz) || 1;
      const r = rng();
      const away = r < 0.3;
      i.move.x = (away ? -dx : dx) / d * (d > 1.2 || away ? 1 : 0); i.move.y = -((away ? -dz : dz) / d) * (d > 1.2 || away ? 1 : 0);
      i.attackLight = r > 0.3 && r < 0.36; i.attackHeavy = r > 0.36 && r < 0.42;
      i.lock = k === 0;
    }
    ar.step([combat], 1, { aiInputs: [combat.aiInputs], moveLockOf: combat.moveLockOf, takeWarp: combat.takeWarp });
    for (const e of combat.drainSupers(ev)) if (e.phase === 'start' && superById(e.id)?.tier === 'ultimate') ults.set(`${e.actorId}>${e.targetId}`, (ults.get(`${e.actorId}>${e.targetId}`) ?? 0) + 1);
    ev.length = 0;
    if (a.stats.hp.cur <= 0 || b.stats.hp.cur <= 0) break;
  }
  return { kos, ults, finisherOn, a, b };
}

describe('the supers in a bot fight (lane/combat-hud)', () => {
  for (const mode of ['adventure', 'adventure_br'] as const) {
    it(`${mode}: no fight ends on one ultimate, one ultimate per foe, finishers only on the low and staggered`, () => withKnobs({ 'combat.ultimates': 1 }, () => {
      let thrown = 0;
      for (let seed = 1; seed <= 6; seed++) {
        const r = storyBrawl(mode, seed);
        for (const ko of r.kos) expect(ko.viaUlt && ko.hpBefore >= 400 * 0.999, `${mode} seed ${seed}: ${ko.who} down from full on one ultimate`).toBe(false);
        for (const [k, n] of r.ults) expect(n, `${mode} seed ${seed}: ${k} threw ${n} ultimates`).toBe(1);
        for (const h of r.finisherOn) expect(h).toBeLessThanOrEqual((supersOf(mode).finisher.finisherHp01 ?? 0) + 1e-6);
        thrown += r.ults.size;
      }
      expect(thrown, 'the bots never reached an ultimate: the fight did not exercise it').toBeGreaterThan(0);
    }));
  }

  it('the meter is A3\'s: a special spends its share and an ultimate the lot, on its blow, once per swing', () => {
    const rig = makeRig();
    const p = rig.add(makeRigActor('p1', 'player', 0));
    rig.add(makeRigActor('q1', 'partner', 0, { x: 1 }));
    rig.add(makeRigActor('m1', 'monster', -1, { z: 3 }, 1e6));
    const stats = createStatsSystem({ actors: statsSetupForParty({ save: emptyAdventureSave(0), playerId: 'p1', partnerId: 'q1', band: 'PRIMED' }) });
    rig.step([stats]);
    const ev = (via: string, t: number, outcome: DamageEvent['outcome'] = 'hit'): DamageEvent => ({
      tSec: t, sourceId: 'p1', targetId: 'm1', amount: 10, source: 'strike', element: null, outcome, staminaDamage: 0, poiseDamage: 0, staggerSec: 0, launch: false, knockback: null, via,
    });
    p.stats.special = 1;
    rig.bus.emit('damage', ev('super:adventure.special', 1));
    expect(p.stats.special).toBeGreaterThan(0.55); expect(p.stats.special).toBeLessThan(0.65);   // 1 − 0.4, plus the blow's own gain
    const after = p.stats.special;
    rig.bus.emit('damage', ev('super:adventure.special', 1));   // the same swing's second body: paid once
    expect(p.stats.special).toBeGreaterThanOrEqual(after);
    rig.bus.emit('damage', ev('super:adventure.finisher', 2));   // a finisher is free
    expect(p.stats.special).toBeGreaterThanOrEqual(after);
    p.stats.special = 1;
    rig.bus.emit('damage', ev('super:adventure.ultimate', 3, 'blocked'));   // no blow, no spend
    expect(p.stats.special).toBeGreaterThan(0.99);
    rig.bus.emit('damage', ev('super:adventure.ultimate', 4));
    expect(p.stats.special).toBe(0);
  });

  it('off (combat.ultimates 0 and the mode\'s own gate 0): a heavy is a heavy — no super is ever armed', () => {
    const r = withKnobs({ 'combat.supersAdventure': 0 }, () => storyBrawl('adventure', 3));   // lane/fight-b: the story's own gate ships 1
    expect(r.ults.size).toBe(0);
    expect(r.finisherOn).toEqual([]);
  });

  it('the duels: every ultimate is under every rival\'s powered body and under your 100, at every tier', () => {
    const base: Record<string, number> = { karate_vs: RIVAL_POWER_BASE.karateVs, mixedcombat: RIVAL_POWER_BASE.mixedcombat, duel: RIVAL_POWER_BASE.duel, showdown: RIVAL_POWER_BASE.showdown };
    for (const mode of ['karate_vs', 'mixedcombat', 'duel', 'showdown'] as SuperMode[]) {
      const u = supersOf(mode).ultimate;
      for (const tier of Object.keys(RIVAL_TIER_POWER) as (keyof typeof RIVAL_TIER_POWER)[]) {
        const p = rivalPower(base[mode], tier);
        expect(u.damage, `${mode} ${tier}: the rival's ${Math.round(p.hp * 100)}`).toBeLessThan(100 * p.hp);
        expect(Math.round(u.damage * p.dmg), `${mode} ${tier}: the rival's ultimate on your 100`).toBeLessThan(100);
      }
    }
  });

  it('the duels: a bot that takes every super it is offered needs more than its one ultimate to finish a round', () => {
    for (const mode of SUPER_MODES) {
      const s = supersOf(mode);
      const ledger = new UltimateLedger();
      let foe = 100, meter = 1, ultimatesLanded = 0, blows = 0;
      while (foe > 0 && blows < 200) {
        const sup = pickSuper(mode, { stickAway: blows % 3 === 0, meter01: meter, foeHp01: foe / 100, foeStaggered: true, inReach: true, ultimateUsed: ledger.spent('me') });
        const dmg = sup ? superDamageFor(sup, 100) : 9;
        if (sup?.tier === 'ultimate') { ledger.spend('me'); ultimatesLanded++; meter = 0; } else if (sup?.tier === 'special') meter -= sup.cost01;
        foe = Math.max(0, foe - dmg);
        meter = Math.min(1, meter + 0.12);
        blows++;
        if (foe === 0) expect(sup?.tier === 'ultimate' && blows === 1, `${mode}: a round ended on one ultimate`).toBe(false);
      }
      expect(ultimatesLanded, `${mode}: one ultimate a round`).toBeLessThanOrEqual(1);
      expect(blows).toBeGreaterThan(1);
      expect(s.ultimate.cost01).toBe(1);
    }
  });
});
