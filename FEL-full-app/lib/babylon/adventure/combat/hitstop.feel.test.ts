import { describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { HostClock } from '../host/clock';
import { juicePolicy } from '@/lib/a11y/reducedMotion';
import {
  COMBAT_FEEL_HITSTOP_CAP_MS,
  COMBAT_FEEL_HITSTOP_MS,
  COMBAT_FEEL_LIGHT_RETRIGGER_GAP_MS,
  computeFeelHitStopMs,
} from './barsTuning';
import { createCombatSystem } from './index';
import { bindCombatView } from './view';
import { createArena, makeActor } from './testArena';

describe('FEL Quality Phase 3 Slice 1 — #13 Crisp capped hit-stop', () => {
  it('maps every hit class to the §2.2 table (35/60/70/90/85/70) and never exceeds 90 ms', () => {
    const map = new Map<string, number>();
    expect(computeFeelHitStopMs({ outcome: 'hit', amount: 10, launch: false, finisher: false, sourceId: 'me', targetId: 'foe' }, 'me', 1000, map)).toBe(35);
    expect(computeFeelHitStopMs({ outcome: 'hit', amount: 20, launch: false, finisher: false, sourceId: 'me', targetId: 'foe' }, 'me', 1000, map)).toBe(60);
    expect(computeFeelHitStopMs({ outcome: 'hit', amount: 10, launch: true, finisher: false, sourceId: 'me', targetId: 'foe' }, 'me', 1000, map)).toBe(70);
    expect(computeFeelHitStopMs({ outcome: 'hit', amount: 10, launch: true, finisher: true, sourceId: 'me', targetId: 'foe' }, 'me', 1000, map)).toBe(90);
    expect(computeFeelHitStopMs({ outcome: 'parried', amount: 0, launch: false, finisher: false, sourceId: 'foe', targetId: 'me' }, 'me', 1000, map)).toBe(85);
    expect(computeFeelHitStopMs({ outcome: 'guardBreak', amount: 0, launch: false, finisher: false, sourceId: 'me', targetId: 'foe' }, 'me', 1000, map)).toBe(70);

    for (const v of Object.values(COMBAT_FEEL_HITSTOP_MS)) {
      expect(v).toBeLessThanOrEqual(COMBAT_FEEL_HITSTOP_CAP_MS);
    }
  });

  it('enforces the 120 ms real-time light re-trigger gap per target without blocking other targets', () => {
    const sc = new Scene(new NullEngine());
    new FreeCamera('c', new Vector3(0, 2, -6), sc);
    const ar = createArena();
    const combat = createCombatSystem({ seed: 4 });
    ar.add(makeActor('me', { x: 0, z: 0 }));
    ar.add(makeActor('f1', { x: 0, z: 2 }, { kind: 'monster', team: -1, hp: 200 }));
    ar.add(makeActor('f2', { x: 2, z: 2 }, { kind: 'monster', team: -1, hp: 200 }));

    let clockMs = 1000;
    const stops: number[] = [];
    const view = bindCombatView({
      scene: sc,
      bus: ar.bus,
      combat,
      actors: ar.actors,
      localPlayerId: 'me',
      combatFeel: true,
      nowMs: () => clockMs,
      juice: { hitStop: (ms = 70) => stops.push(ms), shake: () => {} },
      burst: () => {},
    });

    const light = (targetId: string) => ar.bus.emit('damage', {
      sourceId: 'me', targetId, amount: 12, outcome: 'hit', poise: 0, launch: false, finisher: false, at: { x: 0, y: 0, z: 2 },
    });

    light('f1'); // fires (35)
    clockMs += 50;
    light('f1'); // suppressed (< 120 ms on same target)
    light('f2'); // fires (different target)
    clockMs += COMBAT_FEEL_LIGHT_RETRIGGER_GAP_MS;
    light('f1'); // fires (>= 120 ms later)

    expect(stops).toEqual([35, 35, 35]);
    view.dispose();
    sc.dispose();
  });

  it('HostClock 30 fps and 60 fps deterministic checks: requested <= observed < requested + dt, overlap keeps max remaining', () => {
    const values = [35, 60, 70, 85, 90];
    for (const fps of [30, 60]) {
      const dt = 1 / fps;
      for (const ms of values) {
        const clk = new HostClock();
        const req = ms / 1000;
        clk.hitStop(req);
        let elapsed = 0;
        let frozenConsumed = 0;
        for (let i = 0; i < 60; i++) {
          const before = clk.hitStopSec;
          const steps = clk.stepsFor(dt);
          frozenConsumed += before - clk.hitStopSec;
          elapsed += dt;
          if (steps > 0) break;
        }
        expect(frozenConsumed).toBeCloseTo(req, 6);
        expect(elapsed).toBeGreaterThanOrEqual(req - 1e-6);
        expect(elapsed).toBeLessThan(req + dt + clk.stepSec + 1e-6);
        expect(frozenConsumed).toBeLessThanOrEqual(0.09 + 1e-6);
      }
    }

    // Overlap: 85 ms, then 35 ms 10 ms later -> ends at 85 ms mark (not 120 ms)
    const clk = new HostClock();
    const dt = 1 / 100; // 10 ms steps
    clk.hitStop(0.085);
    expect(clk.stepsFor(dt)).toBe(0); // 10 ms elapsed, 75 ms left
    clk.hitStop(0.035); // max(75, 35) = 75 ms left
    let total = dt;
    for (let i = 0; i < 20; i++) {
      const s = clk.stepsFor(dt);
      total += dt;
      if (s > 0) break;
    }
    expect(total).toBeGreaterThanOrEqual(0.085 - 1e-6);
    expect(total).toBeLessThan(0.115);
  });

  it('reduced-motion body freeze stays <= 30 ms while sim freeze keeps full feel value', () => {
    expect(juicePolicy(true).hitStopMs(85)).toBeLessThanOrEqual(30);
    expect(juicePolicy(false).hitStopMs(90)).toBe(90);
  });
});
