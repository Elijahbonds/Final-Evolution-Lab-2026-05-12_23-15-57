// lane/fight-moves (2026-12-28): strikes by what the body is doing (knob combat.strikeFormsV1), and the kept press that follows the stick.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import type { MoveInput } from '../contracts';
import { createSandbox } from '../world/sandboxSetup';
import { MOVES } from '@/lib/babylon/core/HordeDynamics';
import { fightStateOf } from './fightState';
import { STRIKE_READS } from './fightLook';
import { CHARGE_MAX_SEC, CHARGE_MULT, chargeMult, formMove, STEP_EXTRA_SEC, STEP_MPS, stepIn, withStartup } from './strikeForms';
import { ADVENTURE_MOVES } from './strings';

const on = (): void => { setFeelUser(true); setFeelSession(null); setFeelOverride('combat.strikeFormsV1', 1); };
/** The fight as it was before the new strikes and dodges went on (owner, 2026-12-28): the three switches at 0. */
const formsOff = (): void => { setFeelUser(true); setFeelSession(null); for (const id of ['combat.strikeFormsV1', 'combat.dodgeFormsV1', 'combat.stickStrikesV1']) setFeelOverride(id, 0); };
afterEach(() => { for (const id of ['combat.strikeFormsV1', 'combat.dodgeFormsV1', 'combat.stickStrikesV1']) resetFeelOverride(id); setFeelUser(false); });
beforeEach(formsOff);   // each case turns on what it is about

type Press = Partial<MoveInput> & { x?: number; y?: number; attackHeavyHeld?: boolean };
/** The player in the open yard with still foes at the given places (from the player's feet, facing +z). */
function fight(frames: number, foes: [number, number][], press: (f: number) => Press | null) {
  const { host } = createSandbox({ seed: 3 }), p = host.player;
  const bodies = [...host.world.actors.values()].filter((a) => a.kind === 'monster');
  p.pos.x = 0; p.pos.z = 60; p.facingYaw = 0;
  const kept = bodies.slice(0, foes.length);
  for (const b of bodies) if (!kept.includes(b)) host.despawn(b.id);
  let now: Press | null = null;
  host.setInputSource(p.id, (o) => {
    o.move.x = now?.x ?? 0; o.move.y = now?.y ?? 0; o.camYaw = 0;
    o.attackLight = !!now?.attackLight; o.attackHeavy = !!now?.attackHeavy; o.dash = !!now?.dash; o.dashHeld = !!now?.dashHeld; o.lock = !!now?.lock;
    (o as { attackHeavyHeld?: boolean }).attackHeavyHeld = !!now?.attackHeavyHeld;
  });
  const hits: { f: number; target: string; amount: number }[] = [], moves: { f: number; id: string; target: string | null }[] = [];
  let f = 0, was: unknown = null;
  host.bus.on('damage', (e) => { if (e.sourceId === p.id) hits.push({ f, target: e.targetId, amount: e.amount }); });
  for (; f < frames; f++) {
    kept.forEach((b, i) => { b.pos.x = foes[i][0]; b.pos.z = 60 + foes[i][1]; b.vel.x = b.vel.z = 0; b.stats.hp.cur = b.stats.hp.max; b.stunSec = Math.max(b.stunSec, 0.3); });
    now = press(f); host.tick();
    const fs = fightStateOf(p);
    if (fs.move && fs.move !== was) moves.push({ f, id: fs.move.id, target: fs.moveTarget });
    was = fs.move;
  }
  return { hits, moves, ids: kept.map((b) => b.id), fs: fightStateOf(p) };
}

describe('strike forms', () => {
  it('a kept press goes to the foe the stick points at when it is thrown (it used to go to the nearest)', () => {
    const { moves, ids } = fight(60, [[0, 1.4], [2, 0]], (f) => (f === 20 ? { attackLight: true } : f === 22 ? { attackLight: true, x: 1 } : f > 22 && f < 40 ? { x: 1 } : null));
    expect(moves.length).toBeGreaterThanOrEqual(2);
    expect(moves[0].target).toBe(ids[0]); expect(moves[1].target).toBe(ids[1]);
  });
  it('off the run and out of a dodge a press is another move; inside a string and in the air the book answers', () => {
    const still = { opener: true, air: false, airborne: false, speedMps: 0, afterDodge: false };
    expect(formMove('light', still)).toBeNull(); expect(formMove('heavy', still)).toBeNull();
    expect(formMove('light', { ...still, speedMps: 10 })).toBe('kick'); expect(formMove('heavy', { ...still, speedMps: 10 })).toBe('rush');
    expect(formMove('light', { ...still, afterDodge: true })).toBe('uppercutLink');
    for (const o of [{ opener: false }, { air: true }, { airborne: true }]) expect(formMove('light', { ...still, speedMps: 10, ...o })).toBeNull();
  });
  it('a press during a roll is kept: thrown as the plain strike at 0 (it was dropped), as the rising punch at 1; a heavy at 1 is the 29-damage rush', () => {
    const script = (f: number): Press | null => (f === 18 ? { lock: true } : f === 24 ? { dash: true } : f === 32 ? { attackLight: true } : null);
    const plain = fight(70, [[0, 2]], script).moves;
    expect(plain.map((m) => m.id)).toEqual(['jab']); expect(plain[0].f).toBeGreaterThan(45);
    on();
    const { moves } = fight(70, [[0, 2]], script);
    expect(moves.map((m) => m.id)).toEqual(['uppercutLink']);
    expect(moves[0].f).toBeGreaterThan(40);
    const heavy = fight(70, [[0, 2]], (f) => (f === 32 ? { attackHeavy: true } : script(f))).moves;
    expect(heavy.map((m) => m.id)).toEqual(['rush']); expect(ADVENTURE_MOVES.rush.dmg).toBe(29);
  });
  it('a string stays in front of its foe: the step in ends on the hit (at 0, from 2.8 m off, it coasts on through the body)', () => {
    const near = (far: number): number => {
      const { host } = createSandbox({ seed: 3 }), p = host.player, foe = [...host.world.actors.values()].find((a) => a.kind === 'monster')!;
      for (const a of [...host.world.actors.values()]) if (a.kind === 'monster' && a !== foe) host.despawn(a.id);
      p.pos.x = 0; p.pos.z = 60; let f = 0, nearest = Infinity;
      host.setInputSource(p.id, (o) => { o.attackLight = f === 20 || f === 34 || f === 48; });
      for (; f < 100; f++) { foe.pos.x = 0; foe.pos.z = 60 + far; foe.vel.x = foe.vel.z = 0; foe.stunSec = 0.3; foe.stats.hp.cur = foe.stats.hp.max; fightStateOf(foe).airSec = 0; host.tick(); nearest = Math.min(nearest, foe.pos.z - p.pos.z); }
      return nearest;
    };
    expect(near(3.2)).toBeLessThan(0);   // the shipped step, a finding for the owner: change this line when the plant ships on
    on();
    for (const far of [1.4, 2, 2.6, 3.2]) expect(near(far), `${far} m`).toBeGreaterThan(0.4);
  });
  it('the heavy held winds up and hits harder, never past its ceiling; tapped it is the heavy it was', () => {
    const tap = fight(110, [[0, 1.2]], (f) => (f === 20 ? { attackHeavy: true } : null)).hits[0];
    on();
    const tapOn = fight(110, [[0, 1.2]], (f) => (f === 20 ? { attackHeavy: true } : null)).hits[0];
    const held = fight(110, [[0, 1.2]], (f) => (f === 20 ? { attackHeavy: true, attackHeavyHeld: true } : f > 20 && f < 100 ? { attackHeavyHeld: true } : null)).hits[0];
    expect(tapOn.amount).toBeCloseTo(tap.amount, 0);
    expect(held.amount / tap.amount).toBeGreaterThan(CHARGE_MULT - 0.1); expect(held.amount / tap.amount).toBeLessThan(CHARGE_MULT + 0.1);
    expect((held.f - tap.f) / 60).toBeGreaterThan(CHARGE_MAX_SEC - 0.05); expect((held.f - tap.f) / 60).toBeLessThan(CHARGE_MAX_SEC + 0.1);
    expect(chargeMult(0)).toBe(1); expect(chargeMult(99)).toBe(CHARGE_MULT);
  });
  it('the step in ends where the limb touches, no faster than its cap, and adds no more wind-up than it says', () => {
    for (const m of Object.values(ADVENTURE_MOVES)) for (let gap = 0; gap < 5; gap += 0.1) {
      const s = stepIn(gap, m);
      expect(s.m / s.startupSec, m.id).toBeLessThanOrEqual(STEP_MPS + 1e-6); expect(s.startupSec - m.startupSec, m.id).toBeLessThanOrEqual(STEP_EXTRA_SEC + 1e-6); expect(s.m).toBeLessThanOrEqual(m.lunge + 1e-6);
      if (gap > 0.5 && gap < 0.9 && m.lunge >= 1) expect(gap - s.m - STRIKE_READS[MOVES[m.id].clip].reachM, m.id).toBeLessThan(0.2);
    }
    const j = ADVENTURE_MOVES.jab, late = withStartup(j, j.startupSec + 0.05);
    expect(late.cancelAtSec - j.cancelAtSec).toBeCloseTo(0.05, 6); expect(withStartup(j, j.startupSec)).toBe(j);
  });
});
