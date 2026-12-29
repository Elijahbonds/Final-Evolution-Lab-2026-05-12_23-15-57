import { SwarmDirector } from './swarm';
import { describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { MONSTERS, createMonsterActor } from './monsters/defs';
import { PLACEHOLDER_BOSS } from './bosses/defs';
import { createCombatSystem, type Telegraph } from './index';
import { bindCombatView } from './view';
import { createArena, makeActor } from './testArena';
import { StorySfx, type StoryCue, type StoryCueOpts } from '../audio/storySfx';
import {
  COMBAT_FEEL_BODY_FLASH_MIX,
  COMBAT_FEEL_REDUCED_SHELL_MIX,
  COMBAT_FEEL_TELL_COLORS,
  isTellNow,
  tellShapeFor,
} from './barsTuning';

describe('FEL Quality Phase 3 Slice 1 — #14 Readable enemy telegraphs', () => {
  it('maps every §3.2 attack kind + arcDeg to its distinct geometric ground shape', () => {
    expect(tellShapeFor('melee', 70)).toBe('cone');      // brute.overhead
    expect(tellShapeFor('melee', 200)).toBe('wideFan');  // brute.sweep
    expect(tellShapeFor('melee', 80)).toBe('cone');      // skitter.dart
    expect(tellShapeFor('melee', 90)).toBe('cone');      // swarm.nip / boss slam
    expect(tellShapeFor('melee', 220)).toBe('wideFan');  // boss sweep
    expect(tellShapeFor('projectile', 0)).toBe('lane');  // caster.bolt / boss shard
    expect(tellShapeFor('dive', 90)).toBe('landingDisc');// flyer.dive
    expect(tellShapeFor('nova', 360)).toBe('ring');      // boss roar

    // Verify against live defs
    expect(tellShapeFor(MONSTERS.brute.attacks[0].kind, MONSTERS.brute.attacks[0].arcDeg)).toBe('cone');
    expect(tellShapeFor(MONSTERS.brute.attacks[1].kind, MONSTERS.brute.attacks[1].arcDeg)).toBe('wideFan');
    expect(tellShapeFor(MONSTERS.caster.attacks[0].kind, MONSTERS.caster.attacks[0].arcDeg)).toBe('lane');
    expect(tellShapeFor(MONSTERS.flyer.attacks[0].kind, MONSTERS.flyer.attacks[0].arcDeg)).toBe('landingDisc');
    expect(tellShapeFor(PLACEHOLDER_BOSS.phases[0].opener.kind, PLACEHOLDER_BOSS.phases[0].opener.arcDeg)).toBe('ring');
  });

  it('activates the "now" colour strictly when <= 150 ms remain in wind-up', () => {
    expect(isTellNow(0.7, 0.5)).toBe(false);   // 350 ms left
    expect(isTellNow(0.7, 0.78)).toBe(false);  // 154 ms left
    expect(isTellNow(0.7, 0.79)).toBe(true);   // 147 ms left
    expect(isTellNow(0.38, 0.60)).toBe(false); // 152 ms left
    expect(isTellNow(0.38, 0.61)).toBe(true);  // 148.2 ms left
  });

  it('draws 1 body flash (120 ms) per wind-up, fires 1 release cue on windup->strike, cleans up on interrupt/death, and uses steady tint in reduced motion', () => {
    const sc = new Scene(new NullEngine());
    new FreeCamera('c', new Vector3(0, 2, -6), sc);
    const ar = createArena();
    ar.add(makeActor('me', { x: 0, z: 0 }));
    const foe = ar.add(createMonsterActor(MONSTERS.brute, 'f1', { x: 0, y: 0, z: 2 }));

    let currentTell: Telegraph | null = null;
    const fakeCombat = {
      telegraphOf: (id: string) => (id === 'f1' ? currentTell : null),
      partsOf: () => [],
      swarm: new SwarmDirector(),   // the lock's picture and the arrows read it (on since 2026-12-29); nobody is in it here
      projectiles: { shots: [] },
    } as unknown as ReturnType<typeof createCombatSystem>;

    let clockMs = 1000;
    let reduced = false;
    const releases: string[] = [];
    const view = bindCombatView({
      scene: sc,
      bus: ar.bus,
      combat: fakeCombat,
      actors: ar.actors,
      localPlayerId: 'me',
      combatFeel: true,
      nowMs: () => clockMs,
      reducedMotion: () => reduced,
      onTellRelease: (id) => releases.push(id),
      burst: () => {},
    });

    // Wind-up start: shell flashes at 0.6 mix
    currentTell = { attackId: 'brute.overhead', kind: 'melee', phase: 'windup', tellSec: 0.7, t01: 0.1, lineX: 0, lineZ: -1, range: 2.5, arcDeg: 70 };
    view.sync();
    const shell = sc.getMeshByName('adv_foe_tell_shell_0')!;
    expect(shell.isEnabled()).toBe(true);
    expect(shell.material?.alpha).toBeCloseTo(COMBAT_FEEL_BODY_FLASH_MIX, 3);
    expect(sc.getMeshByName('adv_tell_cone_f_0')?.isEnabled()).toBe(true);
    expect(sc.getMeshByName('adv_tell_0')?.isEnabled()).toBe(false); // legacy disc off

    // After 150 ms (> 120 ms flash): shell turns off cleanly (no second flash)
    clockMs += 150;
    currentTell = { ...currentTell, t01: 0.85 }; // now state (<= 150 ms left)
    view.sync();
    expect(shell.isEnabled()).toBe(false);

    // Transition windup -> strike: fires exactly 1 release cue
    currentTell = { ...currentTell, phase: 'strike', t01: 1 };
    view.sync();
    view.sync(); // repeated strike frame does not re-fire
    expect(releases).toEqual(['f1']);

    // New wind-up interrupted before strike -> 0 new release cues & shell hides immediately
    currentTell = null;
    view.sync();
    clockMs += 500;
    currentTell = { attackId: 'brute.sweep', kind: 'melee', phase: 'windup', tellSec: 0.55, t01: 0.05, lineX: 0, lineZ: -1, range: 2.3, arcDeg: 200 };
    view.sync();
    expect(shell.isEnabled()).toBe(true);
    currentTell = null; // interrupted
    view.sync();
    expect(shell.isEnabled()).toBe(false);
    expect(releases).toEqual(['f1']);

    // Reduced motion: steady 0.35 shell for entire wind-up, zero flash, clears on death
    reduced = true;
    clockMs += 500;
    currentTell = { attackId: 'brute.overhead', kind: 'melee', phase: 'windup', tellSec: 0.7, t01: 0.1, lineX: 0, lineZ: -1, range: 2.5, arcDeg: 70 };
    view.sync();
    expect(shell.isEnabled()).toBe(true);
    expect(shell.material?.alpha).toBeCloseTo(COMBAT_FEEL_REDUCED_SHELL_MIX, 3);
    clockMs += 300;
    view.sync();
    expect(shell.isEnabled()).toBe(true);
    expect(shell.material?.alpha).toBeCloseTo(COMBAT_FEEL_REDUCED_SHELL_MIX, 3);
    foe.stats.hp.cur = 0; // foe dies -> immediate clean restore
    view.sync();
    expect(shell.isEnabled()).toBe(false);

    view.dispose();
    sc.dispose();
  });

  it('StorySfx.tellRelease plays swish (0.22, pitch 1.6, tag story.tell.release) only when feel is ON', () => {
    const ar = createArena();
    ar.add(makeActor('me', { x: 0, z: 0 }));
    ar.add(makeActor('foe', { x: 2, z: 0 }, { kind: 'monster', team: -1, hp: 100 }));
    const played: { name: StoryCue; opts: StoryCueOpts }[] = [];
    const sfx = new StorySfx(ar.bus, {
      playerId: 'me',
      partnerId: null,
      actor: (id) => ar.actors.get(id),
      swingLock: () => 0,
    }, (name, opts) => played.push({ name, opts }));

    sfx.tellRelease('foe', false);
    expect(played.length).toBe(0);

    sfx.tellRelease('foe', true);
    expect(played.length).toBe(1);
    expect(played[0].name).toBe('swish');
    expect(played[0].opts.volume).toBeCloseTo(0.22, 3);
    expect(played[0].opts.pitch).toBeCloseTo(1.6, 3);
    expect(played[0].opts.tag).toBe('story.tell.release');
    sfx.dispose();
  });

  it('enemy timing, damage, and telegraph event count are strictly identical with feel ON vs OFF', () => {
    const runSim = (feelOn: boolean) => {
      const sc = new Scene(new NullEngine());
      new FreeCamera('c', new Vector3(0, 2, -6), sc);
      const ar = createArena();
      const combat = createCombatSystem({ seed: 9 });
      ar.add(makeActor('me', { x: 0, z: 0 }, { hp: 5000 }));
      const brute = ar.add(createMonsterActor(MONSTERS.brute, 'brute', { x: 0, y: 0, z: 2 }));
      combat.registerMonster(brute, MONSTERS.brute);
      let tells = 0;
      let dmgTotal = 0;
      ar.bus.on('telegraph', () => { tells++; });
      ar.bus.on('damage', (e) => { dmgTotal += e.amount; });
      const view = bindCombatView({
        scene: sc, bus: ar.bus, combat, actors: ar.actors, localPlayerId: 'me',
        combatFeel: feelOn, juice: { hitStop: () => {}, shake: () => {} }, burst: () => {},
      });
      const o = { aiInputs: [combat.aiInputs], moveLockOf: combat.moveLockOf, takeWarp: combat.takeWarp };
      for (let k = 0; k < 240; k++) {
        ar.step([combat], 1, o);
        view.sync();
      }
      const finalHp = ar.actors.get('me')!.hp;
      view.dispose();
      sc.dispose();
      return { tells, dmgTotal, finalHp };
    };
    const off = runSim(false);
    const on = runSim(true);
    expect(on).toEqual(off);
    expect(COMBAT_FEEL_TELL_COLORS.now).toBe('#ffb020');
  });
});
