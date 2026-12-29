// lane/rewards-c (R5, rewards.trainDayCharge): the proof. A training day's first Open Run session starts with one special charged and
// 60 Adventure training XP; once a Pacific day; inside the Mirror's session caps (3 specials, 300 XP) together with the Mirror; it trains
// the Adventure's own `training`, never PRQ; and nothing at all on a day without training.
import { describe, expect, it } from 'vitest';
import { emptyAdventureSave } from '../contracts';
import { makeActor, makeRig } from '../partner/testRig';
import { MIRROR_SPECIAL_SESSION_CAP, MIRROR_XP_SESSION_CAP, createStatsSystem, statsSetupForParty } from './index';
import { KIND_ATTRS, TRAIN_CHARGE_FLAG, TRAIN_DAY_SPECIAL, TRAIN_DAY_STORY_XP, trainDayCharge } from './trainDay';

function party(o: { mirror?: boolean } = {}) {
  const rig = makeRig();
  const p = rig.add(makeActor('p1', 'player', 0));
  const save = emptyAdventureSave(0);
  const stats = createStatsSystem({ actors: statsSetupForParty({ save, playerId: 'p1', partnerId: null, band: 'PRIMED' }), mirror: o.mirror });
  return { rig, p, stats, save };
}

const TODAY = '2026-12-22';
const input = (days: Array<{ day: string; kinds: Array<'jump' | 'form' | 'strength' | 'conditioning' | 'mobility'> }>) => ({ today: TODAY, days });

describe('R5: a training day charges the story', () => {
  it('today a training day, not yet charged: one special and 60 training XP, leaning by the kind', () => {
    const g = trainDayCharge(input([{ day: TODAY, kinds: ['jump'] }]), {});
    expect(g).toEqual({ special: TRAIN_DAY_SPECIAL, xp: TRAIN_DAY_STORY_XP, attrs: KIND_ATTRS.jump });
    expect([TRAIN_DAY_SPECIAL, TRAIN_DAY_STORY_XP]).toEqual([1, 60]);
  });

  it('nothing on a day without training (yesterday does not count), and nothing twice the same day', () => {
    expect(trainDayCharge(input([{ day: '2026-12-21', kinds: ['form'] }]), {})).toBeNull();
    expect(trainDayCharge(input([]), {})).toBeNull();
    expect(trainDayCharge(input([{ day: TODAY, kinds: ['form'] }]), { [TRAIN_CHARGE_FLAG]: TODAY })).toBeNull();
    expect(trainDayCharge(input([{ day: TODAY, kinds: ['form'] }]), { [TRAIN_CHARGE_FLAG]: '2026-12-21' })).not.toBeNull();
    expect(trainDayCharge({ today: 'junk', days: [{ day: TODAY, kinds: [] }] }, {})).toBeNull();
  });

  it('the session starts with the special full and the XP in, on the Mirror ledger, with the Mirror setting off', () => {
    const { rig, p, stats } = party({ mirror: false });
    const g = trainDayCharge(input([{ day: TODAY, kinds: ['strength'] }]), {})!;
    expect(stats.grantTraining('p1', g)).toEqual({ special: 1, xp: 60 });
    rig.step([stats]);
    expect(p.stats.special).toBe(1);
    const pr = stats.progress('p1')!;
    expect(pr.xp).toBe(60);
    expect(pr.training.strength! + pr.training.endurance!).toBeCloseTo(60, 6);   // the kind's attributes, the Mirror's rule
    expect(stats.mirrorSession('p1')).toEqual({ special: 1, xp: 60, counted: 0 });
  });

  it('inside the Mirror session caps: the Mirror and the charge together never pass 3 specials and 300 XP', () => {
    const { rig, p, stats } = party({ mirror: true });
    rig.step([stats]);
    // the Mirror first: punch after punch for ten minutes
    rig.run([stats], 600, (t) => { if (Math.round(t * 60) % 15 === 0) rig.bus.emit('mirror:move', { actorId: 'p1', kind: 'punch', quality01: 1 }); });
    const m = stats.mirrorSession('p1')!;
    expect(m.xp).toBe(MIRROR_XP_SESSION_CAP);
    const g = stats.grantTraining('p1', { special: 1, xp: 60, attrs: ['strength'] })!;
    expect(g.xp).toBe(0);                                                   // nothing over the XP cap
    expect(m.special + g.special).toBeLessThanOrEqual(MIRROR_SPECIAL_SESSION_CAP + 1e-9);
    const xp0 = stats.progress('p1')!.xp;
    rig.step([stats]);
    expect(stats.progress('p1')!.xp).toBe(xp0);
    expect(p.stats.special).toBeLessThanOrEqual(1);
  });

  it('a charge first leaves the Mirror 2 specials and 240 XP for the session', () => {
    const { rig, stats } = party({ mirror: true });
    stats.grantTraining('p1', { special: 1, xp: 60, attrs: ['strength'] });
    rig.step([stats]);
    rig.run([stats], 900, (t) => { if (Math.round(t * 60) % 15 === 0) rig.bus.emit('mirror:move', { actorId: 'p1', kind: 'punch', quality01: 1 }); });
    const m = stats.mirrorSession('p1')!;
    expect(m.xp).toBe(MIRROR_XP_SESSION_CAP);
    expect(m.special).toBeLessThanOrEqual(MIRROR_SPECIAL_SESSION_CAP + 1e-9);
    expect(stats.progress('p1')!.xp).toBe(MIRROR_XP_SESSION_CAP);           // 60 charged + 240 from the Mirror
  });

  it('an untracked actor or one without progress gets nothing', () => {
    const { stats } = party();
    expect(stats.grantTraining('nobody', { special: 1, xp: 60, attrs: ['strength'] })).toBeNull();
  });
});
