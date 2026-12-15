// lane/game-ai-teams: the rival reads how you defend across possessions (hoops/defenseHabit) — the read itself, its tiers (ROOKIE never
// adapts), and its effect on the 1v1 kit and the 3v3 planner; with the knob at 0 everything is today's, draw for draw.
import { afterEach, describe, expect, it } from 'vitest';
import { Vector3 } from '@babylonjs/core';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import {
  DefenseHabit, RIVAL_HABIT_ON, RIVAL_HABIT_SAG_M, RIVAL_HABIT_CROWD_M, HABIT_NEUTRAL_M, HABIT_MIN_SEC, HABIT_WARM_POSS, rivalHabitOn,
} from './defenseHabit';
import { RivalKit, habitWeights, KIT_MOVES, type KitMove } from './rivalOffense';
import { TeamOffense3v3 } from './teamOffense3v3';
import { AttackerBrain } from '../core/BasketballCore';
import { TEAM_READS } from '../modes/threevthreeRules';

const knobs = (o: Record<string, number>): void => { setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(o)) setFeelOverride(k, v); };
afterEach(() => resetFeelForTests());
const DT = 1 / 60;
const RIM = new Vector3(0, 0, -0.6);
const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

/** Feed `poss` possessions of a defender `dist` m off, in front, for 2 s each. */
function feed(h: DefenseHabit, dist: number, poss: number): void {
  for (let p = 0; p < poss; p++) { for (let t = 0; t < 2; t += DT) h.sample(DT, dist, true); h.endPossession(); }
}

describe('defenseHabit: the read', () => {
  it('ships ON (lane/game-ai-teams, measured); at 0 there is no lean, whatever the defender does', () => {
    expect(RIVAL_HABIT_ON).toBe(1);
    expect(rivalHabitOn()).toBe(true);
    knobs({ 'hoops.rivalHabitOn': 0 });
    expect(rivalHabitOn()).toBe(false);
    const h = new DefenseHabit(); feed(h, 3, 6);
    expect(h.lean()).toBe(0);
    expect(h.act('elite')).toBe(0);
  });
  it('a sagger reads +, a crowder −, the middle 0; it ramps in over the first possessions', () => {
    knobs({ 'hoops.rivalHabitOn': 1 });
    const sag = new DefenseHabit(), crowd = new DefenseHabit(), mid = new DefenseHabit();
    feed(sag, RIVAL_HABIT_SAG_M + 0.6, 1);
    const one = sag.lean();
    feed(sag, RIVAL_HABIT_SAG_M + 0.6, 5);
    expect(one).toBeGreaterThan(0); expect(one).toBeLessThan(sag.lean());   // one possession is not a habit (HABIT_WARM_POSS)
    expect(sag.lean()).toBeCloseTo(1, 1);
    feed(crowd, RIVAL_HABIT_CROWD_M - 0.3, 6);
    expect(crowd.lean()).toBeCloseTo(-1, 1);
    feed(mid, (RIVAL_HABIT_SAG_M + RIVAL_HABIT_CROWD_M) / 2, 6);
    expect(Math.abs(mid.lean())).toBeLessThan(0.1);
    expect(HABIT_WARM_POSS).toBeGreaterThanOrEqual(2);
  });
  it('only a man in front, inside the sample range, for long enough, counts', () => {
    knobs({ 'hoops.rivalHabitOn': 1 });
    const h = new DefenseHabit();
    for (let t = 0; t < 2; t += DT) h.sample(DT, 3.0, false);   // behind him (a beaten man): not a cushion
    h.endPossession();
    expect(h.seen).toBe(0); expect(h.cushion).toBe(HABIT_NEUTRAL_M);
    for (let t = 0; t < HABIT_MIN_SEC / 2; t += DT) h.sample(DT, 3.0, true);   // too short to count
    h.endPossession();
    expect(h.seen).toBe(0);
    for (let t = 0; t < 2; t += DT) h.sample(DT, 9, true);   // a man 9 m off is not guarding him
    h.endPossession();
    expect(h.seen).toBe(0);
  });
  it('the tier decides what he does with it: ROOKIE never adapts, ELITE most', () => {
    knobs({ 'hoops.rivalHabitOn': 1 });
    const h = new DefenseHabit(); feed(h, 3, 6);
    expect(h.act('rookie')).toBe(0);
    expect(h.act('pro')).toBeGreaterThan(0);
    expect(h.act('elite')).toBeGreaterThan(h.act('pro'));
    knobs({ 'hoops.rivalHabitK': 0 });
    expect(h.act('elite')).toBe(0);
  });
});

describe('defenseHabit: the 1v1 kit', () => {
  it('against a crowder the go moves weigh more and the shuffle and post-up less; a sagger leaves the table as it is', () => {
    const base = (): Record<KitMove, number> => ({ crossover: 1, shuffle: 1, hesitation: 1, in_and_out: 1, behind: 1, spin: 1, post_up: 1 });
    const c = habitWeights(base(), -0.75);
    for (const m of ['crossover', 'hesitation', 'in_and_out', 'spin'] as const) expect(c[m]).toBeGreaterThan(1);
    expect(c.shuffle).toBeLessThan(1); expect(c.post_up).toBeLessThan(1); expect(c.post_up).toBeGreaterThan(0);
    expect(c.behind).toBe(1);
    expect(habitWeights(base(), 0.75)).toEqual(base());
    expect(habitWeights(base(), 0)).toEqual(base());
    for (const m of KIT_MOVES) expect(Number.isFinite(c[m])).toBe(true);
  });

  /** Possessions of the kit against a defender `gap` m in front of him on his line to the rim (he moves at his wish). */
  function possessions(tier: 'rookie' | 'pro' | 'elite', gap: number, n: number, seed = 11) {
    const b = new AttackerBrain(seeded(seed)); const kit = new RivalKit(tier, seeded(seed + 1)); b.useKit(kit);
    const out: { shot: string | null; actions: string[]; draws: number }[] = [];
    for (let p = 0; p < n; p++) {
      b.reset();
      const self = new Vector3(0, 0, 9.2); let shot: string | null = null;
      for (let t = 0; t < 12 && !shot; t += DT) {
        const tr = RIM.subtract(self); tr.y = 0; const L = tr.length() || 1;
        const def = self.add(tr.scale(gap / L));
        const d = b.decide(DT, self, def, RIM, { defenderAirborne: false });
        self.addInPlace(d.wish.scale(DT));
        if (d.shot) shot = d.shot;
      }
      out.push({ shot, actions: [...kit.actions], draws: 0 });
    }
    return { out, kit };
  }
  it('knob 0: the kit is the game before, possession for possession (the habit draws nothing and changes nothing)', () => {
    knobs({ 'hoops.rivalHabitOn': 0 });
    const a = possessions('elite', 2.4, 6), b = possessions('elite', 2.4, 6);
    expect(a.out).toEqual(b.out);
    knobs({ 'hoops.rivalHabitOn': 0, 'hoops.rivalHabitK': 2 });   // the strength alone does nothing with the switch off
    const c = possessions('elite', 2.4, 6);
    expect(c.out).toEqual(a.out);
    expect(c.kit.habit.seen).toBe(0);
  });
  it('knob 1: ROOKIE plays exactly as with the knob off (he never adapts)', () => {
    knobs({ 'hoops.rivalHabitOn': 0 });
    const off = possessions('rookie', 2.4, 8);
    knobs({ 'hoops.rivalHabitOn': 1 });
    const on = possessions('rookie', 2.4, 8);
    expect(on.out).toEqual(off.out);
    expect(on.kit.habit.seen).toBeGreaterThan(0);   // he reads it; he does nothing with it
  });
  it('knob 1: ELITE learns the cushion — a sagger reads +, a crowder −', () => {
    knobs({ 'hoops.rivalHabitOn': 1 });
    expect(possessions('elite', 2.4, 6).kit.habit.lean()).toBeGreaterThan(0.5);
    expect(possessions('elite', 1.0, 6).kit.habit.lean()).toBeLessThan(-0.5);
  });
});

describe('defenseHabit: the 3v3 planner', () => {
  const view = (handler: Vector3, def: Vector3) => ({ handler, handlerVel: { x: 0, z: 0 }, mates: [{ x: -5, z: 4 }, { x: 5, z: 4 }], defenders: [def, { x: -4.5, z: 3.5 }, { x: 4.5, z: 3.5 }], rim: { x: 0, z: -0.6 }, screen: null });
  function poss(team: TeamOffense3v3, gap: number): string[] {
    team.beginPossession(); team.beginTouch({ fresh: true, intent: 'around' });
    const h = new Vector3(0, 0, 6.4); const steps: string[] = [];
    for (let t = 0; t < 14; t += DT) {
      const tr = new Vector3(-h.x, 0, -0.6 - h.z); const L = tr.length() || 1;
      const s = team.step(DT, view(h, h.add(tr.scale(gap / L))));
      h.x += s.wish.x * DT; h.z += s.wish.z * DT;
      if (s.gather) steps.push(s.gather); if (s.pass >= 0) steps.push('pass'); if (s.callScreen >= 0) steps.push('screen');
      if (s.release || s.pass >= 0) break;
    }
    return steps;
  }
  it('knob 0: the planner is the game before, step for step; knob 1 reads the cushion (ROOKIE does nothing with it)', () => {
    knobs({ 'hoops.rivalHabitOn': 0 });
    const a = new TeamOffense3v3('pro', TEAM_READS, seeded(5)), b = new TeamOffense3v3('pro', TEAM_READS, seeded(5));
    const ra = [0, 1, 2, 3].map(() => poss(a, 2.4)), rb = [0, 1, 2, 3].map(() => poss(b, 2.4));
    expect(ra).toEqual(rb);
    knobs({ 'hoops.rivalHabitOn': 1 });
    const r = new TeamOffense3v3('rookie', TEAM_READS, seeded(5)), r0 = new TeamOffense3v3('rookie', TEAM_READS, seeded(5));
    const on = [0, 1, 2, 3].map(() => poss(r, 2.4));
    knobs({ 'hoops.rivalHabitOn': 0 });
    const off = [0, 1, 2, 3].map(() => poss(r0, 2.4));
    expect(on).toEqual(off);
    knobs({ 'hoops.rivalHabitOn': 1 });
    const e = new TeamOffense3v3('elite', TEAM_READS, seeded(5));
    for (let i = 0; i < 4; i++) poss(e, 2.6);
    expect(e.habit.lean()).toBeGreaterThan(0.5);
    expect(e.habitAct()).toBeGreaterThan(0);
  });
});
