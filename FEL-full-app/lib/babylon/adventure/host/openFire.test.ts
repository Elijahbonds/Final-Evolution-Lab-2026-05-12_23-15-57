// lane/open-fire: the repairs the scripted player asked for, each held on its own.
import { afterEach, describe, expect, it } from 'vitest';
import { neutralInput, type MoveInput } from '../contracts';
import { resetCombatSlice2ServerFlags, setCombatSlice2ServerFlags } from '../combat/barsTuning';
import { mountReason } from '../movement/riding';
import { routeStoryInput, settleStoryInput, storyInputState } from '../story/input';
import { BRMatch, BR_PLAYER_ID } from '../br/match';
import { createInputMapper } from './inputMap';
import { bindAdventureKeys } from './keys';
import { castWords, fuseWords, MoveNotes, NOTE_SEC } from './moveNotes';
import { showMovesFilter } from './showMoves';
import { zoneMoveOnly } from '../../modes/CoastZoneMode';
import { openPlace, Run } from './fireKit';
import type { FelInput } from '../../core/InputBus';

const FILL = { camYaw: 0, state: 'ground' } as const;
afterEach(() => { resetCombatSlice2ServerFlags(); });

describe('a stick held across a scene', () => {
  it('goes on steering when play resumes; a held button does not come back', () => {
    const m = createInputMapper(), st = storyInputState();
    const runner = { blocking: false, press() {}, release() {}, move() {} };
    const send = (e: FelInput) => routeStoryInput(e, runner as never, m, st);
    send({ t: 'stick', side: 'L', x: 0, y: -1 }); send({ t: 'button', btn: 'L1', pressed: true });
    runner.blocking = true; settleStoryInput(runner as never, m, st);
    expect(m.fill(neutralInput(), FILL).move.y).toBeCloseTo(0);
    runner.blocking = false; settleStoryInput(runner as never, m, st);
    const out = m.fill(neutralInput(), FILL);
    expect(out.move.y).toBe(1);
    expect(out.guardHeld).toBe(false);
  });
  it('a stick let go during the scene stays let go', () => {
    const m = createInputMapper(), st = storyInputState();
    const runner = { blocking: false, press() {}, release() {}, move() {} };
    routeStoryInput({ t: 'stick', side: 'L', x: 1, y: 0 }, runner as never, m, st);
    runner.blocking = true; routeStoryInput({ t: 'stick', side: 'L', x: 0, y: 0 }, runner as never, m, st);
    runner.blocking = false; settleStoryInput(runner as never, m, st);
    expect(m.fill(neutralInput(), FILL).move.x).toBe(0);
  });
});

describe('the one FUSE / RIDE button', () => {
  it('rides with the bond bar full while the story still holds the fuse back', () => {
    const r = new Run(openPlace('hub.new'), 'pad', true, null);
    const q = r.place.partner()!;
    const spec = { canRide: true } as never;
    r.me.fusion.meter = 1;
    expect(mountReason(r.me, q, spec, 5, null)).toBe('fusing');
    expect(mountReason(r.me, q, spec, 5, null, false)).toBe('ok');
    r.dispose();
  });
});

describe('the keys', () => {
  it('1-4 are the d-pad, Z and X the right stick, and losing the window lets go', () => {
    const on: Record<string, (e: never) => void> = {}, got: FelInput[] = [];
    const off = bindAdventureKeys((e) => got.push(e), { addEventListener: (t, f) => { on[t] = f; }, removeEventListener: (t) => { delete on[t]; } });
    const key = (type: string, k: string, extra = {}) => on[type]({ key: k, type, ...extra } as never);
    key('keydown', '2'); key('keydown', '2', { repeat: true }); key('keyup', '2');
    expect(got).toEqual([{ t: 'dpad', dir: 'down', pressed: true }, { t: 'dpad', dir: 'down', pressed: false }]);
    got.length = 0; key('keydown', 'X'); key('keydown', 'z', { ctrlKey: true });
    expect(got).toEqual([{ t: 'stick', side: 'R', x: 0.6, y: 0 }]);   // (0.85 before the join: under the flick now, so turning the view never passes the lock)
    got.length = 0; on.blur({} as never);
    expect(got).toEqual([{ t: 'stick', side: 'R', x: 0, y: 0 }]);
    off(); expect(Object.keys(on)).toEqual([]);
  });
});

describe('why a press did nothing', () => {
  it('is said in a few plain words for two seconds, and not when the button rode instead', () => {
    let casts = 0, fuses = 0, mounted: ((e: unknown) => void) | null = null;
    const n = new MoveNotes({
      playerId: 'p1', bus: { on: (_: string, f: (e: unknown) => void) => { mounted = f; return () => {}; } } as never,
      magic: { refusalsOf: () => casts, lastRefusal: () => 'unknown' }, partner: { fuseRefusals: () => fuses, lastFuseRefusal: () => 'locked' },
    });
    expect(n.update(0.1)).toBeNull();
    casts++; expect(n.update(0.1)).toBe(castWords('unknown'));
    expect(n.update(NOTE_SEC + 0.1)).toBeNull();
    fuses++; mounted!({ riderId: 'p1' }); expect(n.update(0.1)).toBeNull();
    fuses++; expect(n.update(0.1)).toBe(fuseWords('locked'));
  });
});

describe('the drive bar (its switch on)', () => {
  it('fills by fighting, and the ultimate comes from holding guard + heavy; a short press with a full bar does not spend it all', () => {
    setCombatSlice2ServerFlags({ combatBars: true, combatEnergy: true });
    const r = new Run(openPlace('yard'), 'pad', true, null);
    const f = r.foe(); r.tick(4);
    const drive = () => r.place.combat.driveOf(r.me.id);
    const d0 = drive();
    for (let i = 0; i < 6; i++) { r.me.stats.stamina.cur = r.me.stats.stamina.max; r.tap('light', 3, 30); }
    expect(drive()).toBeGreaterThan(d0);
    expect(r.place.combat.comboOf(r.me.id)).toBeGreaterThan(0);
    const fill = () => { for (let i = 0; i < 40; i++) r.place.bus.emit('damage', { tSec: r.place.tSec(), sourceId: f.id, targetId: r.me.id, amount: 0, source: 'strike', element: null, outcome: 'parried', staminaDamage: 0, poiseDamage: 0, staggerSec: 0, launch: false, knockback: null }); };
    r.tick(70); fill(); expect(drive()).toBe(100);
    r.hold('guard'); r.tick(6); r.tap('heavy', 6, 50); r.release('guard');
    expect(drive()).toBeGreaterThan(20);
    r.tick(80); fill();
    r.me.stats.stamina.cur = r.me.stats.stamina.max;
    r.hold('guard'); r.tick(6); r.hold('heavy'); r.tick(45); r.release('heavy'); r.release('guard'); r.tick(4);
    expect(drive()).toBeLessThan(5);
    r.dispose();
  });
  it('off: guard + heavy starts on the press, as before', () => {
    const r = new Run(openPlace('yard'), 'pad', true, null);
    r.foe(); r.tick(4); r.mark();
    r.hold('guard'); r.tick(4); r.hold('heavy'); r.tick(2);
    expect(r.trace.moves.length).toBe(1);
    r.dispose();
  });
});

describe('slow-time in a spell slot', () => {
  it('holding CAST on that slot slows time, on touch too', () => {
    const r = new Run(openPlace('hub.after'), 'touch', true, null);
    r.setupTap('slotNext'); r.me.stats.energy.cur = r.me.stats.energy.max; r.mark();
    r.hold('cast'); r.tick(20);
    expect(r.trace.seen.has('slow')).toBe(true);
    r.release('cast'); r.tick(4);
    expect(r.place.magic.slowTimeActive(r.me.id)).toBe(false);
    r.dispose();
  });
});

describe('stick back + heavy', () => {
  const back = (meter: number, ahead = 1.6): Run => {
    const r = new Run(openPlace('yard'), 'pad', true, null); r.partnerAway(); r.foe({ ahead }); r.tick(4);
    r.me.stats.special = meter; r.mark(); r.stick(0, -1); r.tick(1); r.tap('heavy'); r.stick(0, 0); r.tick(50);
    r.dispose(); return r;
  };
  it('throws the special with no lock on, and only with the meter for it and a foe in reach', () => {
    expect(back(0.6).trace.supers.some((s) => s.id === 'adventure.special')).toBe(true);
    expect(back(0.3).trace.supers).toEqual([]);
    expect(back(0.6, 4).trace.supers).toEqual([]);
  });
});

it('a spell slot picked on the way down into the royale is the slot CAST uses', () => {
  const m = new BRMatch({ seed: 11, fighters: 4 }), mapper = createInputMapper();
  m.setInputSource(BR_PLAYER_ID, (out) => mapper.fill(out, { camYaw: 0, state: m.player?.state ?? 'ground' }));
  m.step(); expect(m.phase).toBe('drop');
  mapper.onInput({ t: 'dpad', dir: 'right', pressed: true }); m.step(); mapper.onInput({ t: 'dpad', dir: 'right', pressed: false }); m.step();
  expect(mapper.slot()).toBe(1);
  expect(m.magic.selectedSlot(BR_PLAYER_ID)).toBe(1);
  m.dispose();
});

it('MoveInput carries the heavy button held', () => {
  const m = createInputMapper(), out: MoveInput = neutralInput();
  m.onInput({ t: 'button', btn: 'Y', pressed: true }); m.fill(out, FILL); m.fill(out, FILL);
  expect(out.attackHeavy).toBe(false); expect(out.attackHeavyHeld).toBe(true);
});

describe('Venice, the city and the coast (world.showMoves, 0 = no fights there)', () => {
  const pressed = (): MoveInput => Object.assign(neutralInput(), { attackLight: true, attackHeavy: true, attackHeavyHeld: true, guardHeld: true, magic: true, magicHeld: true, lock: true, focusHeld: true, fuse: true, partner: true, jump: true });
  it('off: every fight press is thrown away, as before', () => {
    const o = showMovesFilter(pressed(), zoneMoveOnly, false, false);
    expect([o.attackLight, o.attackHeavy, o.attackHeavyHeld, o.guardHeld, o.magic, o.magicHeld, o.lock, o.focusHeld, o.fuse, o.partner]).toEqual(Array(10).fill(false));
    expect(o.jump).toBe(true);
  });
  it('on: strikes, guard and spells play; lock, slow-time and the partner stay out; a spot keeps its buttons', () => {
    const o = showMovesFilter(pressed(), zoneMoveOnly, true, false);
    expect([o.attackLight, o.attackHeavy, o.guardHeld, o.magic]).toEqual([true, true, true, true]);
    expect([o.lock, o.focusHeld, o.fuse, o.partner]).toEqual([false, false, false, false]);
    expect(showMovesFilter(pressed(), zoneMoveOnly, true, true).attackLight).toBe(false);
  });
});
