// Quality wave 6 loose end (pass 18 noted it): with `advWin.shield` on, a roaming brute or caster that calmed and was roused
// again came back with a whole aura, because the roam mount changes a foe's mind by registering it again. roam/auraKeep.ts
// keeps the aura across that. Both switches ship 0. This file holds: off = registration exactly as before; on = the aura a
// foe had survives calm and rouse on the real host, through the real director. Nothing here was seen or played.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { fightStateOf } from '../combat/fightState';
import { MONSTERS } from '../combat/monsters/defs';
import { WIN_FOES } from '../combat/rings';
import { WIN_SHIELD } from '../combat/winSwitches';
import { createSandbox } from '../world/sandboxSetup';
import { keepAura } from './auraKeep';
import { mountRoam, type RoamHandle } from './mount';
import { safeSpotsForYard } from './place';
import { ROAM, ROAM_ENCOUNTERS } from './switches';
import { roamUi } from './uiBridge';

const knobs = (over: Record<string, number>): void => {
  setFeelUser(true); setFeelSession(null);
  for (const [id, v] of Object.entries(over)) expect(setFeelOverride(id, v), id).not.toBeNull();
};
/** Auras ship in boss fights only (advWin.bossesOnly); a roaming foe has one when that is 0, which is what this file is about. */
beforeEach(() => { knobs({ 'advWin.bossesOnly': 0 }); });
afterEach(() => { resetFeelForTests(); roamUi.set({ line: null, sub: null, bar01: null, tone: 'info' }); });

const DT = 1 / 60;
/** A day of the yard's schedule whose first group has a foe with an aura (found by running the days; the test checks it). */
const AURA_DAY = 510;
/** The brute's group is offered from level 5. The yard's player is written to this level each step (the test's write). */
const LEVEL = 12;

/** The yard, roaming on, its first group met. Returns the group's first foe that the win conditions give an aura. */
function meet(shield: number, day = AURA_DAY) {
  knobs({ 'advRoam.encounters': 1, 'advWin.shield': shield });
  const sb = createSandbox({ seed: 11 });
  const host = sb.host;
  const roam = mountRoam(host, { worldIds: [sb.spec.id], safe: safeSpotsForYard(sb.spec), phone: false, storage: null, day: () => day, publish: false }) as RoamHandle;
  const put = (x: number, z: number): void => {
    const p = host.player, q = host.partnerActor!;
    p.pos.x = x; p.pos.y = 0; p.pos.z = z; p.vel.x = 0; p.vel.y = 0; p.vel.z = 0; p.iframeSec = 0.5;
    q.pos.x = x + 1.2; q.pos.y = 0; q.pos.z = z - 1; q.vel.x = 0; q.vel.y = 0; q.vel.z = 0; q.iframeSec = 0.5;
  };
  const run = (sec: number, each?: () => void | boolean): void => { for (let i = 0, n = Math.round(sec / DT); i < n; i++) { host.player.stats.level = LEVEL; host.tick(); if (each?.() === true) return; } };
  run(60, () => roam.director.groups().length > 0);
  const g = roam.director.groups()[0];
  const m = g?.members.find((x) => (WIN_FOES[x.kind]?.aura ?? 0) > 0) ?? null;
  return { host, roam, put, run, g, m };
}

describe('wave 6: a roaming foe keeps its aura across calm and rouse', () => {
  it('both switches ship 1 (owner 2026-12-30); with advWin.shield at 0 nothing is read and nothing is put back', () => {
    expect(WIN_SHIELD).toBe(1);
    expect(ROAM_ENCOUNTERS).toBe(1);
    knobs({ 'advWin.shield': 0 });
    const sb = createSandbox({ seed: 11 });
    const a = sb.host.spawnMonster(MONSTERS.brute, 'test.brute', { x: 4, y: 0, z: 4 });
    expect(keepAura(a)).toBeNull();
    // registration as it always was: a worn aura is whole again after it (the field is not read while the switch is off)
    const fs = fightStateOf(a);
    expect(fs.shieldMax).toBe(WIN_FOES.brute.aura);
    fs.shield = 7;
    const none = keepAura(a);
    sb.host.combat.unregister(a.id); sb.host.combat.registerMonster(a, MONSTERS.brute); none?.();
    expect(fightStateOf(a).shield).toBe(WIN_FOES.brute.aura);
  });

  it('on: the aura read before a re-registration is the aura after it; never more than the foe\'s own, never less than none', () => {
    knobs({ 'advWin.shield': 1 });
    const sb = createSandbox({ seed: 11 });
    const a = sb.host.spawnMonster(MONSTERS.brute, 'test.brute', { x: 4, y: 0, z: 4 });
    const again = (): void => { const back = keepAura(a); expect(back).not.toBeNull(); sb.host.combat.unregister(a.id); sb.host.combat.registerMonster(a, MONSTERS.brute); back!(); };
    const fs = fightStateOf(a);
    again(); expect(fs.shield).toBe(WIN_FOES.brute.aura);   // whole stays whole (a first rouse)
    fs.shield = 12.5; again(); expect(fs.shield).toBe(12.5);
    fs.shield = 0; again(); expect(fs.shield).toBe(0);   // a broken aura stays broken
    fs.shield = 999; again(); expect(fs.shield).toBe(WIN_FOES.brute.aura);
    fs.shield = -3; again(); expect(fs.shield).toBe(0);
    expect(fs.shieldMax).toBe(WIN_FOES.brute.aura);
    // a foe with no aura has none after
    const s = sb.host.spawnMonster(MONSTERS.swarm, 'test.swarm', { x: 8, y: 0, z: 4 });
    const back = keepAura(s); sb.host.combat.unregister(s.id); sb.host.combat.registerMonster(s, MONSTERS.swarm); back!();
    expect(fightStateOf(s).shield).toBe(0);
  });

  for (const shield of [1, 0]) {
    it(`the real yard, advWin.shield ${shield}: wear an aura down, walk away until the group calms, come back until it is roused: ${shield ? 'the aura is the worn one' : 'the aura is whole again, as before'}`, () => {
      const { host, roam, put, run, g, m } = meet(shield);
      expect(g, 'a group within a minute').toBeTruthy();
      expect(m, `day ${AURA_DAY}'s first group has a foe with an aura (it is ${g.def.id})`).not.toBeNull();
      const a = host.world.actors.get(m!.id)!;
      const whole = WIN_FOES[m!.kind].aura;
      expect(fightStateOf(a).shield).toBe(whole);
      // stand near: the tell, then roused, the aura still whole
      put(g.anchor.x, g.anchor.z - 9);
      run(ROAM.tellSec + 0.4, () => { host.player.iframeSec = 0.5; host.partnerActor!.iframeSec = 0.5; });
      expect(g.state).toBe('roused');
      expect(fightStateOf(a).shield).toBe(whole);
      // the aura worn down (the test's write of what hits do; combat/winConditions.test.ts holds the hits themselves)
      const worn = whole / 4;
      fightStateOf(a).shield = worn;
      // walk away past the leash: the group calms
      put(g.anchor.x, g.anchor.z - ROAM.leashM - 8);
      run(0.2);
      expect(roam.log.filter((l) => l === `calmed:${g.def.id}`).length).toBe(1);   // calmed (a foe that never left home is resting at once)
      expect(host.inputs.get(m!.id)).not.toBe(host.combat.aiInputs.get(m!.id));
      expect(fightStateOf(a).shield).toBe(shield ? worn : whole);
      run(ROAM.returnMaxSec + 1);
      expect(g.state).toBe('resting');
      // come back: roused again
      fightStateOf(a).shield = worn;   // (off: written again, to show the rouse is what refills it)
      put(g.anchor.x, g.anchor.z - 9);
      run(ROAM.tellSec + 0.4, () => { host.player.iframeSec = 0.5; host.partnerActor!.iframeSec = 0.5; });
      expect(g.state).toBe('roused');
      expect(roam.log.filter((l) => l === `roused:${g.def.id}`).length).toBe(2);
      expect(host.inputs.get(m!.id)).toBe(host.combat.aiInputs.get(m!.id));   // its mind is the combat system's own again
      expect(fightStateOf(a).shield).toBe(shield ? worn : whole);
      expect(fightStateOf(a).shieldMax).toBe(whole);
      expect(host.errors).toEqual([]);
    });
  }

  it('the mount reaches it in one place, and no combat file was edited for it (it reads the record combat already exports)', () => {
    const mount = readFileSync('lib/babylon/adventure/roam/mount.ts', 'utf8');
    expect(mount).toMatch(/const aura = keepAura\(a\);\s*host\.combat\.unregister\(id\);\s*host\.combat\.registerMonster\(a, calm \? f\.calmDef : f\.def\);\s*aura\?\.\(\);/);
    expect((mount.match(/keepAura/g) ?? []).length).toBe(2);   // the import and the call
    for (const f of ['fightState', 'winConditions', 'winSwitches', 'index']) expect(readFileSync(`lib/babylon/adventure/combat/${f}.ts`, 'utf8'), f).not.toContain('auraKeep');
  });
});
