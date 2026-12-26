// lane/ai-defender: the 1v1 rival who defends (hoops/aiDefender) — the recovery path, the cut-off lead, the chase-down timing, the block's
// lean, the habit read; and that every brain the mode hands no recovery is today's (DefenderBrain.recovery null; the 3v3 hands one only
// through teamRecovery, hoops.aiRecover3v3On).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Vector3 } from '@babylonjs/core';
import {
  recoveryPoint, cutoffAnchor, chaseJumpAtSec, leanedShoulder, HabitBook, habitKey, readsHabit, aiRecoverOn, aiDefenderTier, CUTOFF_MAX_M,
  AI_RECOVER_ON, AI_RECOVER_BURST_X, AI_RECOVER_LEAD_SEC, AI_RECOVER_ROOKIE, AI_CHASE_JUMP_ON, AI_CHASE_MIN_LEAD_SEC, AI_BLOCK_LEAN_M,
  AI_CUTOFF_LEAD_SEC, AI_HABIT_READ_ON, teamRecovery, AI_RECOVER_3V3_ON,
} from './aiDefender';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import { reachGap, meetsRelease, type Blocker } from './blocks';
import { DefenderBrain } from '../core/BasketballCore';
import { TIER_PROFILES } from '../core/Difficulty';

const HOOP = { x: 0, z: -0.6 };

describe('the recovery path (a beaten man)', () => {
  it('cuts the handler off on his line when he can get there first', () => {
    // the handler 5 m out, walking at 1.5 m/s; the defender beside him 1.5 m to the side and level with him: he wins the race
    const handler = { x: 0, z: 4.4 }, self = { x: 1.5, z: 4.6 }, vel = { x: 0, z: -1.5 };
    const p = recoveryPoint(self, handler, vel, HOOP, 0.35, 5.6);
    expect(p.kind).toBe('cutoff');
    expect(Math.abs(p.x)).toBeLessThan(1e-9);                    // on the handler's line to the rim
    expect(p.z).toBeLessThan(handler.z); expect(p.z).toBeGreaterThan(HOOP.z + 0.89);   // between him and the rim, never under it
  });
  it('trails beside the hip on his own side when the handler is too fast to cut off', () => {
    const handler = { x: 0, z: 3.4 }, self = { x: 1.2, z: 5.4 }, vel = { x: 0, z: -6.4 };
    const p = recoveryPoint(self, handler, vel, HOOP, 0.35, 5.6);
    expect(p.kind).toBe('trail');
    expect(p.z).toBeCloseTo(3.4 - 6.4 * 0.35, 5);                // where he will be in 0.35 s
    expect(p.x).toBeGreaterThan(0.5);                             // on the defender's side of the line (+x), beside the hip
    const pl = recoveryPoint({ x: -1.2, z: 5.4 }, handler, vel, HOOP, 0.35, 5.6);
    expect(pl.x).toBeLessThan(-0.5);
  });
  it('never aims the trail under the rim', () => {
    const p = recoveryPoint({ x: 0.8, z: 3 }, { x: 0, z: 0.6 }, { x: 0, z: -6 }, HOOP, 0.8, 4);
    expect(Math.hypot(p.x - HOOP.x, p.z - HOOP.z)).toBeGreaterThan(0.85);
  });
});

describe('cut-off angles', () => {
  it('leads the anchor along the handler’s velocity, capped', () => {
    expect(cutoffAnchor({ x: 1, z: 2 }, { x: 2, z: 0 }, 0.2)).toEqual({ x: 1.4, z: 2 });
    const far = cutoffAnchor({ x: 0, z: 0 }, { x: 10, z: 0 }, 0.5);
    expect(far.x).toBeCloseTo(CUTOFF_MAX_M, 9);
    expect(cutoffAnchor({ x: 1, z: 2 }, { x: 5, z: 5 }, 0)).toEqual({ x: 1, z: 2 });   // 0 = the anchor as given (today)
  });
});

describe('the chase-down jump', () => {
  it('is timed so the top of the jump meets the release, never before now, never on a jumper or too late', () => {
    expect(chaseJumpAtSec(0.05, 0.33, true, 0.12, 0.25)).toBeCloseTo(0.08, 9);
    expect(chaseJumpAtSec(0.15, 0.33, true, 0.12, 0.25)).toBeCloseTo(0.15, 9);   // late: he goes now
    expect(chaseJumpAtSec(0.25, 0.33, true, 0.12, 0.25)).toBeNull();             // 0.08 s left: he cannot get up in time
    expect(chaseJumpAtSec(0.05, 0.6, false, 0.12, 0.25)).toBeNull();             // a jumper is not chased down
  });
});

describe('the block leans in (hoops/blocks reachGap with leanM)', () => {
  const ball = { x: 0, y: 2.5, z: 0 };
  const jumping: Blocker = { x: 1.1, z: 0, jumpAge: 0.3, handsUp: true };
  it('a jump leaned toward the ball reaches what a straight-up jump misses; absent or 0 is today exactly', () => {
    const straight = reachGap(jumping, ball);
    expect(straight).toBeGreaterThan(0.14);                                  // the rig's miss: 0.15–0.48 m from the standoff
    expect(reachGap({ ...jumping, leanM: 0 }, ball)).toBe(straight);
    expect(reachGap({ ...jumping, leanM: 0.25 }, ball)).toBeLessThan(straight - 0.15);
  });
  it('hands up on the floor never lean', () => {
    const floor: Blocker = { x: 1.1, z: 0, jumpAge: Infinity, handsUp: true };
    expect(reachGap({ ...floor, leanM: 0.4 }, ball)).toBe(reachGap(floor, ball));
  });
  it('the shoulder never passes the ball', () => {
    expect(leanedShoulder({ x: 0, z: 0 }, { x: 0.1, z: 0 }, 0.5)).toEqual({ x: 0.1, z: 0 });
    expect(leanedShoulder({ x: 0, z: 0 }, { x: 1, z: 0 }, 0)).toEqual({ x: 0, z: 0 });
  });
  it('a release the straight jump missed is met with the lean (meetsRelease, the hand on the ball)', () => {
    const rim = { x: -4, y: 3.05, z: 0 };   // he stands between the shooter and the rim
    const from = { x: 0, y: 2.5, z: 0 };
    const b: Blocker = { x: -1.1, z: 0, jumpAge: 0.22, handsUp: true };
    expect(meetsRelease(b, from, rim, 'layup').hit).toBe(false);
    expect(meetsRelease({ ...b, leanM: 0.25 }, from, rim, 'layup').hit).toBe(true);
  });
});

describe('the habit read', () => {
  it('reads nothing until a move is more than half of the last 6, and scales with the tier’s adapt rate', () => {
    const book = new HabitBook(); const k = habitKey('crossover', 'left');
    for (let i = 0; i < 2; i++) book.note(k);
    expect(book.lean(TIER_PROFILES.elite, k)).toBe(0);                        // fewer than 3 moves: nothing to read
    book.note(habitKey('spin', 'right')); book.note(habitKey('hesi', null));  // 2 of 4: chance level
    expect(book.lean(TIER_PROFILES.elite, k)).toBe(0);
    for (let i = 0; i < 6; i++) book.note(k);                                 // the last 6 are all crossover-left
    expect(book.lean(TIER_PROFILES.rookie, k)).toBe(0);
    expect(book.lean(TIER_PROFILES.pro, k)).toBeCloseTo(0.35, 9);
    expect(book.lean(TIER_PROFILES.elite, k)).toBeCloseTo(0.75, 9);
    expect(book.lean(TIER_PROFILES.elite, habitKey('crossover', 'right'))).toBe(0);   // the other way is not his habit
    expect(habitKey('hesi', 'left')).toBe(habitKey('between_legs', 'left'));        // the same flick, by the ball hand: one habit (the way he goes)
    expect(habitKey('hesi', null)).toBe('move:hesi');
  });
  it('the read is the lean on the seeded die', () => {
    expect(readsHabit(0.35, () => 0.3)).toBe(true);
    expect(readsHabit(0.35, () => 0.4)).toBe(false);
    expect(readsHabit(0, () => 0)).toBe(false);
  });
});

describe('the switches', () => {
  it('ship as measured, each 0 the rival before (pinned in knobs.test too)', () => {
    expect([AI_RECOVER_ON, AI_CHASE_JUMP_ON, AI_HABIT_READ_ON, AI_RECOVER_ROOKIE]).toEqual([1, 1, 1, 0]);
    expect([AI_RECOVER_BURST_X, AI_RECOVER_LEAD_SEC, AI_CHASE_MIN_LEAD_SEC, AI_BLOCK_LEAN_M, AI_CUTOFF_LEAD_SEC]).toEqual([1.3, 0.35, 0.12, 0.25, 0.2]);
    expect(aiRecoverOn('pro')).toBe(true); expect(aiRecoverOn('elite')).toBe(true); expect(aiRecoverOn('rookie')).toBe(false);
    expect(aiDefenderTier('pro')).toBe(true); expect(aiDefenderTier('elite')).toBe(true); expect(aiDefenderTier('rookie')).toBe(false);
  });
});

describe('DefenderBrain: only the 1v1 rival recovers', () => {
  const run = (rec: DefenderBrain['recovery']) => {
    const b = new DefenderBrain(0.6, null, () => 0.99); b.recovery = rec;
    const self = new Vector3(1.2, 0, 5.4); const hoop = new Vector3(0, 3.05, -0.6);
    const out: number[] = [];
    // a handler running past him at the rim (he is beaten: the ball is nearer the rim than he is)
    for (let i = 0; i < 20; i++) { const ball = new Vector3(0, 1, 4.4 - i * 0.1); const it = b.decide(1 / 60, self, ball, hoop, [], [ball]); out.push(it.moveX, it.moveY, it.sprint ? 1 : 0); }
    return { out, b };
  };
  it('null (every 3v3 brain) and an all-off recovery are today’s brain, frame for frame', () => {
    expect(run({ recover: false, leadSec: 0.35, sprintMps: 5.6, cutoffLeadSec: 0 }).out).toEqual(run(null).out);
  });
  it('on, the beaten man takes a recovery path (cut-off or trail) and sprints it', () => {
    const { out, b } = run({ recover: true, leadSec: 0.35, sprintMps: 5.6, cutoffLeadSec: 0 });
    expect(b.job).toBe('recover'); expect(b.recoveryKind === 'cutoff' || b.recoveryKind === 'trail').toBe(true);
    expect(out[out.length - 1]).toBe(1);
    expect(out).not.toEqual(run(null).out);
  });
  // 2026-12-25 (branch claude/bold-mayer-in5glq): this was "the 3v3 never hands its brains a recovery" (`not.toMatch(/\.recovery\s*=/)`).
  // The 3v3 now hands one on purpose, behind hoops.aiRecover3v3On; what is pinned instead is that it is the ONLY way in, and that off is null.
  it('the 3v3 hands its brains a recovery only through teamRecovery, and only on the player team’s ball', () => {
    const src = readFileSync(join(__dirname, '../modes/ThreeVThreeMode.ts'), 'utf8');
    const sets = src.match(/\.recovery\s*=[^=][^;]*;/g) ?? [];
    expect(sets).toHaveLength(1);
    expect(sets[0]).toMatch(/carrierId !== 'foeTeam' \? teamRecovery\(runTierNow, f\.mover!\.runMps, AI_SPRINT_X\) : null/);
  });
  it('teamRecovery: off or ROOKIE is null (the 3v3 defence before); on, the recovery only — no cut-off lead', () => {
    setFeelUser(true); setFeelSession(null);
    expect(teamRecovery('rookie', 3.8, 1.2)).toBeNull();
    const r = teamRecovery('pro', 3.8, 1.2)!;
    expect(r.recover).toBe(true); expect(r.cutoffLeadSec).toBe(0); expect(r.leadSec).toBe(AI_RECOVER_LEAD_SEC);
    expect(r.sprintMps).toBeCloseTo(3.8 * 1.2 * AI_RECOVER_BURST_X, 9);
    setFeelOverride('hoops.aiRecover3v3On', 0); expect(teamRecovery('pro', 3.8, 1.2)).toBeNull(); expect(teamRecovery('elite', 3.8, 1.2)).toBeNull();
    setFeelOverride('hoops.aiRecover3v3On', 1); setFeelOverride('hoops.aiRecoverOn', 0); expect(teamRecovery('elite', 3.8, 1.2)).toBeNull();
    resetFeelForTests();
  });
  it('the 1v1 wires it: the brain each frame, the burst while he recovers, the lean at my release only, the habit book', () => {
    const src = readFileSync(join(__dirname, '../modes/OneVOneMode.ts'), 'utf8');
    expect(src).toMatch(/foeBrain\.recovery = rivalRecovery\(\)/);
    expect(src).toMatch(/foeMover\.speedScale = aiRecoverBurstX\(\)/);
    expect(src).toMatch(/meetsRelease\(foeBlocker\(foeHandUp, true\)/);
    expect((src.match(/foeBlocker\(foeHandUp, true\)/g) ?? []).length).toBe(2);   // the release's read and its deflect only: the dunk swats keep a straight jump
    expect(src).toMatch(/habits\.note\(habitKey\(move, habitSide\)\)/);
    expect(src).toMatch(/if \(!aiDefenderTier\(runTier\(\)\)\) return null;/);   // ROOKIE: the rival before
    expect(src).toMatch(/aiBlockLeanM\(\) > 0 && aiDefenderTier\(runTier\(\)\)/);
  });
});
