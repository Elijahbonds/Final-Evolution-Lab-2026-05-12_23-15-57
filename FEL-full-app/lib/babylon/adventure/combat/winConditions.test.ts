// QUALITY PASS 17 (audit Phase 13: posture and shield breaks, knockback and ring-outs, light-burst KOs as win conditions):
// what a headless run can prove. The sim on the test arena, the real host and movement for the ring's restart, the view on a
// NullEngine scene, a server render of the HUD. Nothing here is a look at a screen or a hand on a pad: how any of it feels
// or reads is not claimed by these tests.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FreeCamera, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { fxKitOf } from '@/lib/babylon/visual/magicFx/kit';
import { FALL } from '@/lib/babylon/visual/magicFx/strikes';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { FEEL_KNOB_BY_ID, FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import { WinExtras, winExtrasOn } from '@/components/adventure/FightHud';
import type { AdventureActor } from '../contracts';
import { createSandbox } from '../world/sandboxSetup';
import { createCombatSystem, seededRng, type CombatSystem } from './index';
import { createArena, makeActor, type Arena } from './testArena';
import { applyHit, damageAmount, makeHitSpec, resetHitSpec, type HitSpec } from './damage';
import { fightStateOf } from './fightState';
import { MONSTERS, createMonsterActor, type MonsterArchetype, type MonsterDef } from './monsters/defs';
import { PLACEHOLDER_BOSS } from './bosses/defs';
import { AIR, GUARD, STAMINA } from './tuning';
import { combatHud } from './hud';
import { bindCombatView } from './view';
import { KO_STARLIGHT_HEX, combatKoBurstOn } from './barsTuning';
import { ARENA_RINGS, WIN_FOES, YARD_BOSS_RING, ringsFor, winFoeOf } from './rings';
import {
  AIR_FOLLOW, FIGHT_ENDS, KNOCKBACK, POSTURE, POSTURE_BREAK_SEC, POSTURE_MAX, RESULT_RESTART_WORDS, RESULT_WORDS, RING, RING_TEETER_SEC, SHIELD,
  addPosture, behindRingWall, finishFloor, hasPosture, knockbackSpeed, openPosture, posture01, resultLine, ringEdgeOf, ringOutBy, ringOutward,
  ringTakes, shieldMultOf, slideToRest, stepSlide, tickWin, winStateFor, winStateOf, type FightResult, type RingDef, type Seg, type Slide,
} from './winConditions';

const SWITCHES = ['posture', 'shield', 'knockback', 'ringOut', 'postureFinish', 'result', 'airFollow', 'hud'] as const;
type Switch = (typeof SWITCHES)[number];
/** Turn feel knobs on for this test (the panel open for this user, an unpaid run). */
const knobs = (over: Record<string, number>): void => {
  setFeelUser(true); setFeelSession(null);
  for (const [id, v] of Object.entries(over)) expect(setFeelOverride(id, v), id).not.toBeNull();   // null = the knob is not registered
};
const on = (...names: Switch[]): void => knobs(Object.fromEntries(names.map((n) => [`advWin.${n}`, 1])));
/** Seven of the eight ship on since 2026-12-30, in boss fights only; these tests are about each switch alone on any named foe, so they start from all off. */
const winOff = (): void => knobs({ ...Object.fromEntries(SWITCHES.map((n) => [`advWin.${n}`, 0])), 'advWin.bossesOnly': 0 });
beforeEach(winOff);
afterEach(() => resetFeelForTests());

const run = (c: CombatSystem) => ({ aiInputs: [c.aiInputs], moveLockOf: c.moveLockOf, takeWarp: c.takeWarp });
/** A foe with no brain: it stands where it is put. `winFoe` gives it a posture meter, as the data does for a yard foe. */
function dummy(ar: Arena, id: string, x: number, z: number, o: { hp?: number; winFoe?: boolean; aura?: number; armour?: boolean } = {}): AdventureActor {
  const a = ar.add(makeActor(id, { x, z }, { kind: 'monster', team: -1, hp: o.hp ?? 400, poise: 100_000, facingYaw: Math.PI }));
  const fs = fightStateOf(a);
  fs.winFoe = o.winFoe ?? true;
  if (o.aura) { fs.shieldMax = o.aura; fs.shield = o.aura; }
  if (o.armour) fs.hyperArmor = true;
  return a;
}
const spec = makeHitSpec();
/** Land one hit through the real pipeline. */
function hit(ar: Arena, from: AdventureActor | null, to: AdventureActor, o: Partial<HitSpec> = {}) {
  resetHitSpec(spec);
  Object.assign(spec, { base: 10, via: 'test', fromX: from ? from.pos.x : to.pos.x, fromZ: from ? from.pos.z : to.pos.z - 1 }, o);
  return applyHit(ar.bus, ar.tSec, from, to, spec);
}
/** Hold a guard on `a` that faces `from` and is too old to be a parry. */
function guard(a: AdventureActor, from: AdventureActor): void {
  const fs = fightStateOf(a);
  fs.guardWasHeld = true; fs.guardPressSec = fs.localSec - 1;
  a.facingYaw = Math.atan2(from.pos.x - a.pos.x, from.pos.z - a.pos.z);
}
/** The test arena's stand-in for A1 applies a takeWarp, not the `warp` field: this does what A1 does with the field. */
function applyWarps(ar: Arena): void {
  for (const a of ar.actors.values()) if (a.warp) { a.pos.x = a.warp.x; a.pos.y = a.warp.y; a.pos.z = a.warp.z; a.warp = null; }
}
const RING5: RingDef = { id: 'test.ring', shape: { kind: 'disc', x: 0, z: 0, r: 5 }, foes: 'all', player: true, restart: { x: 0, y: 0, z: -2 } };

// ── the replays ───────────────────────────────────────────────────────────────────────────────────────────────────
// The fights the existing tests play, as replays that return one string (every damage event, every KO, every phase change,
// and where and how every body ended), so a test can prove that a fight with the pass 17 switches off is the fight as it was
// before the pass, step for step. The inputs are the ones the existing tests send:
//   replayMinute  sim.test.ts "a minute of everything", the combat half (no magic system: that folder is another pass's).
//   replayBoss    bosses/boss.test.ts "a headless fight to the last phase" (lock the core, strings, rolls on the tells).
//   replayDuel    fight.test.ts's guard, parry, guard-break and string scenes, played back to back on one brute.
const opts = (c: CombatSystem) => ({ aiInputs: [c.aiInputs], moveLockOf: c.moveLockOf, takeWarp: c.takeWarp });
const f = (n: number): string => (Number.isFinite(n) ? n.toFixed(4) : String(n));

/** Everything that happened, and how every body ended. */
function fightLog(ar: Arena): string {
  const lines: string[] = [];
  for (const e of ar.log.damage) {
    lines.push(`d|${f(e.tSec)}|${e.sourceId}>${e.targetId}|${e.via}|${e.outcome}|${e.amount}|${f(e.staminaDamage)}|${f(e.poiseDamage)}|${f(e.staggerSec)}|${e.launch ? 1 : 0}|${e.knockback ? `${f(e.knockback.x)},${f(e.knockback.z)}` : '-'}`);
  }
  for (const e of ar.log.ko) lines.push(`k|${e.actorId}|${e.byId}`);
  for (const e of ar.log['boss:phase']) lines.push(`p|${e.bossId}|${e.phase}`);
  for (const a of ar.actors.values()) {
    lines.push(`a|${a.id}|${f(a.pos.x)},${f(a.pos.y)},${f(a.pos.z)}|${f(a.vel.x)},${f(a.vel.z)}|${f(a.stats.hp.cur)}|${f(a.stats.stamina.cur)}|${f(a.stats.poise.cur)}|${f(a.stunSec)}|${a.state}`);
  }
  return lines.join('\n');
}

/** FNV-1a, 32 bits, as hex: a fight's fingerprint. */
function digest(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

interface ReplayHooks {
  /** Called once the arena and the system exist, before the first step (a test opts an arena in, or watches the bus). */
  setup?: (ar: Arena, c: CombatSystem) => void;
}

/** sim.test.ts's minute, without the magic system: a party of two against the five archetypes and the boss. */
function replayMinute(seed: number, hooks: ReplayHooks = {}): string {
  const ar = createArena();
  const combat = createCombatSystem({ seed });
  const me = ar.add(makeActor('me', { x: 0, z: 0 }, { hp: 3000, level: 12 }));
  const pal = ar.add(makeActor('pal', { x: -2, z: -1 }, { kind: 'partner', hp: 3000, element: 'lightning', level: 12 }));
  me.partnerId = pal.id; pal.partnerId = me.id;
  const kinds: MonsterArchetype[] = ['brute', 'skitter', 'caster', 'flyer', 'swarm', 'swarm'];
  kinds.forEach((k, n) => {
    const a = (n / kinds.length) * Math.PI * 2;
    const m = ar.add(createMonsterActor(MONSTERS[k], `${k}${n}`, { x: Math.sin(a) * 9, y: 0, z: Math.cos(a) * 9 }));
    combat.registerMonster(m, MONSTERS[k]);
  });
  const boss = ar.add(createMonsterActor(PLACEHOLDER_BOSS, 'boss', { x: 0, y: 0, z: 22 }, { kind: 'boss' }));
  combat.registerBoss(boss, PLACEHOLDER_BOSS);
  hooks.setup?.(ar, combat);
  const rng = seededRng(seed * 7 + 1);
  const o = opts(combat);
  for (let k = 0; k < 60 * 60; k++) {
    for (const id of ['me', 'pal']) {
      const i = ar.input(id);
      const r = rng();
      i.move.x = Math.sin(k * 0.013 + r) * (rng() < 0.6 ? 1 : 0); i.move.y = Math.cos(k * 0.011) * (rng() < 0.6 ? 1 : 0);
      i.attackLight = r < 0.05; i.attackHeavy = r > 0.05 && r < 0.07;
      i.dash = r > 0.07 && r < 0.085; i.dashHeld = rng() < 0.05;
      i.guardHeld = rng() < 0.2; i.lock = r > 0.085 && r < 0.09; i.look.x = rng() < 0.02 ? 0.9 : 0;
    }
    ar.step([combat], 1, o);
  }
  return fightLog(ar);
}

/** bosses/boss.test.ts's scripted fight: lock the core, light light heavy, roll on the tells, until phase 3 (or `maxSec`). */
function replayBoss(hooks: ReplayHooks & { until?: (ar: Arena, c: CombatSystem) => boolean; maxSec?: number } = {}): string {
  const ar = createArena();
  const c = createCombatSystem({ seed: 21 });
  const me = ar.add(makeActor('me', { x: 0, z: 0 }, { hp: 4000 }));
  const boss = ar.add(createMonsterActor(PLACEHOLDER_BOSS, 'boss', { x: 0, y: 0, z: 7 }, { kind: 'boss' }));
  boss.facingYaw = Math.PI;
  c.registerBoss(boss, PLACEHOLDER_BOSS);
  hooks.setup?.(ar, c);
  const i = ar.input('me');
  i.lock = true; ar.step([c], 1, opts(c));
  let nextSwing = 0, beat = 0;
  const script = ['attackLight', 'attackLight', 'attackHeavy'] as const;
  const until = hooks.until ?? ((_a: Arena, s: CombatSystem) => s.bossPhaseOf('boss') === 3);
  const took = ar.runUntil([c], () => {
    const fs = fightStateOf(me);
    if (me.lock && me.lock.actorId === 'boss' && !me.lock.part && ar.tSec > 0.2 && ar.tSec < 0.3) { i.look.x = 0.9; }
    else i.look.x = 0;
    const dx = boss.pos.x - me.pos.x, dz = boss.pos.z - me.pos.z, d = Math.hypot(dx, dz) || 1;
    i.move.x = d > 2.9 ? dx / d : 0; i.move.y = d > 2.9 ? dz / d : 0;
    if (fs.incomingSec < 0.15 && me.stats.stamina.cur >= STAMINA.dodge && fs.rollCooldownSec === 0 && me.iframeSec === 0) {
      i.dash = true; i.move.x = -dx / d; i.move.y = -dz / d;
    } else if (ar.tSec >= nextSwing && d <= 3.1 && me.stats.stamina.cur > 30) {
      i[script[beat++ % script.length]] = true;
      nextSwing = ar.tSec + 0.32;
    }
    return until(ar, c);
  }, hooks.maxSec ?? 240, opts(c));
  return `took|${f(took)}\n${fightLog(ar)}`;
}

/** fight.test.ts's guard scenes on one brute's overhead: an early guard that blocks, a late one that parries, an empty bar that breaks, then strings into it. */
function replayDuel(hooks: ReplayHooks = {}): string {
  const OVERHEAD_ONLY: MonsterDef = { ...MONSTERS.brute, attacks: [MONSTERS.brute.attacks[0]] };
  const ar = createArena();
  const c = createCombatSystem({ seed: 3 });
  const me = ar.add(makeActor('me', { x: 0, z: 0 }, { hp: 2000 }));
  const brute = ar.add(createMonsterActor(OVERHEAD_ONLY, 'brute', { x: 0, y: 0, z: 2.2 }));
  brute.stats.hp.max = 5000; brute.stats.hp.cur = 5000;
  c.registerMonster(brute, OVERHEAD_ONLY);
  hooks.setup?.(ar, c);
  const i = ar.input('me');
  const o = opts(c);
  const script = ['attackLight', 'attackLight', 'attackLight', 'attackHeavy', 'attackLight', 'attackHeavy'] as const;
  let beat = 0;
  for (let k = 0; k < 60 * 40; k++) {
    const sec = k / 60;
    const fs = fightStateOf(me);
    const scene = Math.floor(sec / 8) % 5;
    i.move.x = 0; i.move.y = 0;
    if (scene === 0) i.guardHeld = true;                                   // a held guard: blocks, and the bar runs down
    else if (scene === 1) i.guardHeld = fs.incomingSec < 0.08;             // a late press: the parry
    else if (scene === 2) { i.guardHeld = true; if (k % 20 === 0) me.stats.stamina.cur = Math.min(me.stats.stamina.cur, 4); }   // an empty bar: the break
    else { i.guardHeld = false; if (k % 19 === 0 && me.stats.stamina.cur > 30) i[script[beat++ % script.length]] = true; }
    ar.step([c], 1, o);
  }
  return fightLog(ar);
}

// ── switch off = the fight as it was ──────────────────────────────────────────────────────────────────────────────
describe('pass 17, every switch off: the fight is the fight as it was before the pass', () => {
  // lane/fight-moves: its new strikes and dodges went on on 2026-12-28 (owner); these fights are from before them, so they are played with those at 0
  // lane/lock-swarm: and so did the new lock, on 2026-12-29
  const formsOff = (): void => knobs({ 'combat.lockAim': 0, 'combat.strikeFormsV1': 0, 'combat.dodgeFormsV1': 0, 'combat.stickStrikesV1': 0 });
  beforeEach(formsOff);
  // The fingerprints of the existing tests' fights, taken from the tree WITHOUT any pass 17 line. First taken 2026-12-23; taken
  // again on 2026-12-28 from finish-release 1ff390fa1 before these waves joined it (these same functions, run on that tree): three
  // are the same, and minute9 is that tree's own (a644d73e before the Phase 3 fight work). The two minutes taken a third time, the same way,
  // from lane/lock-swarm before the waves joined it: its repair keeps enemies out of each other's bodies, which moves a fight of six; with
  // that push set to 0 the old values come back, and the boss and the duel never changed (0e7ba297, ff31e2d8, 4e3b2376, fe2212dd).
  // The same evening for lane/fight-moves' three intended changes (a press during a roll is kept, the roll eases out, a kept press follows
  // the stick): with exactly those three undone, the fingerprints above came back (434e4a12, 96c7e5ea, 219e3721, fe2212dd with them).
  // Taken again where the two lanes joined (lane/join-15), with their new moves at 0 (formsOff): lock-swarm's push alone undone gives fight-moves'
  // four back, fight-moves' three alone undone give lock-swarm's four back, and with all of them undone the first four return exactly
  // (fbb6c62f, 54f817b4, 4e3b2376, fe2212dd). Nothing else that joined moves a fight.
  // What they cover, still: every damage event (time, who, move, outcome, amount, stamina and poise damage, stagger, launch, knockback), every KO,
  // every boss phase, and every body's last position, speed, health, stamina, poise, stun and state.
  const BEFORE = { minute9: 'f5ec0988', minute4: '188b5143', boss: '219e3721', duel: 'fe2212dd' } as const;

  it('ships on in boss fights only (owner 2026-12-30), and no ring-out', () => {
    for (const s of SWITCHES) expect(FEEL_KNOB_BY_ID.get(`advWin.${s}`)!.def, s).toBe(s === 'ringOut' ? 0 : 1);
    expect(FEEL_KNOB_BY_ID.get('advWin.bossesOnly')!.def).toBe(1);
  });

  it('sim.test.ts\'s minute of everything (seeds 9 and 4, the combat half) replays to the same fingerprint', () => {
    expect(digest(replayMinute(9))).toBe(BEFORE.minute9);
    expect(digest(replayMinute(4))).toBe(BEFORE.minute4);
  });

  it('boss.test.ts\'s scripted boss fight and fight.test.ts\'s guard, parry, guard-break and string scenes replay to the same fingerprint', () => {
    expect(digest(replayBoss())).toBe(BEFORE.boss);
    expect(digest(replayDuel())).toBe(BEFORE.duel);
  });

  it('an arena that declares a ring changes nothing while the switch is off, and neither does a knob held at 0', () => {
    const ring: RingDef = { id: 'r', shape: { kind: 'disc', x: 0, z: 4, r: 6 }, foes: 'all', player: true, restart: { x: 0, y: 0, z: 0 } };
    expect(digest(replayBoss({ setup: (_ar, c) => c.setRings([ring]) }))).toBe(BEFORE.boss);
    expect(digest(replayMinute(9, { setup: (_ar, c) => c.setRings([ring]) }))).toBe(BEFORE.minute9);
    knobs(Object.fromEntries(SWITCHES.map((s) => [`advWin.${s}`, 0])));
    expect(digest(replayDuel())).toBe(BEFORE.duel);
  });

  it('off, nothing writes the pass\'s state: after a whole fight every fighter\'s posture, window, push and ring fields are at rest', () => {
    let seen: Arena | null = null;
    replayMinute(9, { setup: (ar) => { seen = ar; } });
    for (const a of seen!.actors.values()) {
      const fs = fightStateOf(a);
      expect([fs.posture, fs.postureOpenSec, fs.postureSafeSec, fs.postureBreaks, fs.pushedSec, fs.pushes, fs.teeterSec, fs.ringSafeSec, fs.airCap, fs.ringId], a.id)
        .toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, null]);
      if (fs.shieldMax > 0) expect(fs.shield, a.id).toBe(fs.shieldMax);   // an aura nobody read
    }
    expect(winStateOf(seen!.bus).total).toBe(0);
  });

  it('each switch on does change its own fight (the fingerprints are not blind)', () => {
    on('posture');
    expect(digest(replayDuel())).not.toBe(BEFORE.duel);
    resetFeelForTests(); winOff(); formsOff();
    on('shield');
    expect(digest(replayBoss())).not.toBe(BEFORE.boss);
  });
});

// ── 1. posture and the aura ───────────────────────────────────────────────────────────────────────────────────────
describe('posture (advWin.posture): fill, drain, break, recover', () => {
  function pair() {
    const ar = createArena(), c = createCombatSystem();
    const me = ar.add(makeActor('me', { x: 0, z: 0 }));
    const foe = dummy(ar, 'foe', 0, 1.4);
    return { ar, c, me, foe };
  }

  it('a guarded hit fills the guard\'s meter by 1.5 × the hit, a parry fills the attacker\'s by 40, a clean hit by half its poise damage', () => {
    on('posture');
    const { ar, me, foe } = pair();
    me.stats.stamina.max = 10_000; me.stats.stamina.cur = 10_000;
    guard(me, foe);
    const blocked = hit(ar, foe, me, { base: 20 })!;
    expect(blocked.outcome).toBe('blocked');
    const would = damageAmount(foe, me, { ...makeHitSpec(), base: 20 });   // what the hit would have done unguarded
    expect(would).toBeGreaterThanOrEqual(20);
    expect(fightStateOf(me).posture).toBeCloseTo(would * POSTURE.blockFillPerDamage, 6);
    // a parry: the press is fresh
    fightStateOf(me).guardPressSec = fightStateOf(me).localSec;
    const parried = hit(ar, foe, me, { base: 20 })!;
    expect(parried.outcome).toBe('parried');
    expect(fightStateOf(foe).posture).toBe(POSTURE.parriedFill);
    // a clean hit on the foe
    const clean = hit(ar, me, foe, { base: 12, poiseMult: 2 })!;
    expect(clean.outcome).toBe('hit');
    expect(fightStateOf(foe).posture).toBeCloseTo(POSTURE.parriedFill + clean.poiseDamage * POSTURE.hitFillPerPoise, 6);
  });

  it('left alone it waits 1.2 s and then drains at 14 a second; a held guard holds it', () => {
    on('posture');
    const { ar, c, me } = pair();
    const fs = fightStateOf(me);
    fs.posture = 60; fs.postureIdleSec = 0;
    ar.step([c], 60, run(c));                      // 1 s: inside the delay
    expect(fs.posture).toBe(60);
    ar.step([c], 72, run(c));                      // to 2.2 s: 1 s of drain
    expect(fs.posture).toBeCloseTo(60 - 14, 0);
    ar.input('me').guardHeld = true;
    ar.step([c], 1, run(c));
    const held = fs.posture;
    ar.step([c], 120, run(c));
    expect(fs.posture).toBe(held);
    ar.input('me').guardHeld = false;
    ar.step([c], 600, run(c));
    expect(fs.posture).toBe(0);
  });

  it('a full meter breaks: the guard is opened for 1.6 s (it reads as a guard break), then recovers with an empty meter', () => {
    on('posture');
    const { ar, c, me, foe } = pair();
    me.stats.stamina.max = 10_000; me.stats.stamina.cur = 10_000;
    const fs = fightStateOf(me);
    const outcomes: string[] = [];
    while (fs.postureBreaks === 0 && outcomes.length < 20) { guard(me, foe); outcomes.push(hit(ar, foe, me, { base: 20 })!.outcome); }
    expect(outcomes).toEqual(['blocked', 'blocked', 'blocked', 'guardBreak']);   // about 30 a hit against a meter of 100
    expect(ar.log.damage[ar.log.damage.length - 1].staggerSec).toBe(POSTURE_BREAK_SEC);
    expect(fs.postureOpenSec).toBe(POSTURE_BREAK_SEC);
    expect(me.stunSec).toBe(POSTURE_BREAK_SEC);
    expect(fs.posture).toBe(0);
    expect(me.stats.hp.cur).toBe(me.stats.hp.max);   // the break itself takes no health
    fs.guardWasHeld = false;
    ar.step([c], Math.ceil(POSTURE_BREAK_SEC * 60) + 2, run(c));
    expect(fs.postureOpenSec).toBe(0);
    expect(me.stunSec).toBe(0);
    expect(me.state).toBe('ground');
  });

  it('no stagger loops: a fighter hammered without pause is opened once per window plus immunity, and stands free in between', () => {
    on('posture');
    const { ar, c, me, foe } = pair();
    me.stats.stamina.max = 1e9; me.stats.stamina.cur = 1e9;
    me.stats.hp.max = 1e9; me.stats.hp.cur = 1e9;             // an open fighter takes the hits clean: this one must outlast them
    me.stats.poise.max = 1e9; me.stats.poise.cur = 1e9;       // and its poise never breaks, so every stagger seen here is posture's
    const fs = fightStateOf(me);
    const breakAt: number[] = [];
    let freeSteps = 0, was = 0;
    for (let k = 0; k < 60 * 30; k++) {
      ar.input('me').guardHeld = true;
      guard(me, foe);
      hit(ar, foe, me, { base: 40 });                         // every step, for 30 s
      if (fs.postureBreaks > was) { was = fs.postureBreaks; breakAt.push(ar.tSec); }
      ar.step([c], 1, run(c));
      if (me.stunSec === 0) freeSteps++;
    }
    const cycle = POSTURE_BREAK_SEC + POSTURE.safeSec;
    expect(breakAt.length).toBeGreaterThanOrEqual(2);
    expect(breakAt.length).toBeLessThanOrEqual(Math.floor(30 / cycle) + 1);
    for (let i = 1; i < breakAt.length; i++) expect(breakAt[i] - breakAt[i - 1]).toBeGreaterThanOrEqual(cycle - 1e-6);
    // immunity outlasts the window, so there is free time between two breaks
    expect(freeSteps / 60).toBeGreaterThan((breakAt.length - 1) * (POSTURE.safeSec - 0.2));
    // and while open or immune the meter takes nothing
    openPosture(me, fs);
    expect(addPosture(me, fs, 1e6)).toBe(false);
    expect(fs.posture).toBe(0);
  });

  it('a guard break (the stamina bar emptied) also opens the fighter; a story body the data does not name has no meter at all', () => {
    on('posture');
    const { ar, me, foe } = pair();
    me.stats.stamina.cur = 1;
    guard(me, foe);
    expect(hit(ar, foe, me, { base: 30 })!.outcome).toBe('guardBreak');
    expect(fightStateOf(me).postureOpenSec).toBe(GUARD.guardBreakStaggerSec);
    const wisp = dummy(ar, 'wisp', 3, 3, { winFoe: false });
    expect(hasPosture(wisp, fightStateOf(wisp))).toBe(false);
    for (let i = 0; i < 50; i++) hit(ar, me, wisp, { base: 30, poiseMult: 5 });
    expect([fightStateOf(wisp).posture, fightStateOf(wisp).postureBreaks]).toEqual([0, 0]);
  });

  it('the size, the drain and the window are knobs', () => {
    on('posture');
    knobs({ 'advWin.postureMax': 50, 'advWin.postureBreakSec': 2.5, 'advWin.postureDrainPerSec': 0 });
    const { ar, me, foe } = pair();
    const fs = fightStateOf(foe);
    expect(addPosture(foe, fs, 49)).toBe(false);
    expect(posture01(fs)).toBeCloseTo(0.98, 6);
    tickWin(fs, 30, false);
    expect(fs.posture).toBe(49);                   // drain 0
    expect(addPosture(foe, fs, 1)).toBe(true);
    expect(fs.postureOpenSec).toBe(2.5);
    void ar; void me;
  });
});

describe('the aura (advWin.shield): broken before health moves, with the weakness input', () => {
  function pair(aura = 40) {
    const ar = createArena();
    const me = ar.add(makeActor('me', { x: 0, z: 0 }));
    const foe = dummy(ar, 'foe', 0, 1.4, { aura });
    return { ar, me, foe };
  }

  it('off: the aura is not read and health moves at once', () => {
    const { ar, me, foe } = pair();
    const e = hit(ar, me, foe, { base: 10 })!;
    expect(e.amount).toBeGreaterThan(0);
    expect(foe.stats.hp.cur).toBe(foe.stats.hp.max - e.amount);
    expect(fightStateOf(foe).shield).toBe(40);
  });

  it('on: hits take the aura and not the health; the hit that empties it opens the foe; then health moves', () => {
    on('shield');
    const { ar, me, foe } = pair();
    const fs = fightStateOf(foe);
    const bolt = { base: 10, source: 'spell' } as const;                      // a spell: no combo scaling, the same every time
    const dmg = hit(ar, null, dummy(ar, 'plain', 5, 5), bolt)!.amount;        // what this hit does to a body with no aura
    let n = 0;
    while (fs.shield > 0 && n < 50) {
      const e = hit(ar, null, foe, bolt)!;
      n++;
      expect(e.amount).toBe(0);
      expect(foe.stats.hp.cur).toBe(foe.stats.hp.max);
    }
    expect(n).toBe(Math.ceil(40 / dmg));
    expect(fs.postureOpenSec).toBe(POSTURE_BREAK_SEC);            // the break opens it, staged as a stagger
    expect(foe.stunSec).toBe(POSTURE_BREAK_SEC);
    expect(ar.log.damage[ar.log.damage.length - 1].staggerSec).toBe(POSTURE_BREAK_SEC);
    const after = hit(ar, me, foe, { base: 10 })!;
    expect(after.amount).toBeGreaterThan(0);
    expect(foe.stats.hp.cur).toBe(foe.stats.hp.max - after.amount);
  });

  it('HitSpec.shieldMult is the weakness input: 1 by default, a plain multiplier on the aura removed, bounded, and never on health', () => {
    expect(makeHitSpec().shieldMult).toBe(1);
    const s = makeHitSpec(); s.shieldMult = 3; resetHitSpec(s);
    expect(s.shieldMult).toBe(1);
    expect([shieldMultOf(undefined), shieldMultOf(Number.NaN), shieldMultOf(1), shieldMultOf(2), shieldMultOf(100), shieldMultOf(0)])
      .toEqual([1, 1, 1, 2, SHIELD.maxMult, SHIELD.minMult]);
    on('shield');
    const { ar, me, foe } = pair(1000);
    const fs = fightStateOf(foe);
    hit(ar, null, foe, { base: 10, source: 'spell' });
    const plain = 1000 - fs.shield;
    hit(ar, null, foe, { base: 10, source: 'spell', shieldMult: 2 });
    expect(1000 - plain - fs.shield).toBeCloseTo(plain * 2, 6);
    // on health it does nothing
    const bare = dummy(ar, 'bare', 4, 4);
    const a = hit(ar, null, bare, { base: 10, source: 'spell' })!.amount, b = hit(ar, null, bare, { base: 10, source: 'spell', shieldMult: 4 })!.amount;
    expect(b).toBe(a);
  });

  it('a boss\'s aura comes back with each new phase', () => {
    on('shield');
    const ar = createArena(), c = createCombatSystem({ seed: 2 });
    ar.add(makeActor('me', { x: 0, z: -40 }, { hp: 9000 }));
    const boss = ar.add(createMonsterActor(PLACEHOLDER_BOSS, 'boss', { x: 0, y: 0, z: 40 }, { kind: 'boss' }));
    c.registerBoss(boss, PLACEHOLDER_BOSS);
    const fs = fightStateOf(boss);
    expect([fs.shield, fs.shieldMax, fs.winFoe]).toEqual([WIN_FOES['boss.placeholder'].aura, WIN_FOES['boss.placeholder'].aura, true]);
    fs.shield = 0;
    boss.stats.hp.cur = boss.stats.hp.max * 0.6;
    ar.step([c], 1, run(c));
    expect(c.bossPhaseOf('boss')).toBe(2);
    expect(fs.shield).toBe(fs.shieldMax);
  });
});

// ── 2. knockback and the ring ─────────────────────────────────────────────────────────────────────────────────────
describe('knockback (advWin.knockback): the pure model', () => {
  const idle = { fill01: 0, open: false, guarding: false };

  it('at scale 1 with an idle meter it is the push before the pass; posture, an open window and a guard change it', () => {
    expect(knockbackSpeed(2, idle, 1)).toBe(2 / 0.18);
    expect(knockbackSpeed(2, { ...idle, fill01: 1 }, 1)).toBeCloseTo((2 / 0.18) * (1 + KNOCKBACK.pressureMult), 9);
    expect(knockbackSpeed(2, { ...idle, open: true }, 1)).toBeCloseTo((2 / 0.18) * KNOCKBACK.openMult, 9);
    expect(knockbackSpeed(2, { ...idle, guarding: true }, 1)).toBeCloseTo((2 / 0.18) * KNOCKBACK.blockedShare, 9);
    expect(knockbackSpeed(2, idle, 2)).toBeCloseTo(knockbackSpeed(2, idle, 1) * 2, 9);
    expect([knockbackSpeed(0, idle, 1), knockbackSpeed(2, idle, 0), knockbackSpeed(-1, idle, 1)]).toEqual([0, 0, 0]);
  });

  it('deterministic: the same slide, stepped twice, is the same to the last bit; friction brings it to rest', () => {
    const go = (): string => {
      const s: Slide = { x: 1, z: -2, vx: 7.3, vz: -4.1 };
      const out: string[] = [];
      for (let k = 0; k < 400; k++) { const r = stepSlide(s, 1 / 60); out.push(`${s.x},${s.z},${s.vx},${s.vz},${r}`); if (r === 'rest') break; }
      return out.join('|');
    };
    const a = go();
    expect(go()).toBe(a);
    expect(a.endsWith('rest')).toBe(true);
    const s: Slide = { x: 0, z: 0, vx: 0, vz: 10 };
    expect(slideToRest(s)).toBe('rest');
    expect(s.z).toBeGreaterThan(0.8); expect(s.z).toBeLessThan(10 / KNOCKBACK.frictionPerSec + 0.2);   // about v ÷ k
    expect([s.vx, s.vz]).toEqual([0, 0]);
  });

  it('a wall stops a slide: just short of the wall, never through it, with no speed left', () => {
    const wall: Seg = { ax: -5, az: 0.5, bx: 5, bz: 0.5 };
    const s: Slide = { x: 0, z: 0, vx: 0, vz: 12 };
    expect(slideToRest(s, [wall])).toBe('wall');
    expect(s.z).toBeLessThan(0.5); expect(s.z).toBeGreaterThan(0.3);
    expect([s.vx, s.vz]).toEqual([0, 0]);
    // a fast step that would jump the wall in one go is stopped too
    const fast: Slide = { x: 0, z: 0, vx: 0, vz: 600 };
    expect(stepSlide(fast, 1 / 60, [wall])).toBe('wall');
    expect(fast.z).toBeLessThan(0.5);
    // a wall that is not in the way stops nothing
    const free: Slide = { x: 0, z: 0, vx: 0, vz: -12 };
    expect(slideToRest(free, [wall])).toBe('rest');
  });

  it('in a fight: off, a guarded hit does not move the guard; on, it pushes them a share, and an open armoured foe is pushed', () => {
    const scene = () => {
      const ar = createArena();
      const me = ar.add(makeActor('me', { x: 0, z: 0 }));
      const foe = dummy(ar, 'foe', 0, 1.4, { armour: true });
      me.stats.stamina.max = 1e6; me.stats.stamina.cur = 1e6;
      return { ar, me, foe };
    };
    let s = scene();
    guard(s.me, s.foe);
    expect(hit(s.ar, s.foe, s.me, { base: 10, knockbackM: 2 })!.knockback).toBeNull();
    openPosture(s.foe, fightStateOf(s.foe));
    expect(hit(s.ar, s.me, s.foe, { base: 10, knockbackM: 2 })!.knockback).toBeNull();   // armoured: not pushed, as before
    on('knockback');
    s = scene();
    guard(s.me, s.foe);
    const blocked = hit(s.ar, s.foe, s.me, { base: 10, knockbackM: 2 })!;
    expect(blocked.outcome).toBe('blocked');
    expect(Math.hypot(blocked.knockback!.x, blocked.knockback!.z)).toBeCloseTo((2 / 0.18) * KNOCKBACK.blockedShare, 6);
    expect(blocked.knockback!.z).toBeLessThan(0);                                         // away from the foe
    openPosture(s.foe, fightStateOf(s.foe));
    const pushed = hit(s.ar, s.me, s.foe, { base: 10, knockbackM: 2 })!;
    expect(Math.hypot(pushed.knockback!.x, pushed.knockback!.z)).toBeCloseTo((2 / 0.18) * KNOCKBACK.openMult, 6);
    knobs({ 'advWin.knockbackScale': 0.5 });
    const half = hit(s.ar, s.me, s.foe, { base: 10, knockbackM: 2 })!;
    expect(Math.hypot(half.knockback!.x, half.knockback!.z)).toBeCloseTo((2 / 0.18) * KNOCKBACK.openMult * 0.5, 6);
  });
});

describe('the ring (advWin.ringOut): geometry and data', () => {
  it('how far past the edge, and which way is out, for a disc and a box', () => {
    const disc = RING5.shape;
    expect(ringOutBy(disc, 0, 0)).toBe(-5);
    expect(ringOutBy(disc, 0, 6)).toBe(1);
    const o = { x: 0, z: 0 };
    expect(ringOutward(disc, 3, 0, o)).toEqual({ x: 1, z: 0 });
    const box = { kind: 'box', minX: -4, maxX: 4, minZ: -2, maxZ: 2 } as const;
    expect(ringOutBy(box, 0, 0)).toBe(-2);
    expect(ringOutBy(box, 5, 0)).toBe(1);
    expect(ringOutBy(box, 7, 6)).toBe(5);
    expect(ringOutward(box, 3.5, 0, o)).toEqual({ x: 1, z: 0 });
    expect(ringOutward(box, 0, -1.9, o)).toEqual({ x: 0, z: -1 });
  });

  it('the first ring is the test yard\'s boss arena; no story world declares one; the Battle Royale is given none', () => {
    expect(Object.keys(ARENA_RINGS)).toEqual(['sandbox']);
    expect(ringsFor('sandbox')).toEqual([YARD_BOSS_RING]);
    for (const world of ['hub', 'w1', 'w2', 'ch1', 'ch2', 'story', 'br', '__proto__']) expect(ringsFor(world), world).toEqual([]);
    expect(ringOutBy(YARD_BOSS_RING.shape, YARD_BOSS_RING.restart.x, YARD_BOSS_RING.restart.z)).toBeLessThan(-RING.safeInsetM);   // the restart spot is well inside
    const sb = createSandbox({ seed: 1 });
    // the ring lies inside the arena's walls (z 198..250) with floor past its edge, and the boss spawns inside it
    const d = YARD_BOSS_RING.shape as { x: number; z: number; r: number };
    expect(d.z - d.r).toBeGreaterThan(198 + 2); expect(d.z + d.r).toBeLessThan(250 - 2);
    expect(ringOutBy(YARD_BOSS_RING.shape, sb.spec.boss.pos.x, sb.spec.boss.pos.z)).toBeLessThan(0);
    for (const a of [0, 1, 2, 3, 4, 5]) {
      const x = d.x + Math.sin(a) * (d.r + RING.leaveM), z = d.z + Math.cos(a) * (d.r + RING.leaveM);
      expect(sb.host.world.groundY(x, z), `floor past the edge at ${a}`).not.toBeNull();
    }
    expect(sb.host.combat.winState()).toBeNull();   // nothing stepped yet
    sb.host.tick();
    expect(sb.host.combat.winState()!.rings).toEqual([YARD_BOSS_RING]);
    sb.host.dispose();
    // the BR's source builds its own combat system and never hands it a ring
    expect(readFileSync('lib/babylon/adventure/br/match.ts', 'utf8')).not.toMatch(/setRings/);
    expect(readFileSync('lib/babylon/adventure/world/story/runtime.ts', 'utf8')).not.toMatch(/setRings/);
  });

  it('the yard\'s foes and the two chapters\' bosses are named for an aura or a finish, no other story body; bosses only leaves the bosses', () => {
    expect(Object.keys(WIN_FOES).sort()).toEqual([...Object.keys(MONSTERS), PLACEHOLDER_BOSS.id, 'boss.ch1', 'boss.shadow'].sort());
    for (const id of ['wisp', 'champion', 'rim', 'debris', 'drizzle', 'gust', 'downpour', 'constructor']) expect(winFoeOf(id), id).toBeNull();
    expect(winFoeOf('brute')).not.toBeNull();
    knobs({ 'advWin.bossesOnly': 1 });
    expect(Object.keys(WIN_FOES).filter((id) => winFoeOf(id)).sort()).toEqual(['boss.ch1', PLACEHOLDER_BOSS.id, 'boss.shadow'].sort());
  });

  it('who a ring takes: a partner never, the player and a boss only where the data says', () => {
    const p = makeActor('p', {}), q = makeActor('q', {}, { kind: 'partner' }), m = makeActor('m', {}, { kind: 'monster' }), b = makeActor('b', {}, { kind: 'boss' });
    expect([p, q, m, b].map((a) => ringTakes(RING5, a))).toEqual([true, false, true, true]);
    const story: RingDef = { ...RING5, player: false, foes: 'monsters' };
    expect([p, q, m, b].map((a) => ringTakes(story, a))).toEqual([false, false, true, false]);
    expect([m, b].map((a) => ringTakes({ ...RING5, foes: 'none' }, a))).toEqual([false, false]);
  });

  it('a walled stretch of the edge holds a body: behind the wall is not out', () => {
    const walled: RingDef = { ...RING5, walls: [{ ax: -5, az: 5, bx: 5, bz: 5 }] };
    expect(behindRingWall(walled, 0, 6)).toBe(true);
    expect(behindRingWall(walled, 0, -6)).toBe(false);
    expect(behindRingWall(RING5, 0, 6)).toBe(false);
  });
});

describe('the ring (advWin.ringOut): the teeter, fairness, and where a ring-out goes', () => {
  /** A ring of 5 m at the origin, the player at its middle, a foe 0.5 m inside its north edge, both past their arrival protection. */
  function ringFight(ring: RingDef = RING5, foeZ = 4.5) {
    const ar = createArena(), c = createCombatSystem();
    c.setRings([ring]);
    const me = ar.add(makeActor('me', { x: 0, z: 0 }));
    const foe = dummy(ar, 'foe', 0, foeZ);
    ar.step([c], Math.ceil(RING.spawnSafeSec * 60) + 2, run(c));
    return { ar, c, me, foe, fs: fightStateOf(foe), win: winStateOf(ar.bus) };
  }
  const shove = (ar: Arena, from: AdventureActor, to: AdventureActor) => hit(ar, from, to, { base: 0.001, knockbackM: 3, staggerSec: 0.5 });

  it('off: a foe pushed over the edge twice is just a foe standing outside', () => {
    const { ar, c, me, foe, fs } = ringFight();
    shove(ar, me, foe); ar.step([c], 10, run(c));
    shove(ar, me, foe); ar.step([c], 60, run(c));
    expect(ringOutBy(RING5.shape, foe.pos.x, foe.pos.z)).toBeGreaterThan(0);
    expect(foe.stats.hp.cur).toBeGreaterThan(0);
    expect([ar.log.ko.length, fs.ringId, fs.teeterSec]).toEqual([0, null, 0]);
  });

  it('one push over the edge is not a ring-out: the foe is caught at the edge and teeters, and recovers if no push comes', () => {
    on('ringOut', 'result');
    const { ar, c, me, foe, fs, win } = ringFight();
    expect(fs.ringId).toBe('test.ring');
    shove(ar, me, foe);
    ar.step([c], 8, run(c));
    const out = ringOutBy(RING5.shape, foe.pos.x, foe.pos.z);
    expect(out).toBeGreaterThan(0); expect(out).toBeLessThan(0.6);      // caught at the edge, not carried on
    expect(Math.abs(foe.vel.z)).toBeLessThan(0.5);
    expect(fs.teeterSec).toBeGreaterThan(0);
    expect(fs.teeterSec).toBeLessThanOrEqual(RING_TEETER_SEC);
    ar.step([c], Math.ceil(RING_TEETER_SEC * 60) + 2, run(c));
    expect(fs.teeterSec).toBe(0);
    expect(foe.stats.hp.cur).toBeGreaterThan(0);
    expect([ar.log.ko.length, win.total]).toEqual([0, 0]);
    // a single push later, standing there, is again only a teeter
    ar.step([c], 120, run(c));
    shove(ar, me, foe); ar.step([c], 8, run(c));
    expect(fs.teeterSec).toBeGreaterThan(0);
    expect(ar.log.ko.length).toBe(0);
  });

  it('a second push while it teeters sends it out: one KO, one result { how: ringOut, by, at }', () => {
    on('ringOut', 'result');
    const { ar, c, me, foe, fs, win } = ringFight();
    shove(ar, me, foe); ar.step([c], 8, run(c));
    expect(fs.teeterSec).toBeGreaterThan(0);
    shove(ar, me, foe); ar.step([c], 2, run(c));
    expect(foe.stats.hp.cur).toBe(0);
    expect(ar.log.ko).toEqual([{ actorId: 'foe', byId: 'me' }]);
    expect(win.results).toHaveLength(1);
    expect(win.last).toMatchObject({ id: 'foe', how: 'ringOut', by: 'me', to: 'win' });
    expect(win.last!.at).toBeGreaterThan(RING.spawnSafeSec);
    ar.step([c], 300, run(c));
    expect([ar.log.ko.length, win.total]).toEqual([1, 1]);             // once, for good
    expect(foe.state).toBe('ko');
  });

  it('getting back inside ends the teeter', () => {
    on('ringOut');
    const { ar, c, me, foe, fs } = ringFight();
    shove(ar, me, foe); ar.step([c], 8, run(c));
    expect(fs.teeterSec).toBeGreaterThan(0);
    foe.pos.z = 4;                                                       // it steps back in
    ar.step([c], 1, run(c));
    expect(fs.teeterSec).toBe(0);
  });

  it('arrival protection: a body that has just come into the ring cannot be caught or sent out, however it is pushed', () => {
    on('ringOut', 'result');
    const ar = createArena(), c = createCombatSystem();
    c.setRings([RING5]);
    const me = ar.add(makeActor('me', { x: 0, z: 0 }));
    const foe = dummy(ar, 'foe', 0, 4.5);
    ar.step([c], 1, run(c));
    const fs = fightStateOf(foe);
    expect(fs.ringSafeSec).toBeGreaterThan(RING.spawnSafeSec - 0.1);
    for (let k = 0; k < 6; k++) { shove(ar, me, foe); ar.step([c], 6, run(c)); }   // six pushes inside the first second
    expect(ringOutBy(RING5.shape, foe.pos.x, foe.pos.z)).toBeGreaterThan(0);
    expect([foe.stats.hp.cur > 0, ar.log.ko.length, fs.teeterSec, winStateOf(ar.bus).total]).toEqual([true, 0, 0, 0]);
    // i-frames protect the same way
    const g = ringFight();
    g.foe.iframeSec = 5;
    for (let k = 0; k < 4; k++) { hit(g.ar, g.me, g.foe, { base: 0.001, knockbackM: 3 }); g.foe.impulse = { x: 0, y: 0, z: 14 }; fightStateOf(g.foe).pushedSec = 1; fightStateOf(g.foe).pushes++; g.ar.step([g.c], 6, run(g.c)); }
    expect([g.foe.stats.hp.cur > 0, g.ar.log.ko.length]).toEqual([true, 0]);
  });

  it('walking out is not a ring-out, and far enough out the body has simply left the fight', () => {
    on('ringOut');
    const { ar, c, foe, fs } = ringFight();
    foe.pos.z = 5.8; ar.step([c], 200, run(c));
    expect([foe.stats.hp.cur > 0, fs.teeterSec, fs.ringId, ar.log.ko.length]).toEqual([true, 0, 'test.ring', 0]);
    foe.pos.z = 5 + RING.leaveM + 1; ar.step([c], 2, run(c));
    expect(fs.ringId).toBeNull();
    foe.pos.z = 3; ar.step([c], 1, run(c));
    expect(fs.ringId).toBe('test.ring');                                 // and it can walk back in
  });

  it('a wall on the edge holds a body; a boss is taken only where the data says every foe', () => {
    on('ringOut');
    const walled: RingDef = { ...RING5, walls: [{ ax: -5, az: 5, bx: 5, bz: 5 }] };
    const { ar, c, me, foe, fs } = ringFight(walled);
    shove(ar, me, foe); ar.step([c], 8, run(c));
    shove(ar, me, foe); ar.step([c], 8, run(c));
    expect([foe.stats.hp.cur > 0, fs.teeterSec, ar.log.ko.length]).toEqual([true, 0, 0]);
    const g = ringFight({ ...RING5, foes: 'monsters' });
    g.foe.kind = 'boss';
    shove(g.ar, g.me, g.foe); g.ar.step([g.c], 8, run(g.c));
    shove(g.ar, g.me, g.foe); g.ar.step([g.c], 8, run(g.c));
    expect([g.foe.stats.hp.cur > 0, g.ar.log.ko.length]).toEqual([true, 0]);
  });

  it('the player is never rung out where the arena has not opted in', () => {
    on('ringOut', 'result');
    const { ar, c, me, foe, win } = ringFight({ ...RING5, player: false }, 0.5);
    me.pos.z = -4.5; foe.pos.z = -3;
    for (let k = 0; k < 8; k++) { shove(ar, foe, me); ar.step([c], 10, run(c)); }
    expect(ringOutBy(RING5.shape, me.pos.x, me.pos.z)).toBeGreaterThan(0);
    expect([me.stats.hp.cur, me.warp ?? null, win.total, fightStateOf(me).ringId]).toEqual([me.stats.hp.max, null, 0, null]);
  });

  it('where the arena opts in, a rung-out player\'s round starts again at once: put back inside, whole, protected, the foe restored', () => {
    on('ringOut', 'result', 'shield');
    const { ar, c, me, foe, win } = ringFight(RING5, 0.5);
    const ffs = fightStateOf(foe);
    ffs.shieldMax = 40; ffs.shield = 5; foe.stats.hp.cur = 100;
    me.pos.z = -4.5; foe.pos.z = -3; me.stats.hp.cur = 37;
    shove(ar, foe, me); ar.step([c], 8, run(c));
    expect(fightStateOf(me).teeterSec).toBeGreaterThan(0);
    expect(ringEdgeOf(RING5, me, fightStateOf(me))).toBe(2);
    shove(ar, foe, me); ar.step([c], 1, run(c));
    expect(win.last).toMatchObject({ id: 'me', how: 'ringOut', by: 'foe', to: 'restart' });
    expect(win.total).toBe(1);
    expect(ar.log.ko).toEqual([]);                                       // the player is not downed: the round restarts
    expect(me.warp).toEqual(RING5.restart);
    expect([me.stats.hp.cur, me.stats.stamina.cur, me.stunSec]).toEqual([me.stats.hp.max, me.stats.stamina.max, 0]);
    expect([foe.stats.hp.cur, ffs.shield]).toEqual([foe.stats.hp.max, 40]);
    applyWarps(ar); ar.step([c], 2, run(c));
    expect(ringOutBy(RING5.shape, me.pos.x, me.pos.z)).toBeLessThan(-RING.safeInsetM);
    expect(Math.hypot(me.vel.x, me.vel.z)).toBeLessThan(0.5);
    expect(fightStateOf(me).ringSafeSec).toBeGreaterThan(RING.spawnSafeSec - 0.2);
    expect(['ground', 'air']).toContain(me.state);
    expect(win.total).toBe(1);
  });

  it('a teeter of 0 (the knob) makes the edge the end', () => {
    on('ringOut');
    knobs({ 'advWin.teeterSec': 0 });
    const { ar, c, me, foe } = ringFight();
    shove(ar, me, foe); ar.step([c], 8, run(c));
    expect([foe.stats.hp.cur, ar.log.ko.length]).toEqual([0, 1]);
  });

  it('no softlock, fuzzed: 60 s of random shoves in a ring, every ring-out resolves in its own step to a win or a restart', () => {
    on('ringOut', 'result', 'knockback', 'posture');
    const ar = createArena(), c = createCombatSystem();
    c.setRings([RING5]);
    const me = ar.add(makeActor('me', { x: 0, z: 0 }));
    const foes = [dummy(ar, 'f0', 3, 0, { hp: 1e6 }), dummy(ar, 'f1', -3, 1, { hp: 1e6 }), dummy(ar, 'f2', 0, 3.5, { hp: 1e6 })];
    const win = winStateOf(ar.bus);
    let seed = 12345;
    const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 4294967296; };
    const seen: FightResult[] = [];
    win.on((r) => seen.push({ ...r }));
    let restarts = 0, maxTeeter = 0;
    for (let k = 0; k < 60 * 60; k++) {
      if (rnd() < 0.12) {
        const f = foes[Math.floor(rnd() * foes.length)];
        if (f.stats.hp.cur > 0) { if (rnd() < 0.7) shove(ar, f, me); else shove(ar, me, f); }
      }
      const before = win.total;
      ar.step([c], 1, run(c));
      for (const r of win.results.slice(win.results.length - (win.total - before))) {
        if (r.to === 'restart') {
          restarts++;
          expect(r.id).toBe('me');
          expect(me.warp, 'a restart puts the player back').toEqual(RING5.restart);
          expect(me.stats.hp.cur).toBe(me.stats.hp.max);
        } else {
          const f = ar.actors.get(r.id)!;
          expect(f.stats.hp.cur, `${r.id} cleared`).toBe(0);
        }
      }
      applyWarps(ar);
      maxTeeter = Math.max(maxTeeter, fightStateOf(me).teeterSec);
      expect(me.stats.hp.cur).toBeGreaterThan(0);
      expect(Number.isFinite(me.pos.x) && Number.isFinite(me.pos.z)).toBe(true);
    }
    expect(seen.length).toBe(win.total);
    expect(seen.filter((r) => r.to === 'win').length).toBe(ar.log.ko.length);     // one result per KO
    expect(new Set(ar.log.ko.map((e) => e.actorId)).size).toBe(ar.log.ko.length);   // and no foe twice
    expect(restarts + ar.log.ko.length).toBeGreaterThan(0);                         // the fuzz did reach the edge
    expect(maxTeeter).toBeLessThanOrEqual(RING_TEETER_SEC);
    // left alone, everything settles: nobody is still teetering, the player stands and can act
    ar.step([c], 300, run(c));
    for (const a of ar.actors.values()) expect(fightStateOf(a).teeterSec, a.id).toBe(0);
    expect([me.stunSec, me.stats.hp.cur > 0]).toEqual([0, true]);
  });

  it('on the real host and its real movement: a player rung out of the yard\'s ring is standing at the restart spot the next tick', () => {
    on('ringOut', 'result');
    const sb = createSandbox({ seed: 3 });
    const host = sb.host, me = host.player, ring = YARD_BOSS_RING, d = ring.shape as { x: number; z: number; r: number };
    const brute = host.spawnMonster(MONSTERS.swarm, 'ring.foe', { x: 0, y: 0, z: d.z });
    brute.stats.hp.max = 5000; brute.stats.hp.cur = 5000;
    me.pos.x = 0; me.pos.y = 0; me.pos.z = d.z - d.r + 0.4;              // 0.4 m inside the south edge (a spawn's write)
    me.vel.x = 0; me.vel.y = 0; me.vel.z = 0;
    for (let k = 0; k < Math.ceil(RING.spawnSafeSec * 60) + 5; k++) { me.pos.z = d.z - d.r + 0.4; me.pos.x = 0; host.tick(); }
    const fs = fightStateOf(me), win = host.combat.winState()!;
    expect(fs.ringId).toBe(ring.id);
    const push = () => { resetHitSpec(spec); Object.assign(spec, { base: 0.001, via: 'test', knockbackM: 3, staggerSec: 0.5, fromX: 0, fromZ: d.z }); applyHit(host.bus, host.tSec, brute, me, spec); };
    push();
    let ticks = 0;
    while (fs.teeterSec === 0 && ticks++ < 40) host.tick();
    expect(fs.teeterSec, 'caught at the edge by the real movement').toBeGreaterThan(0);
    push(); host.tick();
    expect(win.last).toMatchObject({ id: me.id, how: 'ringOut', to: 'restart' });
    host.tick(); host.tick();
    expect(Math.hypot(me.pos.x - ring.restart.x, me.pos.z - ring.restart.z)).toBeLessThan(0.5);
    expect(me.warp ?? null).toBeNull();                                  // A1 took the warp
    expect(me.stats.hp.cur).toBe(me.stats.hp.max);
    expect(me.state).not.toBe('ko');
    for (let k = 0; k < 120; k++) host.tick();
    expect(me.stunSec).toBe(0);
    expect(ringOutBy(ring.shape, me.pos.x, me.pos.z)).toBeLessThan(0);
    expect(host.errors).toEqual([]);
    host.dispose();
  });
});

// ── 3. the end of a fight ─────────────────────────────────────────────────────────────────────────────────────────
describe('the posture finish and the result (advWin.postureFinish, advWin.result)', () => {
  function pair(hp = 400) {
    const ar = createArena();
    const me = ar.add(makeActor('me', { x: 0, z: 0 }));
    const foe = dummy(ar, 'foe', 0, 1.4, { hp });
    return { ar, me, foe, fs: fightStateOf(foe), win: winStateOf(ar.bus) };
  }

  it('a finisher on an open foe ends the fight: one KO, one result { how: postureFinish }', () => {
    on('postureFinish', 'result');
    const { ar, me, foe, fs, win } = pair();
    hit(ar, me, foe, { base: 10, finisher: true });
    expect(foe.stats.hp.cur).toBeGreaterThan(0);                         // not open: an ordinary finisher
    openPosture(foe, fs);
    hit(ar, me, foe, { base: 10 });
    expect(foe.stats.hp.cur).toBeGreaterThan(0);                         // open, but not a finisher
    const e = hit(ar, me, foe, { base: 10, finisher: true })!;
    expect(foe.stats.hp.cur).toBe(0);
    expect(e.outcome).toBe('hit');
    expect(ar.log.ko).toEqual([{ actorId: 'foe', byId: 'me' }]);
    expect(win.results).toEqual([{ id: 'foe', how: 'postureFinish', by: 'me', at: ar.tSec, to: 'win' }]);
    expect(hit(ar, me, foe, { base: 10, finisher: true })).toBeNull();
    expect(win.total).toBe(1);
  });

  it('not while the aura stands, not on a body the data does not name, never on a player, and not by the hit that opened it', () => {
    on('postureFinish', 'result', 'shield', 'posture');
    const { ar, me, foe, fs } = pair();
    fs.shieldMax = 1000; fs.shield = 1000;
    openPosture(foe, fs);
    hit(ar, me, foe, { base: 10, finisher: true });
    expect(foe.stats.hp.cur).toBe(foe.stats.hp.max);
    const wisp = dummy(ar, 'wisp', 3, 0, { winFoe: false });
    fightStateOf(wisp).postureOpenSec = 1;
    hit(ar, me, wisp, { base: 10, finisher: true });
    expect(wisp.stats.hp.cur).toBeGreaterThan(wisp.stats.hp.max - 100);
    const rival = ar.add(makeActor('rival', { x: -3, z: 0 }, { team: 2, hp: 400 }));
    openPosture(rival, fightStateOf(rival));
    hit(ar, me, rival, { base: 10, finisher: true });
    expect(rival.stats.hp.cur).toBeGreaterThan(300);
    const fresh = dummy(ar, 'fresh', 6, 0);
    fightStateOf(fresh).posture = POSTURE_MAX - 0.001;
    hit(ar, me, fresh, { base: 10, finisher: true });                    // this hit opens it
    expect(fightStateOf(fresh).postureOpenSec).toBeGreaterThan(0);
    expect(fresh.stats.hp.cur).toBeGreaterThan(300);
  });

  it('a boss is dropped one phase at a time, so every phase is still entered once and in order', () => {
    expect(finishFloor(fightStateOf(makeActor('x', {})), 100, 900)).toBe(0);
    on('postureFinish', 'result');
    const ar = createArena(), c = createCombatSystem({ seed: 5 });
    const me = ar.add(makeActor('me', { x: 0, z: -60 }, { hp: 9000 }));
    const boss = ar.add(createMonsterActor(PLACEHOLDER_BOSS, 'boss', { x: 0, y: 0, z: 60 }, { kind: 'boss' }));
    c.registerBoss(boss, PLACEHOLDER_BOSS);
    const fs = fightStateOf(boss);
    expect(fs.finishSteps).toEqual([0.66, 0.33]);
    const finish = () => {
      ar.step([c], Math.ceil((PLACEHOLDER_BOSS.phaseChangeSec + POSTURE_BREAK_SEC + POSTURE.safeSec) * 60) + 5, run(c));
      openPosture(boss, fs);
      hit(ar, me, boss, { base: 10, finisher: true });
      ar.step([c], 1, run(c));
    };
    finish();
    expect([boss.stats.hp.cur, c.bossPhaseOf('boss')]).toEqual([Math.floor(0.66 * 900), 2]);
    finish();
    expect([boss.stats.hp.cur, c.bossPhaseOf('boss')]).toEqual([Math.floor(0.33 * 900), 3]);
    expect(ar.log.ko).toEqual([]);
    finish();
    expect(boss.stats.hp.cur).toBe(0);
    expect(ar.log['boss:phase'].map((e) => e.phase)).toEqual([2, 3]);
    expect(ar.log.ko).toEqual([{ actorId: 'boss', byId: 'me' }]);
    expect(winStateOf(ar.bus).results.map((r) => r.how)).toEqual(['postureFinish']);
  });

  it('health gone is "restored"; with the result switch off nothing is recorded', () => {
    const off = pair(20);
    while (off.foe.stats.hp.cur > 0) hit(off.ar, off.me, off.foe, { base: 10 });
    expect([off.ar.log.ko.length, off.win.total]).toEqual([1, 0]);
    on('result');
    const { ar, me, foe, win } = pair(20);
    while (foe.stats.hp.cur > 0) hit(ar, me, foe, { base: 10 });
    expect(win.results).toEqual([{ id: 'foe', how: 'restored', by: 'me', at: 0, to: 'win' }]);
    const f2 = dummy(ar, 'f2', 2, 2, { hp: 20 });
    while (f2.stats.hp.cur > 0) hit(ar, null, f2, { base: 50, source: 'environment' });
    expect(win.total).toBe(2);
    expect(win.last).toMatchObject({ id: 'f2', how: 'restored', by: null });
  });

  // `fx.hitsOne` 0: every light is the old burst. 1 (ships): a foe's end is the kit's own fall, and the player's restart, which has no KO, keeps the burst.
  it.each([0, 1])('every end path yields exactly one result and one light burst: health, a posture finish, a ring-out, and a player\'s restart (fx.hitsOne %i)', (kit) => {
    on('result', 'postureFinish', 'ringOut'); knobs({ 'fx.hitsOne': kit, 'combat.koBurst': 0 });
    expect(combatKoBurstOn()).toBe(false);                               // the light burst's own switch is off; this one alone brings it to every end
    const sc = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 2, -6), sc);
    const ar = createArena(), c = createCombatSystem();
    c.setRings([RING5]);
    const me = ar.add(makeActor('me', { x: 0, z: 0 }));
    const byHealth = dummy(ar, 'health', 1.4, 0, { hp: 20 }), byFinish = dummy(ar, 'finish', -1.4, 0), byRing = dummy(ar, 'ring', 0, 4.5), pusher = dummy(ar, 'pusher', 0, -3, { hp: 1e6 });
    const bursts: { id: string; kind: string; scale: number; tint?: string }[] = [];
    let near = '';
    const win = winStateOf(ar.bus);
    win.on((r) => { near = r.id; });                                     // before the view listens, so a burst is charged to its own end
    ar.bus.on('ko', (e) => { near = e.actorId; });
    const view = bindCombatView({
      scene: sc, bus: ar.bus, combat: c, actors: ar.actors, localPlayerId: 'me', clock: () => ar.tSec,
      burst: (_s, _at, kind, scale, tint) => { bursts.push({ id: near, kind, scale, tint }); },
    });
    const falls: string[] = [];
    if (kit) { const k = fxKitOf(sc)!, start = k.start.bind(k); k.start = (...a) => { if (a[0] === FALL) falls.push(near); return start(...a); }; }
    ar.step([c], Math.ceil(RING.spawnSafeSec * 60) + 2, run(c));
    // 1 health
    while (byHealth.stats.hp.cur > 0) hit(ar, me, byHealth, { base: 10 });
    // 2 a posture finish
    openPosture(byFinish, fightStateOf(byFinish));
    hit(ar, me, byFinish, { base: 10, finisher: true });
    // 3 a ring-out
    const shove = (from: AdventureActor, to: AdventureActor) => hit(ar, from, to, { base: 0.001, knockbackM: 3, staggerSec: 0.5 });
    shove(me, byRing); ar.step([c], 8, run(c)); shove(me, byRing); ar.step([c], 2, run(c));
    // 4 the player's restart
    me.pos.z = -4.6; pusher.pos.z = -3; ar.step([c], 1, run(c));
    shove(pusher, me); ar.step([c], 8, run(c)); shove(pusher, me); ar.step([c], 1, run(c));
    applyWarps(ar);
    ar.step([c], 120, run(c));
    const light = bursts.filter((b) => b.kind === 'sparks' && b.scale === 1.6 && b.tint === KO_STARLIGHT_HEX);
    for (const id of ['health', 'finish', 'ring', 'me']) {
      expect(win.results.filter((r) => r.id === id), id).toHaveLength(1);
      expect([...light.map((b) => b.id), ...falls].filter((x) => x === id), `${id}: one burst`).toHaveLength(1);
    }
    expect(win.results.map((r) => `${r.id}:${r.how}:${r.to}`)).toEqual(['health:restored:win', 'finish:postureFinish:win', 'ring:ringOut:win', 'me:ringOut:restart']);
    expect(ar.log.ko.map((e) => e.actorId)).toEqual(['health', 'finish', 'ring']);
    expect(bursts.filter((b) => b.kind === 'dust' && ['health', 'finish', 'ring'].includes(b.id) && b.scale === 1.5)).toEqual([]);   // light, not the old dust puff
    // the page dissolves the body, as for any cleared foe (a downed stand-in never lies there after its light)
    expect(readFileSync('lib/babylon/modes/AdventureMode.ts', 'utf8').match(/if \(combatKoBurstOn\(\) \|\| winResultOn\(\)\)/g)).toHaveLength(2);
    view.dispose(); sc.dispose();
  });
});

// ── 4. air follow-ups ─────────────────────────────────────────────────────────────────────────────────────────────
describe('air follow-ups (advWin.airFollow): a launcher lifts an open foe for two air hits', () => {
  function scene() {
    const ar = createArena(), c = createCombatSystem();
    const me = ar.add(makeActor('me', { x: 0, z: 0 }));
    const foe = dummy(ar, 'foe', 0, 1.4, { armour: true, hp: 5000 });
    return { ar, c, me, foe, fs: fightStateOf(foe) };
  }

  it('off: an open armoured foe is not lifted (as before the pass)', () => {
    const { ar, me, foe, fs } = scene();
    openPosture(foe, fs);
    expect(hit(ar, me, foe, { base: 10, launch: true })!.launch).toBe(false);
    expect(fs.airSec).toBe(0);
  });

  it('on: it is lifted, two air hits hold it up, a third does not, and it comes down on its feet', () => {
    on('airFollow');
    const { ar, c, me, foe, fs } = scene();
    expect(hit(ar, me, foe, { base: 10, launch: true })!.launch).toBe(false);   // not open: armour holds
    openPosture(foe, fs);
    expect(hit(ar, me, foe, { base: 10, launch: true })!.launch).toBe(true);
    expect([fs.airSec, fs.airCap]).toEqual([AIR.launchSec, AIR_FOLLOW.maxLinks]);
    ar.step([c], 12, run(c));
    expect(foe.pos.y).toBeGreaterThan(0.5);
    for (let n = 1; n <= 3; n++) {
      ar.step([c], 10, run(c));
      const left = fs.airSec;
      hit(ar, me, foe, { base: 5, air: true });
      if (n <= AIR_FOLLOW.maxLinks) expect(fs.airSec, `air hit ${n} holds`).toBeGreaterThanOrEqual(Math.min(AIR.linkExtendSec, left));
      else expect(fs.airSec, 'the third does not').toBe(left);
      expect(fs.airLinks).toBe(n);
    }
    ar.step([c], 180, run(c));
    expect([foe.pos.y, foe.vel.y, fs.airSec, fs.airLinks]).toEqual([0, 0, 0, 0]);
    expect(foe.grounded).toBe(true);
    expect(foe.state).toBe('ground');                                    // on its feet: not downed, not still staggered
    expect(foe.stats.hp.cur).toBeGreaterThan(0);
    // an ordinary launch keeps the usual cap
    const light = dummy(ar, 'light', 3, 0);
    hit(ar, me, light, { base: 10, launch: true });
    expect(fightStateOf(light).airCap).toBe(0);
  });

  it('no new clip and no flip: the pass adds no animation of its own', () => {
    for (const f of ['winConditions.ts', 'ringStep.ts', 'rings.ts', 'winSwitches.ts']) {
      expect(readFileSync(`lib/babylon/adventure/combat/${f}`, 'utf8'), f).not.toMatch(/\bflip|somersault|spin|AnimationGroup|\.glb/i);
    }
  });
});

// ── 5. the HUD ────────────────────────────────────────────────────────────────────────────────────────────────────
describe('the HUD (advWin.hud): posture, aura pips, the ring edge, the result line', () => {
  function fight() {
    const ar = createArena(), c = createCombatSystem();
    c.setRings([RING5]);
    const me = ar.add(makeActor('me', { x: 0, z: 0 }));
    const foe = dummy(ar, 'foe', 0, 2, { aura: 90 });
    ar.step([c], 1, run(c));
    me.lock = { actorId: 'foe', sinceSec: 0, hard: true };
    const hud = () => combatHud({ player: me, actors: ar.actors, nameOf: (id) => c.bossDefOf(id)?.name ?? null });
    return { ar, c, me, foe, hud };
  }
  const html = (hud: Record<string, unknown>) => renderToStaticMarkup(createElement(WinExtras, { hud }));

  it('bosses only: no posture row until a boss the data names is in the world and standing', () => {
    on('posture', 'hud'); knobs({ 'advWin.bossesOnly': 1 });
    const { hud, foe } = fight(); foe.kind = 'monster';
    expect(hud()).toMatchObject({ posture: null, foePosture: null });
    foe.kind = 'boss'; expect(hud()).toHaveProperty('posture', 0);
    foe.stats.hp.cur = 0; expect(hud()).toEqual({ posture: null, postureOpen: false, foePosture: null, foeOpen: false }); expect(html(hud())).toBe('');
  });
  it('off: the HUD publishes nothing, and WinExtras draws nothing', () => {
    const { hud } = fight();
    expect(hud()).toEqual({});
    on('posture', 'shield', 'ringOut', 'result');   // the parts on, the HUD switch still off
    expect(hud()).toEqual({});
    expect(html({})).toBe('');
    expect(winExtrasOn({})).toBe(false);
  });

  it('each part is published only while its own switch is on too', () => {
    on('hud');
    const { hud } = fight();
    expect(hud()).toEqual({});
    on('posture');
    expect(Object.keys(hud()).sort()).toEqual(['foeOpen', 'foePosture', 'posture', 'postureOpen']);
    on('shield');
    expect(Object.keys(hud())).toContain('foeAuraMax');
    on('ringOut', 'result');
    expect(Object.keys(hud()).sort()).toEqual(['foeAura', 'foeAuraMax', 'foeOpen', 'foePosture', 'posture', 'postureOpen', 'ringEdge', 'winLine']);
  });

  it('the values: the meters in hundredths, the aura in pips of 20, the edge warning, the result line for three seconds', () => {
    on('hud', 'posture', 'shield', 'ringOut', 'result');
    const { ar, c, me, foe, hud } = fight();
    fightStateOf(me).posture = 25; fightStateOf(foe).posture = 50; fightStateOf(foe).shield = 45;
    expect(hud()).toMatchObject({ posture: 25, postureOpen: false, foePosture: 50, foeOpen: false, foeAura: 3, foeAuraMax: 5, ringEdge: 0, winLine: null });
    openPosture(foe, fightStateOf(foe));
    expect(hud()).toMatchObject({ foePosture: 0, foeOpen: true });
    me.pos.z = 4; ar.step([c], 1, run(c));
    expect(hud().ringEdge).toBe(1);                                      // standing 1 m from the edge
    fightStateOf(me).teeterSec = 0.5;
    expect(hud().ringEdge).toBe(2);
    fightStateOf(me).teeterSec = 0;
    foe.stats.hp.cur = 1; fightStateOf(foe).shield = 0;
    hit(ar, me, foe, { base: 50 });
    ar.step([c], 1, run(c));
    expect(hud().winLine).toBe('FOE · RESTORED');
    ar.step([c], 60 * 3 + 5, run(c));
    expect(hud().winLine).toBeNull();
    expect(winStateFor(ar.actors)).toBe(winStateOf(ar.bus));
  });

  it('the markup: a POSTURE row, the aura as pips, the target\'s posture, the edge warning and the result line, in the HUD column', () => {
    const page = html({ posture: 40, postureOpen: false, foePosture: 70, foeOpen: false, foeAura: 2, foeAuraMax: 5, ringEdge: 1, winLine: 'STONE WARDEN · OUT OF THE RING' });
    expect(page).toContain('data-testid="fight-posture"');
    expect(page).toMatch(/>POSTURE<.*width:40%/);
    expect(page.match(/data-testid="fight-aura-pip"/g)).toHaveLength(5);
    expect(page.match(/data-full="1"/g)).toHaveLength(2);
    expect(page).toContain('>2/5<');
    expect(page).toContain('POSTURE 70%');
    expect(page).toContain('NEAR THE RING EDGE');
    expect(page).toContain('STONE WARDEN · OUT OF THE RING');
    expect(page.match(/role="status"/g)).toHaveLength(2);
    const open = html({ posture: 0, postureOpen: true, foePosture: 0, foeOpen: true, foeAura: 0, foeAuraMax: 5, ringEdge: 2, winLine: null });
    expect(open.match(/>OPEN</g)).toHaveLength(2);
    expect(open).toContain('>BROKEN<');
    expect(open).toContain('AT THE RING EDGE · STEP BACK IN');
    expect(open).not.toContain('fight-result');
    // the other keys of the HUD object draw nothing here (the drive and the combo have their own places in the fight HUD)
    expect(html({ ringEdge: 0, winLine: null, drive: 150, combo: 3, stamina: 40 })).toBe('');
    // and the page draws it, in the fight HUD's own column, from what the mode publishes
    const stage = readFileSync('app/play/adventure/stage.tsx', 'utf8');
    expect(stage.slice(stage.indexOf('data-testid="adventure-hud"'))).toMatch(/<WinExtras hud=\{hud\} \/>/);
    expect(readFileSync('lib/babylon/modes/AdventureMode.ts', 'utf8').match(/\.\.\.winHudKeys\(h/g)).toHaveLength(2);   // the yard and the story
    // every label is 12 px text or larger (how it reads at 390 px is not checked here: no screen)
    expect(page).not.toMatch(/text-\[(?:[0-9]|1[01])px\]/);
  });
});

// ── boss fights still completable ─────────────────────────────────────────────────────────────────────────────────
describe('bosses only (advWin.bossesOnly, the shipped setting)', () => {
  it('a foe\'s fight is the fight as it was, to the last event; a boss still fills your posture', () => {
    const quiet = { 'combat.lockAim': 0, 'combat.strikeFormsV1': 0, 'combat.dodgeFormsV1': 0, 'combat.stickStrikesV1': 0 };
    knobs(quiet); const before = digest(replayDuel());
    on('posture', 'shield', 'knockback', 'postureFinish', 'airFollow'); expect(digest(replayDuel())).not.toBe(before);   // CONTROL: with every foe in, it moves
    knobs({ 'advWin.bossesOnly': 1 }); expect(digest(replayDuel())).toBe(before);
    const ar = createArena(), me = ar.add(makeActor('me', { x: 0, z: 0 }, { hp: 4000 })), foe = dummy(ar, 'foe', 0, 2), fs = fightStateOf(me);
    guard(me, foe); hit(ar, foe, me, { base: 5 }); expect(fs.posture).toBe(0);
    foe.kind = 'boss'; guard(me, foe); hit(ar, foe, me, { base: 5 }); expect(fs.posture).toBeGreaterThan(0);
  });
});

describe('the boss fight is still completable by the scripted player with each switch on', () => {
  const ring: RingDef = { id: 'boss.ring', shape: { kind: 'disc', x: 0, z: 4, r: 14 }, foes: 'all', player: true, restart: { x: 0, y: 0, z: 0 } };
  /** boss.test.ts's script (lock the core, light light heavy, roll on the tells), run to the boss's last health. */
  function clear(names: readonly Switch[]) {
    resetFeelForTests(); winOff();
    if (names.length) on(...names);
    let arena: Arena | null = null;
    const log = replayBoss({
      setup: (ar, c) => { arena = ar; c.setRings([ring]); },
      until: (ar) => !(ar.actors.get('boss')!.stats.hp.cur > 0),
      maxSec: 600,
    });
    const ar = arena!;
    const me = ar.actors.get('me')!, boss = ar.actors.get('boss')!, win = winStateOf(ar.bus);
    return {
      sec: Number(log.split('\n')[0].split('|')[1]), meHp: me.stats.hp.cur, bossHp: boss.stats.hp.cur, phases: ar.log['boss:phase'].map((e) => e.phase),
      kos: ar.log.ko.map((e) => e.actorId), results: win.results.map((r) => `${r.id}:${r.how}:${r.to}`), breaks: fightStateOf(boss).postureBreaks,
      myHits: ar.log.damage.filter((e) => e.sourceId === 'me' && e.outcome === 'hit').length,
    };
  }
  const cases: [string, readonly Switch[]][] = [
    ['every switch off', []], ['posture', ['posture']], ['shield', ['shield']], ['knockback', ['knockback']], ['ringOut', ['ringOut']],
    ['postureFinish', ['postureFinish']], ['result', ['result']], ['airFollow', ['airFollow']], ['hud', ['hud']], ['aura, posture, finish and result', ['shield', 'posture', 'postureFinish', 'result']], ['all eight', SWITCHES],
  ];
  const table: Record<string, ReturnType<typeof clear>> = {};

  for (const [name, names] of cases) {
    it(`${name}: the boss is cleared, the player is standing, every phase was entered once and in order`, () => {
      const r = clear(names);
      table[name] = r;
      expect(Number.isFinite(r.sec), `${name} took ${r.sec}`).toBe(true);
      expect(r.sec).toBeLessThan(600);
      expect(r.bossHp).toBe(0);
      expect(r.meHp).toBeGreaterThan(0);
      expect(r.kos).toEqual(['boss']);
      expect(r.phases).toEqual([2, 3]);
      if (names.includes('result')) expect(r.results.filter((x) => x.startsWith('boss:') && x.endsWith(':win'))).toHaveLength(1);
      else expect(r.results).toEqual([]);
    });
  }

  it('the numbers, printed for the pass report (seconds to clear, the player\'s health left of 4000, landed hits, boss posture breaks)', () => {
    const lines = Object.entries(table).map(([k, r]) => `${k}: ${r.sec.toFixed(1)} s, health ${Math.round(r.meHp)}, hits ${r.myHits}, breaks ${r.breaks}, results [${r.results.join(' ')}]`);
    console.log(`PASS17 boss clear\n${lines.join('\n')}`);
    expect(lines).toHaveLength(cases.length);
    // off and hud-only are the same fight (the HUD reads, it never writes)
    expect(table['hud'].sec).toBe(table['every switch off'].sec);
    expect(table['result'].sec).toBe(table['every switch off'].sec);
  });
});

// ── words and the catalogue ───────────────────────────────────────────────────────────────────────────────────────
describe('pass 17: the words, and the catalogue', () => {
  const FILES = [
    'lib/babylon/adventure/combat/winConditions.ts', 'lib/babylon/adventure/combat/winSwitches.ts', 'lib/babylon/adventure/combat/rings.ts',
    'lib/babylon/adventure/combat/ringStep.ts', 'lib/babylon/adventure/combat/hud.ts',
    'components/adventure/FightHud.tsx',
  ];

  it('the three ends are named restored, out of the ring and cleared; the restart line says the round starts again', () => {
    expect(FIGHT_ENDS).toEqual(['restored', 'ringOut', 'postureFinish']);
    expect(RESULT_WORDS).toEqual({ restored: 'RESTORED', ringOut: 'OUT OF THE RING', postureFinish: 'CLEARED' });
    const r = (how: FightResult['how'], to: FightResult['to'] = 'win'): FightResult => ({ id: 'x', how, by: 'me', at: 0, to });
    expect(resultLine(r('restored'), 'Stone Warden')).toBe('STONE WARDEN · RESTORED');
    expect(resultLine(r('ringOut'), null)).toBe('FOE · OUT OF THE RING');
    expect(resultLine(r('postureFinish'), 'Brute')).toBe('BRUTE · CLEARED');
    expect(resultLine(r('ringOut', 'restart'), null)).toBe(RESULT_RESTART_WORDS);
  });

  it('nothing the pass wrote names harm, an injury, remains or a firearm (clean combat, docs/ADVENTURE-PLAN.md)', () => {
    const banned = /\bkill|\bdead\b|\bdeath|\bdie[sd]?\b|\bdying|slain|slay|murder|blood|gore|gory|wound|bleed|corpse|gun\b|bullet|severed|dismember|\bexecut/i;
    for (const f of FILES) expect(readFileSync(f, 'utf8'), f).not.toMatch(banned);
    const mine = (src: string): string => src.split('\n').filter((l) => /quality pass 17|advWin|winResultOn|winStateOf/i.test(l)).join('\n');
    for (const f of ['lib/babylon/adventure/combat/damage.ts', 'lib/babylon/adventure/combat/index.ts', 'lib/babylon/adventure/combat/view.ts', 'lib/babylon/adventure/combat/fightState.ts']) {
      expect(mine(readFileSync(f, 'utf8')), f).not.toMatch(banned);
    }
    for (const k of FEEL_KNOBS.filter((x) => x.id.startsWith('advWin.'))) expect(`${k.label} ${k.hint ?? ''}`, k.id).not.toMatch(banned);
    const doc = readFileSync('docs/FEEL-PANEL.md', 'utf8');
    const at = doc.indexOf('## quality pass 17');
    expect(at).toBeGreaterThan(0);
    expect(doc.slice(at, doc.indexOf('\n## ', at + 5))).not.toMatch(banned);   // this pass's own section: every lane appends to the file after it
  });

  it('fourteen knobs in one group: eight switches, bosses only, and five numbers', () => {
    const mine = FEEL_KNOBS.filter((k) => k.id.startsWith('advWin.'));
    expect(mine).toHaveLength(14);
    for (const k of mine) expect(k.group, k.id).toBe('Adventure · win conditions (pass 17)');
    expect(mine.filter((k) => k.max === 1 && k.step === 1).map((k) => k.id.slice(7)).sort()).toEqual([...SWITCHES, 'bossesOnly'].sort());
    expect(FEEL_KNOB_BY_ID.get('advWin.postureMax')!.def).toBe(POSTURE_MAX);
  });
});
