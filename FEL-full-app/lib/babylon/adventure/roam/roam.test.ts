// QUALITY PASS 18 (audit Phase 13, last third: roaming encounters and co-op challenges): what a headless run can prove.
// The data against the live worlds, the spawner and a group's life on a small fake world, the challenge machine on scripted
// inputs, and the whole of it mounted on the real host in the test yard. Nothing here is a look at a screen or a hand on a
// pad: how any of it feels, reads or looks is not claimed by these tests. Where a test restores a foe by writing its health
// (a scripted shortcut, not a fight) it says so.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NullEngine, Scene } from '@babylonjs/core';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { RoamLine } from '@/components/adventure/RoamHud';
import { emptyAdventureSave, type Element, type Vec3 } from '../contracts';
import { AdventureHost } from '../host/AdventureHost';
import { MONSTERS, type MonsterArchetype } from '../combat/monsters/defs';
import { XP_MONSTER_KO } from '../stats';
import { buildSandbox, sandboxWorldSource } from '../world/sandbox';
import { createSandbox } from '../world/sandboxSetup';
import { buildStoryMap, storyWorldSource, storyWorlds } from '../world/story/storyMap';
import { runSandboxScript, type ScriptResult } from '../host/sandboxScript';
import {
  ROAM_CHALLENGES_DATA, ROAM_ENCOUNTERS_DATA, ROAM_ZONES, YARD_WORLD, challengeById, challengesOf, encounterById, groupSizeFor, pathLength,
  pathPoint, validateRoamData, zonesOf, type ChallengeDef,
} from './data';
import {
  FAIL_WORDS, auraFor, challengeLine, challengeProgress01, hitsAllowedFor, idleChallenge, needInside, startChallenge, stepChallenge,
  type ChallengeInput, type ChallengeState, type ChallengeWant,
} from './challenge';
import { RoamDirector, type RoamBody, type RoamEvent, type RoamPort } from './director';
import { roamKindOf, roamerId } from './ids';
import { ROAM_STORAGE_KEY, dayOf, emptyLedger, ledgerStore, maxPassXpPerDay, parseLedger, serializeLedger, type RoamStorage } from './ledger';
import { mountRoam, type RoamHandle } from './mount';
import { mountYardRoam } from './modeMount';
import { inSafeSpot, inView, memberSpots, pickPlace, safeSpotsForStory, safeSpotsForYard, validateAgainstWorld } from './place';
import { daySchedule, hash32, rngFrom } from './schedule';
import {
  ROAM, ROAM_CHALLENGES, ROAM_COOLDOWN_SEC, ROAM_ENCOUNTERS, ROAM_GROUPS_PER_DAY, ROAM_MAX_LIVE, ROAM_MAX_LIVE_PHONE, ROAM_SPAWN_MIN_M,
  roamMaxLive,
} from './switches';
import { roamUi } from './uiBridge';
import { buildRoamView } from './view';

/** Turn feel knobs on for this test (the panel open for this user, an unpaid run). */
const knobs = (over: Record<string, number>): void => {
  setFeelUser(true); setFeelSession(null);
  for (const [id, v] of Object.entries(over)) expect(setFeelOverride(id, v), id).not.toBeNull();   // null = the knob is not registered
};
afterEach(() => { resetFeelForTests(); roamUi.set({ line: null, sub: null, bar01: null, tone: 'info' }); });

const DT = 1 / 60;
const planar = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);
const memStorage = (): RoamStorage & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); } };
};

// ── a small fake world: flat open ground, bodies that are numbers ─────────────────────────────────────────────────

interface FakeBody extends RoamBody { pos: Vec3; kind: MonsterArchetype; element: Element | null; roused: boolean; stick: { x: number; z: number }; hpMult: number }

function fake(o: { level?: number; phone?: boolean; day?: number; storage?: RoamStorage | null; zones?: string; others?: number; blocked?: () => boolean; players?: number } = {}) {
  const bodies = new Map<string, FakeBody>();
  const w = { t: 0, player: { x: 0, y: 0, z: 80 } as Vec3, yaw: Math.PI, up: true, level: o.level ?? 1, xp: 0, others: o.others ?? 2, day: o.day ?? 500 };
  const events: RoamEvent[] = [];
  const port: RoamPort = {
    tSec: () => w.t, playerPos: () => w.player, playerUp: () => w.up, playerLevel: () => w.level, camYaw: () => w.yaw,
    bodies: () => w.others + bodies.size, groundY: () => 0, clear: () => true,
    body: (id) => bodies.get(id) ?? null,
    spawn(id, kind, element, pos, so) { bodies.set(id, { pos: { ...pos }, stats: { hp: { cur: MONSTERS[kind].hp * so.hpMult } }, kind, element, roused: false, stick: { x: 0, z: 0 }, hpMult: so.hpMult }); return true; },
    despawn(id) { bodies.delete(id); },
    rouse(id) { const b = bodies.get(id); if (b) b.roused = true; },
    calm(id) { const b = bodies.get(id); if (b) b.roused = false; },
    walk(id, x, z) { const b = bodies.get(id); if (b) { b.stick.x = x; b.stick.z = z; } },
    grantXp(n) { w.xp += n; },
  };
  const ledger = ledgerStore(o.storage === undefined ? null : o.storage);
  const director = new RoamDirector({
    port, worldKey: o.zones ?? YARD_WORLD, zones: zonesOf([o.zones ?? YARD_WORLD]), safe: safeSpotsForYard(buildSandbox()), ledger, day: () => w.day,
    phone: !!o.phone, players: () => o.players ?? 1, blocked: o.blocked, on: () => true, emit: (e) => events.push(e),
  });
  /** Run the world: calm bodies walk their stick at 3 m/s, roused ones run at the player at 4 m/s. */
  const run = (sec: number, each?: () => void | boolean): void => {
    for (let i = 0, n = Math.round(sec / DT); i < n; i++) {
      w.t += DT;
      for (const b of bodies.values()) {
        if (!(b.stats.hp.cur > 0)) continue;
        if (b.roused) { const d = planar(b.pos, w.player); if (d > 1) { b.pos.x += ((w.player.x - b.pos.x) / d) * 4 * DT; b.pos.z += ((w.player.z - b.pos.z) / d) * 4 * DT; } }
        else { b.pos.x += b.stick.x * 3 * DT; b.pos.z += b.stick.z * 3 * DT; }
      }
      director.tick();
      if (each?.() === true) return;
    }
  };
  const group = () => director.groups().find((g) => !g.challenge) ?? null;
  /** Run until a roaming group is in the world. */
  const untilGroup = (maxSec = 120) => { run(maxSec, () => !!group()); return group()!; };
  /** Stand `d` metres south of a group's place. */
  const standBy = (g: { anchor: Vec3 }, d: number) => { w.player = { x: g.anchor.x, y: 0, z: g.anchor.z - d }; };
  /** The scripted shortcut: every member's health to nothing (restored by the test, not by a fight). */
  const restoreAll = (g: { members: { id: string }[] }) => { for (const m of g.members) { const b = bodies.get(m.id); if (b) b.stats.hp.cur = 0; } };
  const kinds = (k: RoamEvent['kind']) => events.filter((e) => e.kind === k);
  return { w, port, bodies, director, ledger, events, run, group, untilGroup, standBy, restoreAll, kinds };
}

// ── the data ──────────────────────────────────────────────────────────────────────────────────────────────────────

describe('pass 18 data: groups, zones and circles against the worlds as they are built', () => {
  it('lints clean against itself, and every group is made of foes the fights already have', () => {
    expect(validateRoamData()).toEqual([]);
    for (const e of ROAM_ENCOUNTERS_DATA) for (const k of e.fill) expect(MONSTERS[k], `${e.id} ${k}`).toBeDefined();
    expect(ROAM_ENCOUNTERS_DATA.map((e) => e.id)).toEqual(['roam.swarmlings', 'roam.skitters', 'roam.casters', 'roam.flyers', 'roam.brute']);
    expect(ROAM_CHALLENGES_DATA.map((c) => c.kind).filter((k, i, a) => a.indexOf(k) === i).sort()).toEqual(['auraTogether', 'escort', 'holdRing', 'restoreGroups']);
  });

  it('a group grows with the level, gets one more with two players, and never passes its members or the room there is', () => {
    const sw = encounterById('roam.swarmlings')!, br = encounterById('roam.brute')!;
    expect([1, 3, 6, 10, 40].map((l) => groupSizeFor(sw, l, 1, 99))).toEqual([2, 3, 4, 5, 5]);
    expect(groupSizeFor(sw, 1, 2, 99)).toBe(3);
    expect(groupSizeFor(sw, 40, 2, 99)).toBe(5);
    expect(groupSizeFor(sw, 10, 1, 3)).toBe(3);
    expect(groupSizeFor(sw, 10, 1, 0)).toBe(0);
    expect([1, 4, 5, 8, 12].map((l) => groupSizeFor(br, l, 1, 99))).toEqual([0, 0, 1, 2, 3]);
  });

  it('the yard: every zone, circle, ring and cart path is on level ground, inside the yard, clear of the spawn, the gate and the camp', () => {
    const spec = buildSandbox();
    const errs = validateAgainstWorld([spec.id], sandboxWorldSource(spec), safeSpotsForYard(spec), () => spec.bounds);
    expect(errs).toEqual([]);
    expect(zonesOf([spec.id]).length).toBeGreaterThanOrEqual(3);
    expect(challengesOf([spec.id]).map((c) => c.kind).sort()).toEqual(['auraTogether', 'escort', 'holdRing', 'restoreGroups']);
  });

  it('the story: Chapter 1 has zones and circles only in its last arena, and the hub has none (it is safe ground)', () => {
    const map = buildStoryMap(storyWorlds(false));
    const ids = [...map.worlds.keys()];
    expect(validateAgainstWorld(ids, storyWorldSource(map), safeSpotsForStory(map), (id) => map.worlds.get(id)?.area ?? null)).toEqual([]);
    expect(zonesOf(['hub'])).toEqual([]);
    expect(challengesOf(['hub'])).toEqual([]);
    expect(zonesOf(ids).map((z) => z.worldId).filter((v, i, a) => a.indexOf(v) === i)).toEqual(['w1']);
    // no zone place is on a named spawn point, a gate or a story fight
    const safe = safeSpotsForStory(map).filter((s) => s.why !== 'marker');
    expect(safe.some((s) => s.why === 'spawn') && safe.some((s) => s.why === 'gate') && safe.some((s) => s.why === 'beat')).toBe(true);
  });

  it('a roaming foe says its kind in its id, and nothing else looks like one', () => {
    expect(roamKindOf(roamerId(3, 'caster', 1))).toBe('caster');
    for (const id of ['brute.1', 'boss', 'roam.swarmlings', 'roamer.1.dragon.0', 'c1.skitter.1', 'wisp.1']) expect(roamKindOf(id), id).toBeNull();
  });
});

// ── the schedule and the places ───────────────────────────────────────────────────────────────────────────────────

describe('pass 18 spawner: seeded by the day, out of sight, off safe ground', () => {
  it('the day gives the schedule: the same day the same slots, another day or world other ones, never one zone twice running', () => {
    const zones = zonesOf([YARD_WORLD]);
    const a = daySchedule(812, 'sandbox', zones, 6), b = daySchedule(812, 'sandbox', zones, 6);
    expect(a).toEqual(b);
    expect(a).toHaveLength(6);
    expect(JSON.stringify(daySchedule(813, 'sandbox', zones, 6))).not.toBe(JSON.stringify(a));
    for (let day = 0; day < 200; day++) {
      const s = daySchedule(day, 'sandbox', zones, 8);
      for (let i = 1; i < s.length; i++) expect(s[i].zoneId, `day ${day} slot ${i}`).not.toBe(s[i - 1].zoneId);
      for (const x of s) expect(zones.find((z) => z.id === x.zoneId)!.encounters).toContain(x.encounterId);
    }
    expect(daySchedule(1, 'sandbox', [], 6)).toEqual([]);
    expect(hash32('a', 1)).toBe(hash32('a', 1));
    const r = rngFrom(9), r2 = rngFrom(9);
    expect([r(), r(), r()]).toEqual([r2(), r2(), r2()]);
  });

  it('in view means near, inside the camera cone and nothing solid between', () => {
    const open = { clear: () => true }, walled = { clear: () => false };
    const me = { x: 0, y: 0, z: 0 };
    expect(inView(me, 0, { x: 0, y: 0, z: 30 }, open)).toBe(true);            // straight ahead
    expect(inView(me, 0, { x: 0, y: 0, z: -30 }, open)).toBe(false);          // behind
    expect(inView(me, Math.PI, { x: 0, y: 0, z: -30 }, open)).toBe(true);     // the camera turned round
    expect(inView(me, 0, { x: 30, y: 0, z: 5 }, open)).toBe(false);           // out to the side, past the cone
    expect(inView(me, 0, { x: 0, y: 0, z: 30 }, walled)).toBe(false);         // behind a wall
    expect(inView(me, 0, { x: 0, y: 0, z: ROAM.farSightM + 1 }, open)).toBe(false);
  });

  it('4000 picks in the real yard: every place is out of view, far enough, near enough, on the ground and off safe ground', () => {
    const spec = buildSandbox(), world = sandboxWorldSource(spec), safe = safeSpotsForYard(spec);
    const rng = rngFrom(4242);
    let got = 0;
    for (let i = 0; i < 4000; i++) {
      const zone = ROAM_ZONES.filter((z) => z.worldId === YARD_WORLD)[i % 3];
      const player = { x: -60 + rng() * 120, y: 0, z: -20 + rng() * 200 }, camYaw = rng() * Math.PI * 2;
      const p = pickPlace(zone, { rng, player, camYaw, minM: ROAM_SPAWN_MIN_M, maxM: ROAM.despawnM - 20, safe, world });
      if (!p) continue;
      got++;
      expect(inView(player, camYaw, p, world)).toBe(false);
      expect(planar(p, player)).toBeGreaterThanOrEqual(ROAM_SPAWN_MIN_M);
      expect(planar(p, player)).toBeLessThanOrEqual(ROAM.despawnM - 20);
      expect(inSafeSpot(p, safe)).toBeNull();
      expect(world.groundY(p.x, p.z)).toBe(0);
      expect(p.x >= zone.minX && p.x <= zone.maxX && p.z >= zone.minZ && p.z <= zone.maxZ).toBe(true);
      for (const m of memberSpots(p, 5, world)) expect(world.groundY(m.x, m.z)).toBe(0);
    }
    expect(got).toBeGreaterThan(400);
  });

  it('a player standing in a zone looking down it gets nothing in front of them, and nothing near them', () => {
    const spec = buildSandbox(), world = sandboxWorldSource(spec), safe = safeSpotsForYard(spec);
    const zone = ROAM_ZONES.find((z) => z.id === 'yard.east')!;
    const player = { x: 52, y: 0, z: 26 };
    for (let i = 0; i < 300; i++) {
      const p = pickPlace(zone, { rng: rngFrom(i), player, camYaw: 0, minM: ROAM_SPAWN_MIN_M, maxM: 90, safe, world });
      // looking north up the zone, everything within sight range is in view: only places past it are left
      if (p) expect(planar(p, player)).toBeGreaterThan(ROAM.farSightM);
    }
  });
});

// ── a group's life ────────────────────────────────────────────────────────────────────────────────────────────────

describe('pass 18 director: a group turns up, warns, lets go, and ends', () => {
  it('is deterministic: the same day and the same walk give the same events, and another day gives others', () => {
    const play = (day: number) => {
      const f = fake({ day, level: 6 });
      const out: string[] = [];
      for (let k = 0; k < 3; k++) {
        const g = f.untilGroup(700);
        if (!g) break;
        out.push(`${g.def.id}@${g.zoneId}:${g.anchor.x.toFixed(3)},${g.anchor.z.toFixed(3)}x${g.members.length}@${f.w.t.toFixed(2)}`);
        f.standBy(g, 8); f.run(3); f.restoreAll(g); f.run(5);
        f.w.player = { x: 0, y: 0, z: 80 };
      }
      return out;
    };
    const a = play(500);
    expect(a).toHaveLength(3);
    expect(play(500)).toEqual(a);
    expect(play(501)).not.toEqual(a);
  });

  it('nothing turns up in the first quiet, then one group, out of sight and at least the spawn distance away, and never a second beside it', () => {
    const f = fake({ level: 6 });
    f.run(ROAM.firstQuietSec - 1);
    expect(f.director.groups()).toEqual([]);
    const g = f.untilGroup();
    expect(g).toBeTruthy();
    expect(planar(g.anchor, f.w.player)).toBeGreaterThanOrEqual(ROAM_SPAWN_MIN_M);
    expect(inView(f.w.player, f.w.yaw, g.anchor, f.port)).toBe(false);
    expect(g.state).toBe('resting');
    for (const b of f.bodies.values()) expect(b.roused).toBe(false);
    f.run(120);
    expect(f.director.groups()).toHaveLength(1);
    expect(f.director.spawned).toBe(1);
  });

  it('the budget: never more live foes than the knob, a phone never more than three, and no group at all in a full scene', () => {
    knobs({ 'advRoam.maxLive': 4 });
    expect(roamMaxLive(false)).toBe(4);
    expect(roamMaxLive(true)).toBe(ROAM_MAX_LIVE_PHONE);
    for (let day = 0; day < 12; day++) {
      const desk = fake({ level: 30, day, players: 2 }), phone = fake({ level: 30, day, phone: true, players: 2 });
      expect(desk.untilGroup().members.length).toBeLessThanOrEqual(4);
      expect(phone.untilGroup().members.length).toBeLessThanOrEqual(ROAM_MAX_LIVE_PHONE);
      expect(phone.director.liveFoes()).toBeLessThanOrEqual(ROAM_MAX_LIVE_PHONE);
    }
    // a phone scene already at its twelve bodies (the yard with its camp standing): nothing is added
    const full = fake({ level: 30, phone: true, others: ROAM.bodyCapPhone });
    full.run(200);
    expect(full.director.spawned).toBe(0);
    // one body of room: a group of one
    const tight = fake({ level: 30, phone: true, others: ROAM.bodyCapPhone - 1 });
    expect(tight.untilGroup().members).toHaveLength(1);
  });

  it('the tell: a group that notices you says so and waits; step back and it rests; stay and only then is it roused', () => {
    const f = fake({ level: 3 });
    const g = f.untilGroup();
    f.standBy(g, ROAM.noticeM + 6);
    f.run(3);
    expect(g.state).toBe('resting');
    f.standBy(g, 9);
    f.run(0.5);
    expect(g.state).toBe('tell');
    expect(f.kinds('tell')).toHaveLength(1);
    expect([...f.bodies.values()].some((b) => b.roused)).toBe(false);       // the warning is not the fight
    f.standBy(g, ROAM.noticeM + ROAM.tellBackoffM + 4);
    f.run(0.2);
    expect(g.state).toBe('resting');
    expect(f.kinds('steppedBack')).toHaveLength(1);
    f.run(ROAM.tellSec + 2);
    expect(f.kinds('roused')).toHaveLength(0);                              // walked off: nobody came
    f.standBy(g, 9);
    f.run(ROAM.tellSec - 0.3);
    expect(g.state).toBe('tell');
    f.run(0.6);
    expect(g.state).toBe('roused');
    expect([...f.bodies.values()].every((b) => b.roused)).toBe(true);
  });

  it('the leash: walk away and the group calms, goes back to where it stood and rests; nothing follows for ever', () => {
    const f = fake({ level: 3 });
    const g = f.untilGroup();
    f.standBy(g, 9); f.run(ROAM.tellSec + 0.5);
    expect(g.state).toBe('roused');
    // run north: the group gives chase, the player crosses the leash
    f.w.player = { x: g.anchor.x, y: 0, z: g.anchor.z + ROAM.leashM + 3 };
    f.run(0.2);
    expect(g.state).toBe('returning');
    expect(f.kinds('calmed')).toHaveLength(1);
    expect([...f.bodies.values()].some((b) => b.roused)).toBe(false);
    f.run(ROAM.returnMaxSec + 1);
    expect(g.state).toBe('resting');
    for (const m of g.members) expect(planar(f.bodies.get(m.id)!.pos, m.home)).toBeLessThanOrEqual(ROAM.homeM + 0.1);
    for (const b of f.bodies.values()) expect(b.stick).toEqual({ x: 0, z: 0 });
    expect(f.w.xp).toBe(0);                                                 // walking away pays nothing and costs nothing
    expect(f.ledger.of(f.w.day).slots).toBe(0);
    // a player who goes down is let go as well
    f.standBy(g, 9); f.run(ROAM.tellSec + 3);
    expect(g.state).toBe('roused');
    f.w.up = false; f.run(0.1);
    expect(g.state).toBe('returning');
  });

  it('a foe carried past the leash calms the whole group', () => {
    const f = fake({ level: 3 });
    const g = f.untilGroup();
    f.standBy(g, 9); f.run(ROAM.tellSec + 0.5);
    const b = f.bodies.get(g.members[0].id)!;
    b.pos.x = g.anchor.x + ROAM.leashM + ROAM.leashSlackM + 2;
    f.run(0.1);
    expect(g.state).toBe('returning');
  });

  it('the party hitting a resting group rouses it at once; a hit from outside the leash does not', () => {
    const f = fake({ level: 3 });
    const g = f.untilGroup();
    f.director.noteDamage(g.members[0].id);
    expect(g.state).toBe('resting');                                        // the player is 40 m and more away
    f.standBy(g, 15);
    f.director.noteDamage(g.members[0].id);
    expect(g.state).toBe('roused');
  });

  it('despawn: an untouched group the player leaves far behind is taken out of the world, and its day slot is not spent', () => {
    const f = fake({ level: 3 });
    const g = f.untilGroup();
    f.w.player = { x: g.anchor.x, y: 0, z: g.anchor.z - (ROAM.despawnM + 5) };
    f.run(0.2);
    expect(f.director.groups()).toEqual([]);
    expect(f.bodies.size).toBe(0);
    expect(f.kinds('gone').map((e) => (e.kind === 'gone' ? e.why : ''))).toEqual(['far']);
    expect(f.ledger.of(f.w.day).slots).toBe(0);
  });

  it('the end: every foe restored pays the group reward once, the group is cleared away, and the world is quiet for the cooldown', () => {
    const f = fake({ level: 6 });
    const g = f.untilGroup();
    f.standBy(g, 9); f.run(ROAM.tellSec + 0.5);
    f.restoreAll(g);                                                        // the scripted shortcut
    f.run(0.1);
    expect(g.state).toBe('restored');
    expect(f.w.xp).toBe(g.def.xp);
    expect(f.kinds('restored')).toHaveLength(1);
    f.run(ROAM.clearAwaySec + 0.2);
    expect(f.bodies.size).toBe(0);
    expect(f.director.groups()).toEqual([]);
    expect(f.w.xp).toBe(g.def.xp);
    f.w.player = { x: 0, y: 0, z: 80 };
    f.run(ROAM_COOLDOWN_SEC - 8);
    expect(f.director.spawned).toBe(1);                                     // not a gauntlet
    const next = f.untilGroup(400);
    expect(next.zoneId).not.toBe(g.zoneId);                                 // its zone rests twice as long
    expect(f.w.t).toBeGreaterThan(ROAM_COOLDOWN_SEC);
  });

  it('every group can be restored by a scripted player and can be walked away from, at every size it comes in', () => {
    for (const def of ROAM_ENCOUNTERS_DATA) {
      for (const players of [1, 2]) {
        const f = fake({ level: 12, players });
        const size = groupSizeFor(def, 12, players, 5);
        const g = f.director.spawnGroup(def, { x: 50, y: 0, z: 80 }, { size, zoneId: 'yard.east' })!;
        expect(g.members.map((m) => m.kind)).toEqual(def.fill.slice(0, size));
        for (const m of g.members) expect(f.bodies.get(m.id)!.element).toBe(def.element);
        // walked away from: no reward, the group still stands
        f.standBy(g, 9); f.run(ROAM.tellSec + 0.5);
        expect(g.state).toBe('roused');
        f.w.player = { x: 50, y: 0, z: 80 - ROAM.leashM - 5 }; f.run(ROAM.returnMaxSec + 3);
        expect(g.state).toBe('resting');
        expect(f.w.xp).toBe(0);
        // restored: one foe at a time, the reward only when the last one is
        f.standBy(g, 9); f.run(ROAM.tellSec + 3);
        for (const m of g.members) { expect(f.w.xp).toBe(0); f.bodies.get(m.id)!.stats.hp.cur = 0; f.run(0.1); }
        expect(g.state).toBe('restored');
        expect(f.w.xp).toBe(def.xp);
      }
    }
  });

  it('the story takes the world: while a chapter runs every group is taken away and none turns up', () => {
    let story = false;
    const f = fake({ level: 3, blocked: () => story });
    f.untilGroup();
    story = true;
    f.run(0.1);
    expect(f.bodies.size).toBe(0);
    expect(f.kinds('gone').map((e) => (e.kind === 'gone' ? e.why : ''))).toEqual(['story']);
    f.run(300);
    expect(f.director.spawned).toBe(1);
    story = false;
    expect(f.untilGroup(200)).toBeTruthy();
  });

  it('a foe that leaves the world is dropped, and a group with nobody left is gone without a reward', () => {
    const f = fake({ level: 3 });
    const g = f.untilGroup();
    for (const m of g.members) f.bodies.get(m.id)!.pos.y = ROAM.fallY - 5;
    f.run(0.1);
    expect(f.director.groups()).toEqual([]);
    expect(f.w.xp).toBe(0);
  });
});

// ── no farming ────────────────────────────────────────────────────────────────────────────────────────────────────

describe('pass 18 rewards: bounded by the day, kept on the device', () => {
  /** A player who does nothing but restore every group the moment it can be reached, for `hours`. */
  const grind = (f: ReturnType<typeof fake>, hours: number): void => {
    f.run(hours * 3600, () => {
      const g = f.group();
      if (!g) { f.w.player = { x: 0, y: 0, z: 80 }; return; }
      if (g.state === 'resting') f.standBy(g, 9);
      else if (g.state === 'roused') f.restoreAll(g);
    });
  };

  it('four hours of nothing but restoring groups: the day gives its six, pays at most the stated bound, and then the world is quiet', () => {
    const store = memStorage();
    const f = fake({ level: 30, storage: store });
    grind(f, 4);
    expect(f.director.spawned).toBe(ROAM_GROUPS_PER_DAY);
    expect(f.kinds('restored')).toHaveLength(ROAM_GROUPS_PER_DAY);
    expect(f.w.xp).toBeGreaterThan(0);
    expect(f.w.xp).toBeLessThanOrEqual(ROAM_GROUPS_PER_DAY * Math.max(...ROAM_ENCOUNTERS_DATA.map((e) => e.xp)));
    expect(f.w.xp).toBeLessThanOrEqual(maxPassXpPerDay(ROAM_GROUPS_PER_DAY));
    // what the fights themselves pay through the existing rule (XP_MONSTER_KO a foe) is bounded by the same count
    expect(f.director.foesSpawned * XP_MONSTER_KO).toBeLessThanOrEqual(ROAM_GROUPS_PER_DAY * ROAM_MAX_LIVE * XP_MONSTER_KO);
    expect(f.ledger.of(f.w.day)).toMatchObject({ slots: ROAM_GROUPS_PER_DAY, paid: ROAM_GROUPS_PER_DAY, xp: f.w.xp });

    // a reload the same day: the device remembers, nothing more turns up
    const again = fake({ level: 30, storage: store });
    grind(again, 1);
    expect(again.director.spawned).toBe(0);
    expect(again.w.xp).toBe(0);
    // tomorrow is a new day
    const tomorrow = fake({ level: 30, storage: store, day: 501 });
    grind(tomorrow, 0.2);
    expect(tomorrow.director.spawned).toBeGreaterThan(0);
  });

  it('restoring one foe and walking off, over and over, still spends the day: a touched group costs its slot', () => {
    const f = fake({ level: 30, storage: memStorage() });
    f.run(3 * 3600, () => {
      const g = f.group();
      if (!g) { f.w.player = { x: 0, y: 0, z: 80 }; return; }
      if (g.state === 'resting' && !g.touched) f.standBy(g, 9);
      else if (g.state === 'roused' && !g.touched) { f.bodies.get(g.members[0].id)!.stats.hp.cur = 0; }
      else if (g.touched) f.w.player = { x: g.anchor.x, y: 0, z: g.anchor.z - ROAM.despawnM - 10 };
    });
    expect(f.director.spawned).toBe(ROAM_GROUPS_PER_DAY);
    expect(f.w.xp).toBe(0);
    expect(f.ledger.of(f.w.day).slots).toBe(ROAM_GROUPS_PER_DAY);
  });

  it('the stated day bounds (docs/FEEL-PANEL.md, quality pass 18): what this pass pays, and what the fights it makes can pay through the existing rule', () => {
    // paid by this pass: six groups at the richest reward, and each challenge once
    expect(maxPassXpPerDay(ROAM_GROUPS_PER_DAY)).toBe(6 * 40 + (60 + 80 + 80 + 100 + 60 + 100));
    // paid by the existing rule (stats/index.ts: XP_MONSTER_KO a restored foe), bounded because the foes are:
    const roaming = ROAM_GROUPS_PER_DAY * ROAM_MAX_LIVE * XP_MONSTER_KO;
    expect(roaming).toBe(360);
    const foesOf = (c: ChallengeDef): number => {
      const size = (id: string) => groupSizeFor(encounterById(id)!, 50, 2, ROAM_MAX_LIVE);
      if (c.kind === 'holdRing' || c.kind === 'escort') return c.waves.reduce((n, w) => n + size(w.encounter), 0);
      return c.kind === 'restoreGroups' ? c.encounters.reduce((n, e) => n + size(e), 0) : 1;
    };
    const most = Math.max(...ROAM_CHALLENGES_DATA.map(foesOf));
    expect(most).toBe(13);
    expect(ROAM.challengeStartsPerDay * most * XP_MONSTER_KO).toBe(1872);
  });

  it('the ledger: junk, another version or another day reads as a fresh day; a full store is not an error', () => {
    expect(parseLedger(null, 7)).toEqual(emptyLedger(7));
    expect(parseLedger('{nope', 7)).toEqual(emptyLedger(7));
    expect(parseLedger(JSON.stringify({ v: 99, day: 7, slots: 3 }), 7)).toEqual(emptyLedger(7));
    expect(parseLedger(serializeLedger({ day: 6, slots: 3, paid: 3, xp: 90, starts: 2, cleared: ['yard.ring'] }), 7)).toEqual(emptyLedger(7));
    expect(parseLedger(serializeLedger({ day: 7, slots: 3, paid: 2, xp: 90, starts: 2, cleared: ['yard.ring', 'yard.ring', 'not.one'] }), 7))
      .toEqual({ day: 7, slots: 3, paid: 2, xp: 90, starts: 2, cleared: ['yard.ring'] });
    expect(parseLedger(JSON.stringify({ v: 1, day: 7, slots: -4, paid: 'x', xp: 1.5, starts: 1e9, cleared: 'no' }), 7)).toEqual(emptyLedger(7));
    const broken: RoamStorage = { getItem() { throw new Error('closed'); }, setItem() { throw new Error('full'); } };
    const s = ledgerStore(broken);
    expect(() => { s.of(3).slots++; s.keep(); }).not.toThrow();
    expect(dayOf(new Date(2026, 11, 23, 0, 5))).toBe(dayOf(new Date(2026, 11, 23, 23, 55)));
    expect(dayOf(new Date(2026, 11, 24, 0, 5))).toBe(dayOf(new Date(2026, 11, 23, 12)) + 1);
    expect(ROAM_STORAGE_KEY).toBe('fel.adv.roam.v1');
  });
});

// ── the challenge machine ─────────────────────────────────────────────────────────────────────────────────────────

const QUIET: ChallengeInput = {
  dt: DT, players: 1, inMarker: false, distM: 0, anyDown: false, inside: 0, hits: 0, groupRestored: false, makeFailed: false,
  cartNearM: 0, foesAtCart: 0, auraHits: [], wardenRestored: false,
};
/** Step a challenge for `sec` with the input `at(state)` gives; returns everything it wanted made. */
function play(def: ChallengeDef, s: ChallengeState, sec: number, at: (s: ChallengeState) => Partial<ChallengeInput>): ChallengeWant[] {
  const wants: ChallengeWant[] = [];
  for (let i = 0, n = Math.round(sec / DT); i < n && (s.phase === 'running' || s.phase === 'arming' || s.phase === 'idle'); i++) stepChallenge(def, s, { ...QUIET, ...at(s) }, wants);
  return wants;
}
const C = (id: string): ChallengeDef => challengeById(id)!;

describe('pass 18 challenges: a pure state machine, one or two players as a number', () => {
  it('starts at the circle after a short stand, not before, and stepping out first is nothing', () => {
    const def = C('yard.ring'), s = idleChallenge(def);
    play(def, s, 1, () => ({ inMarker: true }));
    expect(s.phase).toBe('arming');
    expect(challengeLine(def, s)).toBe('HOLD THE LANTERN RING · STAY IN THE CIRCLE TO BEGIN');
    play(def, s, 0.1, () => ({ inMarker: false }));
    expect(s.phase).toBe('idle');
    expect(challengeLine(def, s)).toBeNull();
    for (let i = 0; i < Math.ceil(ROAM.startHoldSec / DT) + 2; i++) stepChallenge(def, s, { ...QUIET, inMarker: true, players: 2 }, []);
    expect(s.phase).toBe('running');
    expect(s.players).toBe(2);
  });

  it('hold the lantern ring: completable, its groups come at their marks, and the count only rises with enough of you inside', () => {
    const def = C('yard.ring');
    if (def.kind !== 'holdRing') throw new Error('kind');
    const solo = startChallenge(def, 1);
    const wants = play(def, solo, def.holdSec + 1, () => ({ inside: 1 }));
    expect(solo.phase).toBe('success');
    expect(wants).toEqual(def.waves.map((w, index) => ({ kind: 'group', encounter: w.encounter, index })));
    expect(challengeLine(def, solo)).toBe('HOLD THE LANTERN RING · CLEAR');
    // two taking part: one inside is not enough, and it is not a fail either (the ring is not empty)
    expect([needInside(1), needInside(2), needInside(6)]).toEqual([1, 2, 2]);
    const duo = startChallenge(def, 2);
    play(def, duo, 20, () => ({ inside: 1 }));
    expect(duo.held).toBe(0);
    expect(duo.phase).toBe('running');
    play(def, duo, 10, () => ({ inside: 2 }));
    expect(duo.held).toBeCloseTo(10, 1);
    expect(challengeLine(def, duo)).toContain('BOTH OF YOU INSIDE');
    expect(challengeProgress01(def, duo)).toBeCloseTo(10 / def.holdSec, 2);
  });

  it('hold the lantern ring: failable three ways (the ring left empty, out of time, walking away)', () => {
    const def = C('yard.ring');
    if (def.kind !== 'holdRing') throw new Error('kind');
    const empty = startChallenge(def, 1);
    play(def, empty, 20, () => ({ inside: 1 }));
    play(def, empty, def.emptyGraceSec - 0.5, () => ({ inside: 0 }));
    expect(empty.phase).toBe('running');                                     // a moment outside is forgiven
    play(def, empty, 1, () => ({ inside: 0 }));
    expect([empty.phase, empty.fail]).toEqual(['failed', 'ringEmpty']);
    const slow = startChallenge(def, 2);
    play(def, slow, def.timeLimitSec + 1, () => ({ inside: 1 }));
    expect([slow.phase, slow.fail]).toEqual(['failed', 'time']);
    const left = startChallenge(def, 1);
    play(def, left, 1, () => ({ inside: 0, distM: ROAM.abandonM + 1 }));
    expect([left.phase, left.fail]).toEqual(['failed', 'left']);
    expect(challengeLine(def, left)).toBe('HOLD THE LANTERN RING · YOU WALKED AWAY · STEP IN TO TRY AGAIN');
  });

  it('restore three groups: completable one group at a time, and the second hit ends it (two players get one more)', () => {
    const def = C('yard.three');
    if (def.kind !== 'restoreGroups') throw new Error('kind');
    const s = startChallenge(def, 1);
    const wants: ChallengeWant[] = [];
    for (let k = 0; k < def.encounters.length; k++) {
      wants.push(...play(def, s, 0.5, () => ({})));
      expect(s.groupOut).toBe(true);
      expect(wants).toHaveLength(k + 1);                                     // never two groups at once
      play(def, s, 5, () => ({}));
      stepChallenge(def, s, { ...QUIET, groupRestored: true }, wants);
      if (k < def.encounters.length - 1) { expect(s.phase).toBe('running'); expect(play(def, s, def.gapSec - 0.2, () => ({}))).toEqual([]); }   // the quiet between groups
    }
    expect(s.phase).toBe('success');
    expect(wants.map((w) => (w.kind === 'group' ? w.encounter : ''))).toEqual([...def.encounters]);
    expect([hitsAllowedFor(def, 1), hitsAllowedFor(def, 2)]).toEqual([1, 2]);
    const hit = startChallenge(def, 1);
    stepChallenge(def, hit, { ...QUIET, hits: 1 }, []);
    expect(hit.phase).toBe('running');
    expect(challengeLine(def, hit)).toContain('HITS 1 / 1');
    stepChallenge(def, hit, { ...QUIET, hits: 1 }, []);
    expect([hit.phase, hit.fail]).toEqual(['failed', 'hits']);
    const duo = startChallenge(def, 2);
    stepChallenge(def, duo, { ...QUIET, hits: 2 }, []);
    expect(duo.phase).toBe('running');
    stepChallenge(def, duo, { ...QUIET, hits: 1 }, []);
    expect(duo.fail).toBe('hits');
    // a group that could not be made is asked for again, not counted
    const stuck = startChallenge(def, 1), w2: ChallengeWant[] = [];
    stepChallenge(def, stuck, QUIET, w2);
    stepChallenge(def, stuck, { ...QUIET, makeFailed: true }, w2);
    play(def, stuck, 1.2, () => ({})).forEach((w) => w2.push(w));
    expect(w2).toHaveLength(2);
    expect(stuck.restored).toBe(0);
  });

  it('guide the lantern cart: it rolls only while you walk with it, completable, and it fails when its light is gone', () => {
    const def = C('yard.cart');
    if (def.kind !== 'escort') throw new Error('kind');
    const len = pathLength(def.path);
    const s = startChallenge(def, 1);
    play(def, s, 5, () => ({ cartNearM: def.nearM + 2 }));
    expect(s.pathM).toBe(0);                                                 // nobody beside it: it waits
    const wants = play(def, s, len / def.speedMps + 1, () => ({ cartNearM: 2 }));
    expect(s.phase).toBe('success');
    expect(wants).toHaveLength(def.waves.length);
    expect(pathPoint(def.path, 0)).toEqual(def.path[0]);
    expect(pathPoint(def.path, len + 5)).toEqual(def.path[def.path.length - 1]);
    const dark = startChallenge(def, 1);
    play(def, dark, 3, () => ({ cartNearM: 2, foesAtCart: 2 }));
    expect(dark.light).toBeCloseTo(def.light - def.dimPerFoeSec * 2 * 3, 0);
    play(def, dark, def.light / (def.dimPerFoeSec * 2), () => ({ cartNearM: 2, foesAtCart: 2 }));
    expect([dark.phase, dark.fail]).toEqual(['failed', 'lightOut']);
    const late = startChallenge(def, 1);
    play(def, late, def.timeLimitSec + 1, () => ({ cartNearM: 99 }));
    expect(late.fail).toBe('time');
  });

  it('break the aura together: only the partner element or the partner wears it down, and with two it takes both of you', () => {
    const def = C('yard.aura');
    if (def.kind !== 'auraTogether') throw new Error('kind');
    expect([auraFor(def, 1), auraFor(def, 2)]).toEqual([def.aura, Math.round(def.aura * def.auraDuoMult)]);
    // one player: the first step asks for the warden; plain hits do nothing; hits of the partner element clear it
    const solo = startChallenge(def, 1), wants: ChallengeWant[] = [];
    stepChallenge(def, solo, QUIET, wants);
    expect(wants).toEqual([{ kind: 'warden' }]);
    stepChallenge(def, solo, { ...QUIET, auraHits: [{ by: 0, amount: 500, matches: false }] }, wants);
    expect(solo.aura).toBe(def.aura);
    for (let i = 0; i < 4; i++) stepChallenge(def, solo, { ...QUIET, auraHits: [{ by: 0, amount: 30, matches: true }] }, wants);
    expect(solo.phase).toBe('success');
    // two: one of them alone, however hard, does not move it
    const duo = startChallenge(def, 2);
    stepChallenge(def, duo, QUIET, []);
    for (let i = 0; i < 30; i++) stepChallenge(def, duo, { ...QUIET, auraHits: [{ by: 1, amount: 50, matches: true }] }, []);
    expect(duo.aura).toBe(auraFor(def, 2));
    // both inside the window: it goes down; a lone hit after the window has passed does not count
    stepChallenge(def, duo, { ...QUIET, auraHits: [{ by: 0, amount: 10, matches: false }] }, []);
    stepChallenge(def, duo, { ...QUIET, auraHits: [{ by: 1, amount: 50, matches: true }] }, []);
    expect(duo.aura).toBe(auraFor(def, 2) - 50);
    play(def, duo, def.togetherSec + 1, () => ({}));
    stepChallenge(def, duo, { ...QUIET, auraHits: [{ by: 0, amount: 50, matches: true }] }, []);
    expect(duo.aura).toBe(auraFor(def, 2) - 50);
    expect(challengeLine(def, duo)).toContain('HIT IT TOGETHER');
    // failable: out of time, or a player down
    play(def, duo, def.timeLimitSec, () => ({}));
    expect([duo.phase, duo.fail]).toEqual(['failed', 'time']);
    const down = startChallenge(def, 1);
    stepChallenge(def, down, { ...QUIET, anyDown: true }, []);
    expect([down.phase, down.fail]).toEqual(['failed', 'down']);
    // a warden restored the long way clears it too
    const long = startChallenge(def, 1);
    stepChallenge(def, long, QUIET, []);
    stepChallenge(def, long, { ...QUIET, wardenRestored: true }, []);
    expect(long.phase).toBe('success');
  });

  it('a retry is free: a failed challenge goes back to its circle and starts again from nothing', () => {
    for (const def of ROAM_CHALLENGES_DATA) {
      const s = startChallenge(def, 1);
      stepChallenge(def, s, { ...QUIET, distM: ROAM.abandonM + 1 }, []);
      expect(s.phase, def.id).toBe('failed');
      for (let i = 0; i < Math.ceil(ROAM.resultSec / DT) + 1; i++) stepChallenge(def, s, { ...QUIET, inMarker: true }, []);
      expect(s.phase, def.id).not.toBe('failed');
      for (let i = 0; i < Math.ceil(ROAM.startHoldSec / DT) + 2; i++) stepChallenge(def, s, { ...QUIET, inMarker: true }, []);
      expect(s.phase, def.id).toBe('running');
      expect([s.t < 0.1, s.held, s.hits, s.restored, s.pathM, s.fail]).toEqual([true, 0, 0, 0, 0, null]);
    }
  });
});

// ── on the real host, in the test yard ────────────────────────────────────────────────────────────────────────────

const snapshot = (r: ScriptResult) => [...r.sandbox.host.world.actors.values()]
  .map((a) => [a.id, a.state, a.pos.x.toFixed(6), a.pos.y.toFixed(6), a.pos.z.toFixed(6), a.stats.hp.cur.toFixed(6), a.stats.energy.cur.toFixed(6), a.stats.special.toFixed(6)].join(' '))
  .join('\n');

describe('pass 18 switches off: the world exactly as before', () => {
  beforeEach(() => knobs({ 'advRoam.encounters': 0, 'advRoam.challenges': 0 }));
  it('both switches ship 1 (owner 2026-12-30), and with both at 0 nothing is mounted: no listener, no storage read, no line, no mesh', () => {
    expect([ROAM_ENCOUNTERS, ROAM_CHALLENGES]).toEqual([1, 1]);
    const sb = createSandbox({ seed: 7 });
    const touchy: RoamStorage = { getItem() { throw new Error('read'); }, setItem() { throw new Error('written'); } };
    let told = 0;
    const off = roamUi.subscribe(() => { told++; });
    const before = sb.host.world.actors.size;
    expect(mountRoam(sb.host, { worldIds: [sb.spec.id], safe: [], phone: false, storage: touchy })).toBeNull();
    const scene = new Scene(new NullEngine());
    const meshes = scene.meshes.length;
    expect(mountYardRoam(scene, sb.host, sb.spec)).toBeNull();
    expect(scene.meshes.length).toBe(meshes);
    expect((scene.metadata as { felRoam?: unknown } | null)?.felRoam).toBeUndefined();
    for (let i = 0; i < 60 * 40; i++) sb.host.tick();
    expect(sb.host.world.actors.size).toBe(before);
    expect([...sb.host.world.actors.keys()].some((id) => roamKindOf(id))).toBe(false);
    expect(told).toBe(0);
    expect(roamUi.get().line).toBeNull();
    off();
    scene.dispose();
  });

  it('replay: the yard\'s scripted 30 s run (run, grind, fight, cast, fuse) is the same step for step with the mount in the load path', () => {
    const plain = runSandboxScript({ seed: 7, seconds: 30 });
    const withMount = runSandboxScript({ seed: 7, seconds: 30, beforeRun: (sb) => { expect(mountRoam(sb.host, { worldIds: [sb.spec.id], safe: safeSpotsForYard(sb.spec), phone: false, storage: null })).toBeNull(); } });
    expect(snapshot(withMount)).toBe(snapshot(plain));
    expect(withMount.counts).toEqual(plain.counts);
    expect(withMount.reached).toEqual(plain.reached);
  });

  it('the mode reaches this pass only through the two mount lines and the id helper', () => {
    const mode = readFileSync(join(process.cwd(), 'lib/babylon/modes/AdventureMode.ts'), 'utf8');
    const lines = mode.split('\n').filter((l) => /roam\/|mountYardRoam|mountStoryRoam|roamKindOf/.test(l));
    expect(lines.filter((l) => l.startsWith('import'))).toHaveLength(1);
    expect(lines.filter((l) => /mountYardRoam\(|mountStoryRoam\(/.test(l) && !l.startsWith('import'))).toHaveLength(2);
    expect(lines.filter((l) => /\?\? roamKindOf\(a\.id\)/.test(l))).toHaveLength(2);
    expect(lines).toHaveLength(5);
  });
});

/** The yard with roaming mounted (a desktop, this visit's ledger only, day 500). `put` places the party; `safe` also keeps it from being hit. */
function yard(over: Record<string, number> = { 'advRoam.encounters': 1, 'advRoam.challenges': 1 }, o: { storage?: RoamStorage | null; level?: number } = {}) {
  knobs(over);
  const sb = createSandbox({ seed: 11 });
  const host = sb.host;
  const roam = mountRoam(host, { worldIds: [sb.spec.id], safe: safeSpotsForYard(sb.spec), phone: false, storage: o.storage ?? null, day: () => 500, publish: false }) as RoamHandle;
  if (o.level) host.player.stats.level = o.level;
  const put = (x: number, z: number): void => {
    const p = host.player, q = host.partnerActor!;
    p.pos.x = x; p.pos.y = 0; p.pos.z = z; p.vel.x = 0; p.vel.y = 0; p.vel.z = 0;
    q.pos.x = x + 1.2; q.pos.y = 0; q.pos.z = z - 1; q.vel.x = 0; q.vel.y = 0; q.vel.z = 0;
  };
  /** A script that is not a fight: the party placed and untouchable this step (a test's write of the dodge window the fights already have). */
  const safe = (x: number, z: number): void => { put(x, z); host.player.iframeSec = 0.5; host.partnerActor!.iframeSec = 0.5; };
  const run = (sec: number, each?: () => void | boolean): void => { for (let i = 0, n = Math.round(sec / DT); i < n; i++) { host.tick(); if (each?.() === true) return; } };
  const xp = (): number => host.stats.progress(host.playerId)?.xp ?? 0;
  /** The scripted shortcut: a foe's health written to nothing (restored by the test, not by a fight). */
  const restore = (id: string): void => { const a = host.world.actors.get(id); if (a) a.stats.hp.cur = 0; };
  return { sb, host, roam, put, safe, run, xp, restore };
}

describe('pass 18 on the real host: the yard with the switches on', () => {
  it('a group turns up out of sight as real foes that notice nobody; the tell, then the fight; walking away sends them home', () => {
    const y = yard({ 'advRoam.encounters': 1 });
    const { host, roam } = y;
    expect(roam).not.toBeNull();
    const camp = host.world.actors.size;
    y.run(60, () => roam.director.groups().length > 0);
    const g = roam.director.groups()[0];
    expect(g, 'a group within a minute').toBeTruthy();
    expect(host.world.actors.size).toBe(camp + g.members.length);
    expect(inView(host.player.pos, 0, g.anchor, host.world)).toBe(false);
    expect(planar(g.anchor, host.player.pos)).toBeGreaterThanOrEqual(ROAM_SPAWN_MIN_M);
    expect(inSafeSpot(g.anchor, safeSpotsForYard(y.sb.spec))).toBeNull();
    for (const m of g.members) {
      const a = host.world.actors.get(m.id)!;
      expect(a.kind).toBe('monster');
      expect(roamKindOf(m.id)).toBe(m.kind);
      expect(host.inputs.get(m.id)).not.toBe(host.combat.aiInputs.get(m.id));   // calm: its stick is the pass's, not its brain's
    }
    // stand near: the tell first, nobody moves; then they come
    y.put(g.anchor.x, g.anchor.z - 9);
    const at = g.members.map((m) => ({ ...host.world.actors.get(m.id)!.pos }));
    y.run(ROAM.tellSec - 0.4);
    expect(g.state).toBe('tell');
    expect(roam.hud().line).toMatch(/HAVE NOTICED YOU$/);
    g.members.forEach((m, i) => expect(planar(host.world.actors.get(m.id)!.pos, at[i])).toBeLessThan(0.3));
    y.run(0.8);
    expect(g.state).toBe('roused');
    for (const m of g.members) expect(host.inputs.get(m.id)).toBe(host.combat.aiInputs.get(m.id));   // roused: the combat system's own brain
    expect(roam.hud().line).toMatch(/^RESTORE THE GROUP · \d TO CALM$/);
    y.run(2.5);
    const closer = g.members.some((m, i) => planar(host.world.actors.get(m.id)!.pos, host.player.pos) < planar(at[i], host.player.pos) - 1);
    expect(closer, 'a roused foe closes on the player').toBe(true);
    // walk away past the leash: calm, then home
    y.put(g.anchor.x, g.anchor.z - ROAM.leashM - 8);
    y.run(0.2);
    expect(g.state).toBe('returning');
    y.run(ROAM.returnMaxSec + 1);
    expect(g.state).toBe('resting');
    for (const m of g.members.filter((q) => q.kind !== 'flyer')) expect(planar(host.world.actors.get(m.id)!.pos, m.home), m.id).toBeLessThan(4);
    expect(host.errors).toEqual([]);
  });

  it('a restored group pays its XP through the bus, is cleared away, and leaves nothing of itself in the host', () => {
    const y = yard({ 'advRoam.encounters': 1 });
    const { host, roam } = y;
    const bodies = host.world.actors.size, inputs = host.inputs.size;
    y.run(60, () => roam.director.groups().length > 0);
    const g = roam.director.groups()[0];
    y.put(g.anchor.x, g.anchor.z - 9);
    y.run(ROAM.tellSec + 0.5);
    const before = y.xp();
    for (const m of g.members) y.restore(m.id);                              // the scripted shortcut
    y.run(0.2);
    expect(y.xp() - before).toBe(g.def.xp);
    expect(roam.hud().line).toBe(`GROUP RESTORED · +${g.def.xp} XP`);
    y.run(ROAM.clearAwaySec + 0.5);
    expect(host.world.actors.size).toBe(bodies);
    expect(host.inputs.size).toBe(inputs);
    expect([...host.combat.aiInputs.keys()].some((id) => roamKindOf(id))).toBe(false);
    expect(host.errors).toEqual([]);
  });

  it('a real fight: a scripted player with a lock and a light string restores swarmlings by hitting them, and the existing XP and the group reward both arrive', () => {
    const y = yard({ 'advRoam.encounters': 1 });
    const { host, roam } = y;
    const def = encounterById('roam.swarmlings')!;
    y.put(50, 60);
    const g = roam.director.spawnGroup(def, { x: 50, y: 0, z: 66 }, { size: 2, zoneId: 'yard.east' })!;
    let kos = 0, n = 0;
    host.bus.on('ko', (e) => { if (roamKindOf(e.actorId)) kos++; });
    host.setInputSource(host.playerId, (out) => {
      n++;
      const foe = g.members.map((m) => host.world.actors.get(m.id)).find((a) => a && a.stats.hp.cur > 0);
      out.move.x = 0; out.move.y = 0; out.camYaw = 0;
      if (!foe) return;
      const dx = foe.pos.x - host.player.pos.x, dz = foe.pos.z - host.player.pos.z, d = Math.hypot(dx, dz);
      if (d > 1.6) { out.move.x = dx / d; out.move.y = dz / d; }
      if (!host.player.lock && n % 30 === 0) out.lock = true;
      if (d < 2.4 && n % 14 === 0) out.attackLight = true;
    });
    const before = y.xp();
    y.run(40, () => g.state === 'restored');
    expect(kos, 'both swarmlings restored by real hits').toBe(2);
    expect(g.state).toBe('restored');
    expect(y.xp() - before).toBe(2 * XP_MONSTER_KO + def.xp);
    expect(host.errors).toEqual([]);
  });

  it('hold the lantern ring, played: the circle starts it, its groups come through the same budget, the partner counts as the second, and the clear pays once a day', () => {
    const y = yard({ 'advRoam.challenges': 1 }, { level: 8 });
    const { host, roam } = y;
    const def = C('yard.ring');
    if (def.kind !== 'holdRing') throw new Error('kind');
    y.run(1);
    expect(roam.director.groups()).toEqual([]);                              // roaming is off: only the challenge makes foes
    const before = y.xp();
    let maxFoes = 0;
    const hold = () => { y.safe(def.marker.x, def.marker.z); maxFoes = Math.max(maxFoes, roam.director.liveFoes()); };
    y.run(ROAM.startHoldSec + 0.2, hold);
    expect(roam.runner.running()?.id).toBe('yard.ring');
    expect(roam.runner.stateOf('yard.ring')!.players).toBe(2);
    expect(roam.hud().sub).toBe('Your partner counts as the second player.');
    expect(roam.view().ring).toEqual({ x: def.marker.x, z: def.marker.z, r: def.radiusM });
    y.run(def.holdSec + 3, () => { hold(); return roam.runner.stateOf('yard.ring')!.phase !== 'running'; });
    expect([roam.runner.stateOf('yard.ring')!.phase, roam.runner.stateOf('yard.ring')!.fail]).toEqual(['success', null]);
    expect(roam.log.filter((l) => l.startsWith('spawned:'))).toEqual(def.waves.map((w) => `spawned:${w.encounter}`));
    expect(maxFoes).toBeGreaterThan(0);
    expect(maxFoes).toBeLessThanOrEqual(ROAM_MAX_LIVE);
    expect(roam.director.liveFoes()).toBe(0);                                // the rest calm and go when it is cleared
    expect(roam.hud().line).toBe(`HOLD THE LANTERN RING · CLEAR · +${def.xp} XP`);
    const gained = y.xp() - before;
    expect(gained).toBeGreaterThanOrEqual(def.xp);
    // again the same day: playable, and the clear pays nothing more
    y.run(ROAM.resultSec + 0.5, () => y.put(0, 0));
    const again = y.xp();
    y.run(ROAM.startHoldSec + def.holdSec + 4, () => { hold(); return roam.runner.cleared >= 2; });
    expect(roam.runner.cleared).toBe(2);
    expect(roam.hud().sub).toBe('Already cleared today. It pays once a day.');
    y.run(0.5, () => y.put(def.marker.x, def.marker.z));
    // (the foes of a wave the partner restored on the way pay what any restored foe pays; the clear itself paid nothing)
    expect(roam.log.filter((l) => l === 'challenge:ended:yard.ring:clear')).toHaveLength(2);
    expect(y.xp() - again).toBeLessThan(def.xp);
    expect(host.errors).toEqual([]);
  });

  it('restore three groups, played: cleared by restoring each group as it comes, and failed for real by standing still and being hit twice', () => {
    const y = yard({ 'advRoam.challenges': 1 }, { level: 8 });
    const { host, roam } = y;
    const def = C('yard.three');
    if (def.kind !== 'restoreGroups') throw new Error('kind');
    const mx = def.marker.x, mz = def.marker.z;
    y.run(ROAM.startHoldSec + 0.2, () => y.put(mx, mz));
    expect(roam.runner.running()?.id).toBe('yard.three');
    // the script restores each group the moment it is roused (the shortcut), and keeps the party out of reach meanwhile
    y.run(60, () => {
      y.put(mx, mz);
      for (const g of roam.director.groups()) if (g.state === 'roused') for (const m of g.members) y.restore(m.id);
      return roam.runner.stateOf('yard.three')!.phase !== 'running';
    });
    expect(roam.runner.stateOf('yard.three')!.phase).toBe('success');
    expect(roam.log.filter((l) => l.startsWith('restored:'))).toEqual(def.encounters.map((e) => `restored:${e}`));
    // the retry is free; this time the player just stands there
    y.run(ROAM.resultSec + 0.5, () => y.put(0, 0));
    y.run(ROAM.startHoldSec + 0.2, () => y.put(mx, mz));
    expect(roam.runner.running()?.id).toBe('yard.three');
    y.run(90, () => roam.runner.stateOf('yard.three')!.phase !== 'running');
    const s = roam.runner.stateOf('yard.three')!;
    expect([s.phase, s.fail]).toEqual(['failed', 'hits']);
    expect(roam.hud().line).toBe('RESTORE THREE GROUPS · TOO MANY HITS · STEP IN TO TRY AGAIN');
    expect(roam.director.liveFoes()).toBe(0);
    expect(host.errors).toEqual([]);
  });

  it('guide the lantern cart, played: the cart goes only with the player beside it, its groups come on the way, and walking off ends it', () => {
    const y = yard({ 'advRoam.challenges': 1 }, { level: 8 });
    const { roam } = y;
    const def = C('yard.cart');
    if (def.kind !== 'escort') throw new Error('kind');
    y.run(ROAM.startHoldSec + 0.2, () => y.put(def.marker.x, def.marker.z));
    expect(roam.runner.running()?.id).toBe('yard.cart');
    const start = roam.view().cart!;
    expect(planar(start, def.path[0])).toBeLessThan(0.5);
    // walk with it, two metres behind, restoring what comes (the shortcut)
    y.run(120, () => {
      const c = roam.view().cart;
      if (!c) return true;
      y.safe(c.x - 2, c.z);
      for (const g of roam.director.groups()) if (g.state === 'roused') for (const m of g.members) y.restore(m.id);
    });
    expect(roam.runner.stateOf('yard.cart')!.phase).toBe('success');
    expect(roam.log.filter((l) => l.startsWith('spawned:'))).toHaveLength(def.waves.length);
    // again: start it and walk off
    y.run(ROAM.resultSec + 0.5, () => y.put(0, 0));
    y.run(ROAM.startHoldSec + 0.2, () => y.put(def.marker.x, def.marker.z));
    expect(roam.runner.running()?.id).toBe('yard.cart');
    y.run(1, () => y.put(def.marker.x, def.marker.z - ROAM.abandonM - 12));
    expect(roam.runner.stateOf('yard.cart')!.fail).toBe('left');
    expect(roam.view().cart).toBeNull();
  });

  it('break the aura together, played: one warden with its health raised; the partner alone does not move the aura, both of you inside the window do', () => {
    const y = yard({ 'advRoam.challenges': 1 }, { level: 8 });
    const { host, roam } = y;
    const def = C('yard.aura');
    if (def.kind !== 'auraTogether') throw new Error('kind');
    y.run(ROAM.startHoldSec + 0.3, () => y.put(def.marker.x, def.marker.z));
    expect(roam.runner.running()?.id).toBe('yard.aura');
    const g = roam.director.groups()[0];
    expect(g.members).toHaveLength(1);
    const warden = host.world.actors.get(g.members[0].id)!;
    expect(warden.stats.hp.max).toBe(MONSTERS[def.foe].hp * def.hpMult);
    const s = roam.runner.stateOf('yard.aura')!;
    expect(s.aura).toBe(auraFor(def, 2));
    const el = host.partnerDefNow()!.element;
    // hits as the bus carries them (the test sends the damage events; the wiring that reads them is the real one)
    const hit = (sourceId: string, amount: number, element: Element | null) => host.bus.emit('damage', {
      tSec: host.tSec, sourceId, targetId: warden.id, amount, source: 'strike', element, outcome: 'hit', staminaDamage: 0, poiseDamage: 0, staggerSec: 0, launch: false, knockback: null,
    });
    const far = () => y.safe(def.marker.x, def.marker.z - 20);                // out of the warden's reach while the script works
    for (let i = 0; i < 6; i++) { hit(host.partnerId!, 40, el); y.run(0.1, far); }
    expect(s.aura).toBe(auraFor(def, 2));                                    // the partner alone
    hit(host.playerId, 5, null); y.run(0.1, far);                            // the player joins in with a plain hit: it wears nothing itself
    expect(s.aura).toBe(auraFor(def, 2));
    for (let i = 0; i < 8 && s.phase === 'running'; i++) { hit(host.partnerId!, 30, el); hit(host.playerId, 20, el); y.run(0.1, far); }
    expect(s.phase).toBe('success');
    expect(roam.director.liveFoes()).toBe(0);
    expect(host.errors).toEqual([]);
  });

  it('the story map: a group turns up only in Chapter 1\'s last arena, off every spawn point and story fight, and goes the moment a chapter runs', () => {
    knobs({ 'advRoam.encounters': 1 });
    const map = buildStoryMap(storyWorlds(false));
    const host = new AdventureHost({ world: storyWorldSource(map), save: emptyAdventureSave(0), playerSpawn: { pos: { x: 0, y: 0, z: -205 }, yaw: 0 }, seed: 3 });
    host.setInputSource(host.playerId, (out) => { out.camYaw = Math.PI; });   // the camera looks back down the field, away from the arena
    let chapter = false;
    const safe = safeSpotsForStory(map);
    const roam = mountRoam(host, { worldIds: [...map.worlds.keys()], safe, phone: true, storage: null, day: () => 500, blocked: () => chapter, publish: false })!;
    for (let i = 0; i < 60 * 90 && !roam.director.groups().length; i++) host.tick();
    const g = roam.director.groups()[0];
    expect(g, 'a group within 90 s').toBeTruthy();
    expect(g.zoneId).toMatch(/^w1\.arena\./);
    expect(inSafeSpot(g.anchor, safe)).toBeNull();
    expect(g.members.length).toBeLessThanOrEqual(ROAM_MAX_LIVE_PHONE);
    expect(host.world.actors.size).toBe(1 + g.members.length);              // no partner in this save: the player and the group
    for (const m of g.members) expect(host.world.groundY(m.home.x, m.home.z)).toBe(0);
    chapter = true;
    host.tick();
    expect(host.world.actors.size).toBe(1);
    for (let i = 0; i < 60 * 60; i++) host.tick();
    expect(roam.director.spawned).toBe(1);
    expect(host.errors).toEqual([]);
  });

  it('starts are counted: after the day\'s starts the circles rest until tomorrow, and the device remembers', () => {
    const store = memStorage();
    store.setItem(ROAM_STORAGE_KEY, serializeLedger({ day: 500, slots: 0, paid: 0, xp: 0, starts: ROAM.challengeStartsPerDay - 1, cleared: [] }));
    const y = yard({ 'advRoam.challenges': 1 }, { storage: store });
    const { roam } = y;
    const def = C('yard.ring');
    expect(roam.runner.startsLeft()).toBe(1);
    y.run(ROAM.startHoldSec + 0.2, () => y.put(def.marker.x, def.marker.z));
    expect(roam.runner.started).toBe(1);
    expect(parseLedger(store.getItem(ROAM_STORAGE_KEY), 500).starts).toBe(ROAM.challengeStartsPerDay);
    y.run(1, () => y.put(def.marker.x, def.marker.z - ROAM.abandonM - 12));  // walk off: ended
    y.run(ROAM.resultSec + 0.5);
    y.run(ROAM.startHoldSec + 2, () => y.put(def.marker.x, def.marker.z));
    expect(roam.runner.started).toBe(1);
    expect(roam.hud().line).toBe('THE LANTERNS ARE RESTING');
  });

  it('the view: one thin ring a circle, a ring and a cart that show only while their challenge runs; nothing pickable; disposed clean', () => {
    const y = yard({ 'advRoam.challenges': 1 });
    const scene = new Scene(new NullEngine());
    const view = buildRoamView(scene, y.roam.view);
    const circles = challengesOf([YARD_WORLD]).length;
    expect(view.meshes()).toHaveLength(circles + 2);
    expect(view.meshes().every((m) => !m.isPickable)).toBe(true);
    view.sync();
    expect(view.meshes().slice(circles).map((m) => m.isEnabled())).toEqual([false, false]);
    const def = C('yard.ring');
    y.run(ROAM.startHoldSec + 0.2, () => y.put(def.marker.x, def.marker.z));
    view.sync();
    expect(view.meshes()[circles].isEnabled()).toBe(true);
    view.dispose();
    expect(scene.meshes).toHaveLength(0);
    expect(scene.materials.filter((m) => m.name.startsWith('roam_'))).toEqual([]);
    scene.dispose();
  });
});

// ── words and the HUD line ────────────────────────────────────────────────────────────────────────────────────────

describe('pass 18 words: restore, calm, clear', () => {
  const dir = join(process.cwd(), 'lib/babylon/adventure/roam');
  const files = [...readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts')).map((f) => join(dir, f)), join(process.cwd(), 'components/adventure/RoamHud.tsx')];

  it('clean combat (#66): no file of the pass uses a word the fight rule bans', () => {
    expect(files.length).toBeGreaterThanOrEqual(12);
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/blood|gore|gory|wound|bleed|corpse|gun\b|bullet|severed|dismember/i);
  });

  it('everything a player can read is kid-safe: no word for ending or harming anyone, in any name, line or brief', () => {
    const said: string[] = [
      ...ROAM_ENCOUNTERS_DATA.map((e) => e.label),
      ...ROAM_CHALLENGES_DATA.flatMap((c) => [c.title, c.brief]),
      ...Object.values(FAIL_WORDS),
    ];
    for (const def of ROAM_CHALLENGES_DATA) {
      for (const phase of ['arming', 'running', 'success', 'failed'] as const) for (const fail of [null, ...Object.keys(FAIL_WORDS)] as (keyof typeof FAIL_WORDS | null)[]) {
        const line = challengeLine(def, { ...startChallenge(def, 2), phase, fail });
        if (line) said.push(line);
      }
    }
    // the lines the mount and the runner write, read from their source
    for (const f of ['mount.ts', 'challengeRunner.ts']) for (const m of readFileSync(join(dir, f), 'utf8').matchAll(/(?:line|sub): [`']([^`']+)[`']|say\([`']([^`']+)[`'], (?:'([^']+)'|null)/g)) said.push(...[m[1], m[2], m[3]].filter(Boolean));
    expect(said.length).toBeGreaterThan(40);
    expect(said.some((l) => /RESTORE/i.test(l)) && said.some((l) => /CALM/i.test(l)) && said.some((l) => /CLEAR/i.test(l))).toBe(true);
    for (const l of said) expect(l, l).not.toMatch(/\b(kill|kills|killed|dead|die|dies|died|death|destroy|slay|hurt|defeat|defeated|beat|beaten|enemy|enemies|attack|fight|slain|murder|punish|lose|lost|loser|fail|failed)\b/i);
  });

  it('the HUD line: nothing while the store is empty, the line, the bar and the small line when it is not', () => {
    expect(renderToStaticMarkup(createElement(RoamLine, { hud: roamUi.get() }))).toBe('');
    const html = renderToStaticMarkup(createElement(RoamLine, { hud: { line: 'HOLD THE LANTERN RING · 12 / 60 S', sub: 'Your partner counts as the second player.', bar01: 0.2, tone: 'info' } }));
    expect(html).toContain('data-testid="roam-line"');
    expect(html).toContain('HOLD THE LANTERN RING · 12 / 60 S');
    expect(html).toContain('width:20%');
    expect(html).toContain('Your partner counts as the second player.');
    expect(html).toContain('text-[12px]');                                   // nothing under the 12 px floor
    let told = 0;
    const off = roamUi.subscribe(() => { told++; });
    roamUi.set({ line: 'GROUP RESTORED', sub: null, bar01: null, tone: 'good' });
    expect([told, roamUi.get().line]).toEqual([1, 'GROUP RESTORED']);
    off();
  });

  it('with a switch on, the mount publishes the line to the page a few times a second and takes it back when it lets go', () => {
    knobs({ 'advRoam.challenges': 1 });
    const sb = createSandbox({ seed: 11 });
    const roam = mountRoam(sb.host, { worldIds: [sb.spec.id], safe: safeSpotsForYard(sb.spec), phone: false, storage: null, day: () => 500 })!;
    const def = C('yard.ring');
    for (let i = 0; i < 40; i++) { sb.host.player.pos.x = def.marker.x; sb.host.player.pos.z = def.marker.z; sb.host.tick(); }
    expect(roamUi.get().line).toBe('HOLD THE LANTERN RING · STAY IN THE CIRCLE TO BEGIN');
    expect(roamUi.get().sub).toBe(def.brief);
    roam.dispose();
    expect(roamUi.get().line).toBeNull();
  });
});
