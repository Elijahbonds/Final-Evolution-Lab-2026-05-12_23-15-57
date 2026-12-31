// lane/lock-swarm: the lock-on's repairs (always on) and the crowd's rules (combat.swarm, 0 by default), through the real host.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { emptyAdventureSave, neutralInput, type ActorId, type MoveInput } from '../contracts';
import { AdventureHost } from '../host/AdventureHost';
import { createInputMapper, DIGIT_DPAD, LOCK_KEYS, lockKey } from '../host/inputMap';
import { stickBasis } from '../host/stickBasis';
import { clearBetween, flat, groundYOf } from '../world/pieces';
import { MONSTERS, type MonsterArchetype, type MonsterDef } from './monsters/defs';
import { inPicture, turnsFor } from './swarm';
import { lockLine } from './lock';
import { DEBRIS, RIM } from '../world/ch2/bestiary';
import { STORY_BESTIARY } from '../world/ch1/bestiary';
import { spellAim } from '../magic/cast';
import { SWARM, SWARM_ON, forceLockSwarmForTests } from './swarmTuning';

const DT = 1 / 60;
const pieces = [flat('g', -90, 90, -90, 90, 0)];
const host = (seed = 5) => new AdventureHost({
  world: { groundY: (x, z) => groundYOf(pieces, x, z), clear: (a, b) => clearBetween(pieces, a, b), rails: { id: 'n', segments: [] }, walls: [], bounds: { minX: -90, maxX: 90, minZ: -90, maxZ: 90 } },
  save: emptyAdventureSave(0), playerSpawn: { pos: { x: 0, y: 0, z: 0 }, yaw: 0 }, seed,
});
const add = (h: AdventureHost, id: string, k: MonsterArchetype, x: number, z: number, over: Partial<MonsterDef> = {}) => h.spawnMonster({ ...MONSTERS[k], ...over }, id, { x, y: 0, z });
const still: Partial<MonsterDef> = { aggroM: 0.01, hp: 9999 };
const drive = (h: AdventureHost, fill: (i: MoveInput) => void) => h.setInputSource(h.playerId, (o) => { Object.assign(o, neutralInput(), { camYaw: o.camYaw }); fill(o); });
const run = (h: AdventureHost, sec: number, each?: () => void) => { for (let t = 0; t < sec; t += DT) { h.frame(DT); each?.(); } expect(h.errors).toEqual([]); };
afterEach(() => forceLockSwarmForTests(null));

describe('repairs', () => {
  it('a stick held sideways while locked walks round the enemy instead of running away from it', () => {
    const far = (hard: boolean) => {
      const h = host(), s = { latchedYaw: null as number | null }, me = h.player; let press = true;
      add(h, 'b', 'brute', 0, 4, still);
      drive(h, (i) => {
        const t = h.world.actors.get('b')!;
        const live = Math.atan2(t.pos.x - me.pos.x, t.pos.z - me.pos.z);   // the fight camera: behind you, looking at it
        i.lock = press; press = false; i.move.x = 1; i.camYaw = stickBasis(s, live, true, false, hard && !!me.lock?.hard);
      });
      run(h, 4); expect(me.lock?.hard).toBe(true);
      const t = h.world.actors.get('b')!; const d = Math.hypot(t.pos.x - me.pos.x, t.pos.z - me.pos.z); h.dispose(); return d;
    };
    expect(far(true)).toBeLessThan(6);
    expect(far(false)).toBeGreaterThan(12);   // the control: the latched basis it had before
  });
  it('the basis still latches on a plain run and lets go with the stick', () => {
    const s = { latchedYaw: null as number | null };
    expect(stickBasis(s, 1, true, false, false)).toBe(1); expect(stickBasis(s, 2, true, false, false)).toBe(1);
    expect(stickBasis(s, 2, true, true, false)).toBe(2); expect(stickBasis(s, 3, false, false, false)).toBe(3); expect(s.latchedYaw).toBeNull();
  });
  it('a fresh lock takes the enemy, not the harmless light that floats nearer', () => {
    const h = host(); let press = true;
    add(h, 'light', 'flyer', 0.5, 5, { aggroM: 0, keepAwayM: 0, retreatSec: 0 }); add(h, 'foe', 'brute', 1.5, 9, { moveSpeed: 0 } as never);
    drive(h, (i) => { i.lock = press; press = false; }); h.frame(DT); h.frame(DT);
    expect(h.player.lock?.actorId).toBe('foe');
    h.dispose();
    const g = host(); press = true; add(g, 'light', 'flyer', 0.5, 5, { aggroM: 0 });   // alone, it can still be chosen (the chasm's chain)
    drive(g, (i) => { i.lock = press; press = false; }); g.frame(DT); g.frame(DT); expect(g.player.lock?.actorId).toBe('light'); g.dispose();
  });
  it('while a living foe is in reach neither a press nor a flick takes an anchor, however near or straight ahead; with none, it does (lane/monster-bar)', () => {
    const h = host(); let press = true, look = 0; const lock = () => h.player.lock?.hard ? h.player.lock.actorId : null, tap = () => { press = true; h.frame(DT); h.frame(DT); };
    h.spawnMonster(RIM, 'rim.n', { x: 0, y: 0, z: 3 }); h.spawnMonster(DEBRIS, 'debris.1', { x: 3, y: 0, z: 3 }); add(h, 'foe', 'brute', -2, -17, still);   // the rims in the picture, the foe far behind
    drive(h, (i) => { i.lock = press; press = false; i.look.x = look; }); tap(); expect(lock()).toBe('foe');
    for (const x of [1, 0, -1, 0]) { look = x; h.frame(DT); h.frame(DT); expect(lock()).toBe('foe'); }
    tap(); expect(lock()).toBeNull(); h.world.actors.get('foe')!.stats.hp.cur = 0; tap(); expect(['rim.n', 'debris.1']).toContain(lock()); h.dispose();
  });
  it('the line for a lock: a foe has its health, an anchor only TARGET; which things are anchors is written on them', () => {
    const h = host(), of = (id: string) => lockLine(h.world.actors.get(id)!, undefined, h.combat.isAnchor(id)); h.spawnMonster(RIM, 'rim.n', { x: 0, y: 0, z: 3 }); add(h, 'foe', 'brute', 0, 6, { hp: 40 });
    expect(of('rim.n')).toBe('TARGET'); expect(of('foe')).toBe('TARGET 40'); expect(lockLine({ kind: 'boss', stats: h.world.actors.get('foe')!.stats }, 'core', false)).toBe('BOSS · CORE 40'); h.dispose();
    expect(Object.entries(STORY_BESTIARY).filter(([, d]) => d.anchor).map(([k]) => k).sort()).toEqual(['debris', 'rim', 'wisp']); for (const d of Object.values(STORY_BESTIARY)) expect(!!d.anchor, d.id).toBe(d.poise === 999);
    const src = readFileSync('lib/babylon/modes/AdventureMode.ts', 'utf8'); expect(src.match(/lock: lock \? lockLine\(/g)!.length).toBe(2); expect(src).not.toMatch(/'TARGET'/);
  });
  it('the keyboard can pass the lock left and right (U / O), and the browser keeps its own shortcuts', () => {
    const h = host(), m = createInputMapper(); let press = true;
    add(h, 'mid', 'brute', 0, 6, still); add(h, 'left', 'brute', -4, 6, still); add(h, 'right', 'brute', 4, 6, still);
    h.setInputSource(h.playerId, (o) => { m.fill(o, { camYaw: 0, state: h.player.state }); if (press) { o.lock = true; press = false; } });
    const key = (k: string, type: string, ctrlKey = false) => lockKey(m, { key: k, type, repeat: false, ctrlKey, metaKey: false, altKey: false });
    h.frame(DT); h.frame(DT); expect(h.player.lock?.actorId).toBe('mid');
    expect(key('o', 'keydown')).toBe(true); run(h, 0.1); key('o', 'keyup'); run(h, 0.1); expect(h.player.lock?.actorId).toBe('right');
    key('U', 'keydown'); run(h, 0.1); key('U', 'keyup'); run(h, 0.1); expect(h.player.lock?.actorId).toBe('mid');
    key('u', 'keydown', true); run(h, 0.1); expect(h.player.lock?.actorId).toBe('mid');
    expect(key('q', 'keydown')).toBe(false); expect(lockKey(m, { key: 'u', type: 'keydown', repeat: false, ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'INPUT' } })).toBe(false); h.dispose();
  });
  it('those two keys are nobody else\'s: not the shared map\'s, not the d-pad digits, not the camera turn on Z / X, and every fighting mode listens to them', () => {
    const bus = readFileSync('lib/babylon/core/InputBus.ts', 'utf8'), map = bus.slice(bus.indexOf('const KEYMAP'), bus.indexOf('};', bus.indexOf('const KEYMAP')));
    const taken = new Set([...map.matchAll(/^  (\w+): \{ t:/gm)].map((q) => q[1]).concat(Object.keys(DIGIT_DPAD), ['w', 'a', 's', 'd', ' ', 'z', 'x', 'm', 'p']));
    expect(taken.has('i') && taken.has('shift')).toBe(true);   // the scan reads the real map
    for (const k of Object.keys(LOCK_KEYS)) expect(taken.has(k)).toBe(false);
    for (const [f, n] of [['AdventureMode', 2], ['AdventureBRMode', 1]] as const) expect(readFileSync(`lib/babylon/modes/${f}.ts`, 'utf8').split('lockKey(mapper, ev)').length - 1).toBe(n);
  });
  it('enemies do not stand inside each other', () => {
    const h = host(); for (let k = 0; k < 6; k++) add(h, `s${k}`, 'swarm', 0, 8);   // all six on one spot
    add(h, 'b', 'brute', 0.1, 8);
    drive(h, () => { h.player.stats.hp.cur = h.player.stats.hp.max; });
    run(h, 2); let inside = 0, n = 0;
    run(h, 4, () => { n++; const f = [...h.world.actors.values()].filter((a) => a.kind === 'monster'); for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) if (Math.hypot(f[i].pos.x - f[j].pos.x, f[i].pos.z - f[j].pos.z) < (f[i].radius + f[j].radius) * 0.75) { inside++; return; } });
    expect(inside / n).toBeLessThan(0.1); h.dispose();
  });
});

describe('combat.swarm', () => {
  const kinds: MonsterArchetype[] = ['brute', 'skitter', 'swarm', 'swarm', 'swarm', 'swarm', 'skitter', 'caster'];
  const crowd = (on: Parameters<typeof forceLockSwarmForTests>[0]) => { forceLockSwarmForTests(on); const h = host(9); kinds.forEach((k, i) => add(h, `${k}${i}`, k, Math.sin(i) * 6, (i % 2 ? -1 : 1) * (7 + (i % 3)))); drive(h, () => { h.player.stats.hp.cur = h.player.stats.hp.max; }); return h; };
  const foes = (h: AdventureHost) => [...h.world.actors.values()].filter((a) => a.kind === 'monster');

  it('ships off (owner, 2026-12-29), and off means every brain runs itself', () => {
    expect(SWARM_ON).toBe(0);
    const h = crowd(null); run(h, 2);
    expect(h.combat.swarm.phaseOn(h.playerId)).toBeNull(); expect(foes(h).every((a) => !h.combat.swarm.memberOf(a.id)!.turn)).toBe(true); h.dispose();
  });
  it('a limited number attack, never two on the same beat, and everyone gets a turn', () => {
    const h = crowd({ swarm: true, swarmRoles: false }), starts: number[] = [], who = new Set<ActorId>();
    h.bus.on('telegraph', (e) => { starts.push(h.tSec); who.add(e.actorId); });
    run(h, 25, () => { const n = foes(h).filter((a) => h.combat.telegraphOf(a.id)).length; expect(n).toBeLessThanOrEqual(turnsFor(kinds.length) + 1 + SWARM.rushExtra); });
    for (let i = 1; i < starts.length; i++) expect(starts[i] - starts[i - 1]).toBeGreaterThan(SWARM.startGapSec - 2 * DT);
    expect(who.size).toBe(kinds.length); h.dispose();
  });
  it('nobody winds up from outside the picture without showing itself first', () => {
    forceLockSwarmForTests({ swarm: true, swarmRoles: false }); let bad = 0, warned = 0;
    const h = host(4); for (let k = 0; k < 4; k++) add(h, `c${k}`, 'caster', (k - 1.5) * 2, -10);
    drive(h, () => { h.player.stats.hp.cur = h.player.stats.hp.max; });
    h.bus.on('telegraph', (e) => { const a = h.world.actors.get(e.actorId)!, m = h.combat.swarm.memberOf(e.actorId)!; if (!inPicture(h.player.pos.x, h.player.pos.z, 0, a.pos.x, a.pos.z)) { if (m.warn >= SWARM.warnSec) warned++; else bad++; } });
    run(h, 6); expect(bad).toBe(0); expect(warned).toBeGreaterThan(0); h.dispose();
  });
  it('a rush is called before it comes and a breather follows', () => {
    const h = crowd({ swarm: true, swarmRoles: false }), seen: string[] = []; const cues: string[] = [];
    run(h, 22, () => { const p = h.combat.swarm.phaseOn(h.playerId); if (p && seen[seen.length - 1] !== p) seen.push(p); h.combat.swarm.drainCues((k) => cues.push(k)); });
    expect(seen.slice(0, 5)).toEqual(['turns', 'call', 'rush', 'lull', 'turns']); expect(cues).toContain('call'); h.dispose();
  });
  it('a leader in the crowd (combat.swarmRoles): its fall shakes the rest', () => {
    const h = crowd({ swarm: true, swarmRoles: true }); run(h, 1);
    const lead = foes(h).find((a) => h.combat.swarm.isLeader(a.id))!; expect(lead.id).toBe('brute0');
    lead.stats.hp.cur = 0; const cues: string[] = []; run(h, 0.2, () => h.combat.swarm.drainCues((k) => cues.push(k))); expect(cues).toEqual(['broken']);
    let attacks = 0; h.bus.on('telegraph', () => attacks++); run(h, 1.5); expect(attacks).toBe(0); h.dispose();
  });
  it('one or two enemies fight exactly as with the switch off', () => {
    const trace = (on: boolean) => { forceLockSwarmForTests({ swarm: on }); const h = host(3); add(h, 'a', 'brute', 1, 6); add(h, 'b', 'skitter', -2, 7); drive(h, () => {}); const out: number[] = []; run(h, 8, () => out.push(...foes(h).map((a) => a.pos.x + a.pos.z * 1000))); h.dispose(); return out; };
    expect(trace(true)).toEqual(trace(false));
  });
});

describe('the lock by itself (combat.lockAim)', () => {
  const press = (h: AdventureHost, o: { push?: { x: number; y: number } } = {}) => { let p = 2; drive(h, (i) => { i.lock = p === 1; if (p > 0) p--; if (p > 0 && o.push) Object.assign(i.move, o.push); if (o.push && !h.player.lock?.hard) Object.assign(i.move, o.push); }); };
  it('goes to the one the stick is pushed at, though another is nearer the middle', () => {
    const pick = (on: boolean) => { forceLockSwarmForTests({ lockAim: on }); const h = host(); add(h, 'mid', 'brute', 0, 6, still); add(h, 'side', 'brute', 7, 5, still); press(h, { push: { x: 0.8, y: 0.6 } }); run(h, 0.1); const id = h.player.lock?.actorId; h.dispose(); return id; };
    expect(pick(true)).toBe('side'); expect(pick(false)).toBe('mid');
  });
  it('a knock-out passes it on after a beat; the lock button still lets go', () => {
    forceLockSwarmForTests({ lockAim: true }); const h = host(); add(h, 'a', 'brute', 0, 6, still); add(h, 'b', 'brute', 3, 8);
    let tap = true; drive(h, (i) => { i.lock = tap; tap = false; }); run(h, 0.1); expect(h.player.lock).toMatchObject({ actorId: 'a', hard: true });
    h.world.actors.get('a')!.stats.hp.cur = 0; run(h, 0.1); expect(h.player.lock?.hard ?? false).toBe(false); run(h, 0.3); expect(h.player.lock).toMatchObject({ actorId: 'b', hard: true });
    tap = true; run(h, 1); expect(h.player.lock?.hard ?? false).toBe(false); h.dispose();
  });
  it('going on by itself it takes one on the ground before a nearer one high up; a press still reaches the flyer', () => {
    forceLockSwarmForTests({ lockAim: true }); const h = host(); add(h, 'a', 'brute', 0, 5, still); add(h, 'b', 'brute', 4, 8);
    const f = h.spawnMonster({ ...MONSTERS.flyer, attacks: [], hp: 9999 }, 'f', { x: 0.5, y: 3, z: 6 }, { fly: true }); let tap = false; drive(h, (i) => { i.lock = tap; tap = false; });
    h.player.lock = { actorId: 'a', sinceSec: 0, hard: true }; run(h, 0.05); h.world.actors.get('a')!.stats.hp.cur = 0; run(h, 0.5);
    expect(f.pos.y).toBeGreaterThan(2.5); expect(h.player.lock).toMatchObject({ actorId: 'b', hard: true });
    tap = true; run(h, 0.05); h.world.actors.get('b')!.stats.hp.cur = 0; tap = true; run(h, 0.05); expect(h.player.lock).toMatchObject({ actorId: 'f', hard: true }); h.dispose();
  });
  it('never goes on to one that has noticed nobody, and the soft aim sets no partner on it', () => {
    forceLockSwarmForTests({ lockAim: true }); const h = host(); add(h, 'a', 'brute', 0, 6, still); add(h, 'calm', 'brute', 1, 8, still);
    let tap = true; drive(h, (i) => { i.lock = tap; tap = false; }); run(h, 0.1); h.world.actors.get('a')!.stats.hp.cur = 0; run(h, 1);
    expect(h.player.softAim).toBe('calm'); expect(h.player.lock).toBeNull(); h.dispose();
    const g = host(); add(g, 'rim', 'flyer', 0, 6, { aggroM: 0, keepAwayM: 0, retreatSec: 0 }); drive(g, () => {}); run(g, 0.5); expect(g.player.softAim ?? null).toBeNull(); g.dispose();   // a rim or a light draws no ring
      // the partner's brain reads player.lock and nothing else
  });
  it('with nothing chosen there is a soft aim for a spell, and it never counts as a lock', () => {
    forceLockSwarmForTests({ lockAim: true }); const h = host(); add(h, 'a', 'brute', 0.5, 8, still); let locks = 0; h.bus.on('lock', () => locks++);
    drive(h, () => {}); run(h, 0.5); expect(h.player.softAim).toBe('a'); expect(h.player.lock).toBeNull(); expect(spellAim(h.player, h.world).target?.id).toBe('a'); expect(locks).toBe(0); expect(h.camera.rig().hint).toBe('follow'); h.dispose();
  });
});
