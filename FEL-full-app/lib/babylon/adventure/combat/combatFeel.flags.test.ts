import { describe, expect, it, afterEach } from 'vitest';
import { FreeCamera, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { isCombatFeelEnabled } from '@/lib/flags';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import { COMBAT_FEEL_ON, combatFeelOn, setCombatFeelServerFlag } from './barsTuning';
import { createCombatSystem } from './index';
import { bindCombatView } from './view';
import { createArena, makeActor } from './testArena';

describe('FEL Quality Phase 3 Slice 1 — fel.combat.feel switch contract', () => {
  const prevEnv = process.env.COMBAT_FEEL_ENABLED;
  afterEach(() => {
    setCombatFeelServerFlag(false);
    if (prevEnv === undefined) delete process.env.COMBAT_FEEL_ENABLED;
    else process.env.COMBAT_FEEL_ENABLED = prevEnv;
  });

  it('COMBAT_FEEL_ON ships at 0 and knob combat.feel defaults to 0', () => {
    expect(COMBAT_FEEL_ON).toBe(0);
    expect(combatFeelOn()).toBe(false);
    const row = FEEL_KNOBS.find((k) => k.id === 'combat.feel');
    expect(row).toBeDefined();
    expect(row?.def).toBe(0);
    expect(row?.min).toBe(0);
    expect(row?.max).toBe(1);
    expect(row?.step).toBe(1);
    expect(row?.group).toBe('Combat · bars and supers');
  });

  it('isCombatFeelEnabled() is false when unset, "0", or "false", and true only when enabled', () => {
    delete process.env.COMBAT_FEEL_ENABLED;
    expect(isCombatFeelEnabled()).toBe(false);
    process.env.COMBAT_FEEL_ENABLED = '0';
    expect(isCombatFeelEnabled()).toBe(false);
    process.env.COMBAT_FEEL_ENABLED = 'false';
    expect(isCombatFeelEnabled()).toBe(false);
    process.env.COMBAT_FEEL_ENABLED = '1';
    expect(isCombatFeelEnabled()).toBe(true);
  });

  it('feel OFF leaves view.ts requesting exact pre-Phase-3 60 / 90 / 110 and nothing for light or guardBreak', () => {
    const sc = new Scene(new NullEngine());
    new FreeCamera('c', new Vector3(0, 2, -6), sc);
    const ar = createArena();
    const combat = createCombatSystem({ seed: 3 });
    ar.add(makeActor('me', { x: 0, z: 0 }));
    ar.add(makeActor('foe', { x: 0, z: 2 }, { kind: 'monster', team: -1, hp: 200 }));
    const stops: number[] = [];
    const view = bindCombatView({
      scene: sc,
      bus: ar.bus,
      combat,
      actors: ar.actors,
      localPlayerId: 'me',
      combatFeel: false,
      juice: { hitStop: (ms = 70) => stops.push(ms), shake: () => {} },
      burst: () => {},
    });

    // Light hit -> none
    ar.bus.emit('damage', { sourceId: 'me', targetId: 'foe', amount: 10, outcome: 'hit', poise: 0, launch: false, finisher: false, at: { x: 0, y: 0, z: 2 } });
    // Guard break -> none
    ar.bus.emit('damage', { sourceId: 'me', targetId: 'foe', amount: 0, outcome: 'guardBreak', poise: 0, launch: false, finisher: false, at: { x: 0, y: 0, z: 2 } });
    // Heavy -> 60
    ar.bus.emit('damage', { sourceId: 'me', targetId: 'foe', amount: 24, outcome: 'hit', poise: 0, launch: false, finisher: false, at: { x: 0, y: 0, z: 2 } });
    // Finisher -> 90
    ar.bus.emit('damage', { sourceId: 'me', targetId: 'foe', amount: 30, outcome: 'hit', poise: 0, launch: true, finisher: true, at: { x: 0, y: 0, z: 2 } });
    // Parry -> 110
    ar.bus.emit('damage', { sourceId: 'me', targetId: 'foe', amount: 0, outcome: 'parried', poise: 0, launch: false, finisher: false, at: { x: 0, y: 0, z: 2 } });

    expect(stops).toEqual([60, 90, 110]);
    view.dispose();
    sc.dispose();
  });
});
