// The alignment axis, rebirth and the apex form (slices 8–10, PLANNED; docs/SANCTUARY-PLAN.md §3.8–3.10): a headless sim of the
// care → alignment → form paths for a dedicated player (a full visit every day, some Adventure play) and a casual one (two short
// visits a week), on the garden's own pure rules (care.ts, growth.ts, alignment.ts). It measures how long each milestone takes and
// holds the shape the plan promises: the apex form is long-term care only, a casual player gets there far later, a neglected partner
// never does, and nothing is random. `SANCTUARY_SIM_PRINT=1` prints the table the plan quotes.
import { describe, expect, it } from 'vitest';
import { createCreaturePartner } from '@/lib/babylon/adventure/partner/defs';
import type { PartnerDef } from '@/lib/babylon/adventure/contracts';
import { PRQ_ATTRS } from '@/lib/prq';
import { applyCare, freshCare, hearts, type CareAction, type CareState } from './care';
import { careBond, careEvent, careTrain, gains, type TrainDay } from './growth';
import {
  APEX_LIVES, GARDEN_AT, POLE_AT, PLAY_AXIS, apexReady, canRebirth, careAxis, freshAxis, moveAxis, poleOf, rebirthKeep, startAxis, type AxisState,
} from './alignment';
import type { FruitKind } from './layout';

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 10, 26, 17);
type Step = { action: CareAction | 'spar'; fruit?: FruitKind };
interface Profile {
  name: string;
  visits: (day: number) => boolean;
  session: Step[];
  /** Adventure play on a day: Garden events by family, and the bond it earns (fusions and shared knockouts). */
  play: (day: number) => { events: Record<string, number>; bond: number };
  rebirth: boolean;
}
type Milestones = { stage2?: number; poleLook?: number; garden?: number; reborn1?: number; reborn2?: number; apex?: number };

const towardA: Step[] = [{ action: 'feed', fruit: 'gold' }, { action: 'feed', fruit: 'gold' }, { action: 'pet' }, { action: 'pet' }, { action: 'play' }, { action: 'pet' }, { action: 'pet' }, { action: 'play' }, { action: 'pet' }, { action: 'pet' }];
const towardB: Step[] = [{ action: 'feed', fruit: 'red' }, { action: 'feed', fruit: 'red' }, { action: 'spar' }, { action: 'spar' }, { action: 'play' }, { action: 'spar' }, { action: 'pet' }, { action: 'play' }, { action: 'spar' }, { action: 'pet' }];
const PROFILES: Record<string, Profile> = {
  dedicatedA: { name: 'dedicated, Pole A', visits: () => true, session: towardA, play: () => ({ events: { precision: 15, rhythm: 10, combat: 30 }, bond: 1 }), rebirth: true },
  dedicatedB: { name: 'dedicated, Pole B', visits: () => true, session: towardB, play: () => ({ events: { combat: 60 }, bond: 1 }), rebirth: true },
  casualA: { name: 'casual, Pole A', visits: (d) => d % 7 === 2 || d % 7 === 5, session: towardA.slice(0, 4), play: (d) => ({ events: d % 7 === 6 ? { precision: 10, combat: 20 } : {}, bond: d % 7 === 6 ? 1 : 0 }), rebirth: true },
  neglected: { name: 'neglected (a visit a month)', visits: (d) => d % 30 === 1, session: towardA.slice(0, 3), play: () => ({ events: {}, bond: 0 }), rebirth: true },
};

function simulate(p: Profile, species: string, maxDays = 730): { m: Milestones; def: PartnerDef; axis: AxisState; lives: number } {
  let def = createCreaturePartner({ id: 'partner', speciesId: species })!;
  let care: CareState = freshCare(T0, true);
  let train: TrainDay = { day: 0, xp: 0 }, bondDay: TrainDay = { day: 0, xp: 0 };
  let axis = freshAxis(startAxis(species, def.element));
  let lives = 1, lastSince: number | null = null;
  const cared: number[] = [];
  const m: Milestones = {};
  for (let day = 1; day <= maxDays; day++) {
    const now = T0 + day * DAY;
    const dayIdx = Math.floor(now / DAY);
    if (p.visits(day)) {
      let t = 0;
      for (const st of p.session) {
        t += 6;
        const action: CareAction = st.action === 'spar' ? 'play' : st.action;   // sparring is play's cousin: same care rules
        const r = applyCare(care, action, { nowMs: now + t * 1000, tSec: t, lastSec: null, fruit: st.fruit });
        care = r.state;
        if (r.outcome !== 'ok') continue;
        if (cared.at(-1) !== day) cared.push(day);
        const tr = careTrain(def, careEvent(action, st.fruit, 1), dayIdx, train); def = tr.def; train = tr.day;
        const b = careBond(def, dayIdx, bondDay); def = b.def; bondDay = b.day;
        axis = moveAxis(axis, careAxis(st.action, st.fruit), dayIdx);
      }
    }
    const play = p.play(day);
    for (const [fam, n] of Object.entries(play.events)) for (let i = 0; i < n; i++) axis = moveAxis(axis, PLAY_AXIS[fam] ?? 0, dayIdx);
    def.bond = Math.min(100, def.bond + play.bond);
    const stage = def.creature!.stage;
    if (stage >= 2 && lastSince === null) lastSince = day;
    if (stage >= 2 && m.stage2 === undefined) m.stage2 = day;
    if (poleOf(axis.axis) !== 'neutral' && m.poleLook === undefined) m.poleLook = day;
    if ((axis.reachedA || axis.reachedB) && m.garden === undefined) m.garden = day;
    const life = { lives, stage, lastStage: 2, bond: def.bond, hearts: hearts(care.aff), mood: care.mood, lastSince, careDays14: cared.filter((d) => d > day - 14).length };
    if (apexReady(life, axis, dayIdx)) { m.apex = day; break; }
    if (p.rebirth && lives < APEX_LIVES && canRebirth(life, day)) {   // a player raising toward the top form is reborn until its life comes
      // reborn: a hatchling again, a share of its gains, its bond and hearts, half its alignment
      const g = gains(def);
      const next = createCreaturePartner({ id: 'partner', speciesId: species })!;
      for (const k of PRQ_ATTRS) next.attrs[k] = Math.round((next.attrs[k] + rebirthKeep(g[k])) * 100) / 100;
      next.bond = def.bond;
      def = next;
      axis = { ...axis, axis: axis.axis / 2, heldSince: null };
      lives++; lastSince = null;
      if (lives === 2) m.reborn1 = day; else m.reborn2 = day;
    }
  }
  return { m, def, axis, lives };
}

describe('the alignment axis, rebirth and the apex form (planned; a headless sim of the paths)', () => {
  const runs = Object.fromEntries(Object.entries(PROFILES).map(([k, p]) => [k, simulate(p, k === 'dedicatedB' ? 'cinderpup' : 'gardenite')]));
  if (process.env.SANCTUARY_SIM_PRINT === '1') {
    console.log('profile | stage 2 | pole look | pole garden | rebirth 1 | rebirth 2 | apex form');
    for (const [k, r] of Object.entries(runs)) console.log([PROFILES[k].name, r.m.stage2, r.m.poleLook, r.m.garden, r.m.reborn1, r.m.reborn2, r.m.apex ?? 'not in 2 years'].join(' | '));
  }

  // The top-form pace (owner 2026-12-01: "Make it faster"; was 50–110 days, measured 63): about five weeks of daily care.
  it('a dedicated player reaches the apex form in about five weeks, through every step in order', () => {
    for (const k of ['dedicatedA', 'dedicatedB']) {
      const { m } = runs[k];
      expect(m.apex, k).toBeGreaterThanOrEqual(28);
      expect(m.apex, k).toBeLessThanOrEqual(42);
      expect(m.stage2!).toBeLessThan(m.reborn1!);
      expect(m.reborn1!).toBeLessThan(m.apex!);
      if (APEX_LIVES > 2) expect(m.reborn2!).toBeLessThan(m.apex!);
      expect(m.poleLook!).toBeLessThanOrEqual(m.garden!);
    }
  });

  it('a twice-a-week player reaches it in about ten to twelve weeks (was about twenty)', () => {
    expect(runs.casualA.m.apex!).toBeGreaterThanOrEqual(63);
    expect(runs.casualA.m.apex!).toBeLessThanOrEqual(84);
  });

  it('the pole follows the care: gold fruit and pets toward A, red fruit and sparring toward B', () => {
    expect(runs.dedicatedA.axis.axis).toBeGreaterThan(POLE_AT);
    expect(runs.dedicatedB.axis.axis).toBeLessThan(-POLE_AT);
    expect(runs.dedicatedA.axis.reachedA && !runs.dedicatedA.axis.reachedB).toBe(true);
  });

  it('a casual player gets there too, far later (well over twice as long)', () => {
    const c = runs.casualA.m, d = runs.dedicatedA.m;
    expect(c.apex).toBeDefined();
    expect(c.apex!).toBeGreaterThan(2 * d.apex!);
    expect(c.garden!).toBeGreaterThan(d.garden!);
  });

  it('a neglected partner is never reborn and never reaches the apex form', () => {
    const n = runs.neglected;
    expect(n.m.reborn1).toBeUndefined();
    expect(n.m.apex).toBeUndefined();
    expect(n.lives).toBe(1);
  });

  it('nothing is random: the same care is the same partner, day for day', () => {
    expect(simulate(PROFILES.casualA, 'gardenite')).toEqual(runs.casualA);
  });

  it('the garden unlock line sits past the look line', () => {
    expect(GARDEN_AT).toBeGreaterThan(POLE_AT);
  });
});
