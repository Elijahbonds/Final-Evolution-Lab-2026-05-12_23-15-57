// THE WORLD FRAMEWORK AND ITS PROVING WORLD (quality pass 26, audit Phase 15 last pass; docs/WORLDS-AND-PLANETS.md). The switch is
// `worlds.proving`, which ships 0. This file holds:
//   - the switch: 0 as shipped, and at 0 the story's worlds, the hub's gates and the map are the ones they were (the hook returns the
//     very array it is given);
//   - the lint: the proving world passes it on both maps (with and without Stormside Courts), and each rule is shown to bite by
//     breaking a copy; a world that is on but fails the lint is NOT listed;
//   - the other passes' shapes: pass 18's own place rules accept the world's roaming zone, and pass 24's side-story lint accepts a
//     story that starts at the world's anchor;
//   - a scripted player: through the hub's gate, along the world's walk line, into the gate home, with the save as it was;
//   - the bounds: the same player pushed at each of the four sides, jumping and dashing, stays inside;
//   - old saves: a real finished Chapter 1, a real mid Chapter 1, a real mid Chapter 2 and a finished story load and
//     start unchanged with the switch off AND on;
//   - the phone budget: the counted numbers, the row they sit in, and what the count leaves out.
// Nothing here says the world looks like anything: it is a stand-in made of boxes and nobody has seen it. These are the sim's facts.
import { describe, expect, it, vi } from 'vitest';

const knob = vi.hoisted(() => ({ v: new Map<string, number>() }));
vi.mock('@/lib/feel-panel/feel', async (orig) => ({ ...(await orig<Record<string, unknown>>()), feel: (id: string, def: number) => knob.v.get(id) ?? def }));

import budgetJson from '@/lib/babylon/config/mobileBudget.json';
import type { AdventureSave } from '../contracts';
import { createInputMapper } from '../host/inputMap';
import { STARTER_SPELLS } from '../magic/spells';
import { DEFAULT_MOVEMENT } from '../movement/params';
import { encounterById, validateRoamData } from '../roam/data';
import { inSafeSpot, pickPlace, safeSpotsForStory, standable } from '../roam/place';
import { ROAM } from '../roam/switches';
import { loadAdventureSave, storeAdventureSave, type SaveStorage } from '../save';
import { PARTNER_BOLT } from '../story/chapter';
import { ALL_CHAPTER_FILES, STORY_INDEX, STORY_INDEX_CH3 } from '../story/data';
import { resolveExtra } from '../story/extraEncounters';
import { chapterDoneFlag, FLAG_FLIGHT_UNLOCKED, FLAG_FUSION_UNLOCKED } from '../story/flags';
import { HubGates } from '../story/gates';
import { runPlaythrough } from '../story/playthrough';
import { storyProgress } from '../story/progress';
import { StorySession } from '../story/session';
import { SIDE_STORIES, sideStoryById } from '../story/sideData';
import { flagsWritten, validateSideStory, type SideContext } from '../story/sideStories';
import { STORY_BESTIARY, STORY_BOSSES } from '../world/ch1/bestiary';
import { buildWorld1 } from '../world/ch1/world1';
import { dressPlan } from '../world/dress';
import { buildHub, HUB_ID } from '../world/hub/hub';
import { clearBetween, groundYOf } from '../world/pieces';
import type { StoryWorldSpec } from '../world/story/spec';
import { buildStoryMap, gatesOf, storyWorlds, storyWorldSource, validateStoryMap, worldAt, type StoryMap } from '../world/story/storyMap';
import { BOX_TRIANGLES, GATE_TRIANGLES, countWorldView, rowHeadroom } from './budget';
import { WorldKeeper, worldKeeperFor } from './keeper';
import { PROVING_ID, PROVING_NAME, PROVING_WORLD } from './proving';
import { WORLD_REGISTRY, listWorlds, registeredAnchors, registeredKeeps, registeredMood, registeredRoamZones, switchedOn, withRegisteredWorlds, type WorldEntry } from './registry';
import { compileWorld, groundPieces, rimPieces, type WorldSpec } from './spec';
import { WORLDS_PROVING, WORLD_LINT, provingOn } from './switches';
import { flood, validateWorld, walkSamples } from './validate';

const KNOB = 'worlds.proving';
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const withKnob = <T,>(fn: () => T): T => { knob.v.set(KNOB, 1); try { return fn(); } finally { knob.v.delete(KNOB); } };
const memory = (): SaveStorage & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); } };
};
const DEVICE = { device: true, server: false } as unknown as Parameters<typeof storeAdventureSave>[1]['policy'];
const BASE = (): StoryWorldSpec[] => [buildHub(), buildWorld1()];
const lint = (spec: WorldSpec, base: StoryWorldSpec[] = BASE()): string[] => validateWorld(spec, { base, hubId: HUB_ID });
/** A copy of the proving world to break (the spec is plain data, so a JSON copy is a whole copy). */
const broken = (edit: (s: WorldSpec) => void): WorldSpec => { const s = clone(PROVING_WORLD); edit(s); return s; };
const compiled = compileWorld(PROVING_WORLD);

// Chapter 1 as it ships, played once: its saves are this file's fixtures (a real mid-chapter save, the real finished one).
const ch1Run = runPlaythrough({ seed: 7 });
const ch1Done = clone(ch1Run.saves.at(-1)!.save);
const ch1Mid = clone(ch1Run.saves.find((x) => x.reason === 'checkpoint' && x.save.story.beatId === 'b08-camp1')?.save
  ?? ch1Run.saves[Math.floor(ch1Run.saves.length / 2)].save);
// free roam in the story as it ships comes after Chapter 2 (story.ch2 1 since 2026-12-25), so the free-roam player is one who finished
// both chapters: a real run on from the finished Chapter 1, and its save halfway through Chapter 2.
const ch2Play = runPlaythrough({ save: clone(ch1Done), seed: 7, maxSec: 600 });
const bothDone = clone(ch2Play.saves.at(-1)!.save);
const midCh2 = clone(ch2Play.saves.find((x) => x.save.story.beatId === 'b12-balance')!.save);
/** The same finished player, home: the page puts the party at a save's checkpoint. */
const bothDoneHome = clone(bothDone);
bothDoneHome.story.checkpoint = { worldId: 'hub', spawnId: 'hub.home' };

describe('pass 26: the switch as it ships', () => {
  it('worlds.proving is 0, nothing is listed, and the hook hands back the very array it was given', () => {
    expect(WORLDS_PROVING).toBe(0);
    expect(provingOn()).toBe(false);
    expect(switchedOn()).toEqual([]);
    const base = BASE();
    expect(withRegisteredWorlds(base)).toBe(base);
    expect(listWorlds(base)).toEqual({ listed: [], problems: [], worlds: base });
    expect(registeredMood(PROVING_ID)).toBeNull();
    expect(registeredRoamZones([HUB_ID, 'w1', PROVING_ID])).toEqual([]);
    expect(registeredAnchors([HUB_ID, 'w1', PROVING_ID])).toEqual([]);
    expect(registeredKeeps([HUB_ID, 'w1', PROVING_ID])).toEqual([]);
    expect(worldKeeperFor([HUB_ID, 'w1', PROVING_ID])).toBeNull();
  });

  it('at 0 the story has the worlds, the gates and the map it always had', () => {
    expect(storyWorlds(false)).toEqual(BASE());
    expect(storyWorlds(true).map((w) => w.id)).toEqual(['hub', 'w1', 'w2']);
    const map = buildStoryMap(), plain = buildStoryMap(BASE());
    // the shipped map has Stormside Courts (story.ch2 1 since 2026-12-25); with that switch off it is the two worlds of before
    expect([...map.worlds.keys()]).toEqual(['hub', 'w1', 'w2']);
    expect(map.pieces).toEqual(buildStoryMap(storyWorlds(true)).pieces);
    knob.v.set('story.ch2', 0);
    try {
      const alone = buildStoryMap();
      expect([...alone.worlds.keys()]).toEqual(['hub', 'w1']);
      expect(alone.bounds).toEqual(plain.bounds);
      expect(alone.pieces).toEqual(plain.pieces);
      expect(gatesOf(alone).map((g) => g.gate.id)).toEqual(['gate.w1', 'gate.w2', 'gate.w3']);
    } finally { knob.v.delete('story.ch2'); }
    expect(gatesOf(map).map((g) => g.gate.id)).toEqual(['gate.w1', 'gate.w2', 'gate.w3', 'gate.w2.park', 'gate.w2.district']);
    const s = new StorySession({ save: clone(ch1Done), seed: 3 });
    expect([...s.map.worlds.keys()]).toEqual(['hub', 'w1', 'w2']);
    expect(s.gates.spec('gate.pw')).toBeNull();
    s.dispose();
  });

  it('at 0, a player in free roam who stands where the gate would be goes nowhere', () => {
    const s = new StorySession({ save: clone(bothDoneHome), seed: 3 });
    expect(s.start()).toBe('free');
    const before = clone(s.save.story);
    walkTo(s, [compiled.hubGate.pos], 20);
    expect(Math.hypot(s.host.player.pos.x - compiled.hubGate.pos.x, s.host.player.pos.z - compiled.hubGate.pos.z)).toBeLessThan(1.5);
    for (let i = 0; i < 180; i++) s.tick();
    expect(s.runtime.warps).toBe(0);
    expect(worldAt(s.map, s.host.player.pos)).toBe('hub');
    expect(s.save.story).toEqual(before);
    s.dispose();
  });
});

describe('pass 26: a world as data', () => {
  it('the lint\'s numbers stand on the movement they guard against', () => {
    expect(WORLD_LINT.stepUpM).toBe(DEFAULT_MOVEMENT.ground.stepUp);
    expect(PROVING_WORLD.rim.heightM).toBeGreaterThan(WORLD_LINT.stepUpM);
    // a kept body is let go only when it was MOVED: no step of a run, a fall or a dash covers keepSnapM
    const fastest = Math.max(DEFAULT_MOVEMENT.ground.maxSpeed, DEFAULT_MOVEMENT.air.airDashSpeed, DEFAULT_MOVEMENT.air.maxFall);
    expect(fastest / 60).toBeLessThan(WORLD_LINT.keepSnapM / 3);
    // the kept ground is the footprint less the rim and half a body
    expect(compiled.keep).toEqual({ worldId: 'pw', minX: 104.4, maxX: 195.6, minZ: -29.6, maxZ: 29.6 });
  });

  it('compiling moves the world to its place on the map and keeps the spec itself untouched', () => {
    const before = clone(PROVING_WORLD);
    const c = compileWorld(PROVING_WORLD);
    expect(PROVING_WORLD).toEqual(before);
    expect(c.world.area).toEqual({ minX: 102, maxX: 198, minZ: -32, maxZ: 32 });
    expect(c.world.spawns['pw.arrive'].pos).toEqual({ x: 112, y: 0, z: 0 });
    expect(Object.keys(c.world.spawns).sort()).toEqual(['pw.anchor.field', 'pw.anchor.terrace', 'pw.arrive']);
    expect(c.world.gates).toEqual([{ id: 'gate.pw.home', label: '[PLACEHOLDER] Back to the hub', pos: { x: 112, y: 0, z: -20 }, radius: 2.6, to: { worldId: 'hub', spawnId: 'hub.landing' } }]);
    expect(c.hubGate).toEqual({ id: 'gate.pw', label: PROVING_NAME, pos: { x: -22, y: 0, z: -20 }, radius: 2.6, to: { worldId: 'pw', spawnId: 'pw.arrive' } });
    expect(c.zones.map((z) => [z.id, z.worldId, z.minX, z.maxX])).toEqual([['pw.zone.east', 'pw', 178, 194]]);
    expect(c.world.encounters).toEqual([]);
    expect(c.world.title.startsWith('[PLACEHOLDER]')).toBe(true);
  });

  it('a heightfield ground becomes pieces: a flat at the base height, a block above it', () => {
    const p = groundPieces({ id: 'g', size: { halfX: 2, halfZ: 1 }, ground: { kind: 'grid', cellM: 2, baseY: 0, heights: [[0, 1.5]] } });
    expect(p).toEqual([
      { id: 'g.cell.0.0', kind: 'flat', minX: -2, maxX: 0, minZ: -1, maxZ: 1, y: 0 },
      { id: 'g.cell.0.1', kind: 'block', minX: 0, maxX: 2, minZ: -1, maxZ: 1, y0: 0, top: 1.5 },
    ]);
    expect(groundYOf(p, -1, 0)).toBe(0);
    expect(groundYOf(p, 1, 0)).toBe(1.5);
    expect(rimPieces({ id: 'g', size: { halfX: 2, halfZ: 1 }, rim: { thickM: 0, heightM: 4, baseY: 0 } })).toEqual([]);
    expect(rimPieces(PROVING_WORLD).map((x) => x.id)).toEqual(['pw.rim.w', 'pw.rim.e', 'pw.rim.s', 'pw.rim.n']);
  });

  it('the proving world passes the lint on both maps, and joins a map that the story\'s own lint accepts', () => {
    expect(lint(PROVING_WORLD)).toEqual([]);
    expect(lint(PROVING_WORLD, [buildHub({ ch2: true }), buildWorld1(), ...storyWorlds(true).slice(2)])).toEqual([]);
    for (const ch2 of [false, true]) {
      const worlds = withKnob(() => storyWorlds(ch2));
      expect(worlds.map((w) => w.id)).toEqual(ch2 ? ['hub', 'w1', 'w2', 'pw'] : ['hub', 'w1', 'pw']);
      const map = buildStoryMap(worlds);
      expect(validateStoryMap(map)).toEqual([]);
      expect(gatesOf(map).map((g) => g.gate.id)).toEqual(ch2 ? ['gate.w1', 'gate.w2', 'gate.w3', 'gate.pw', 'gate.w2.park', 'gate.w2.district', 'gate.pw.home'] : ['gate.w1', 'gate.w2', 'gate.w3', 'gate.pw', 'gate.pw.home']);
      // the hub's own three gates are the objects they were: the new gate is added to a copy of the hub
      const hub = map.worlds.get('hub')!;
      expect(hub.gates.slice(0, 3)).toEqual(buildHub({ ch2 }).gates);
      // the gate is open from the start in free roam, and leads to the arrival
      const g = new HubGates(map).stateOf('gate.pw', { flight: false, reached: () => false });
      expect(g).toEqual({ open: true, shut: null });
    }
  });

  it('on foot the world is closed: the ground walked to from the arrival never touches the edge', () => {
    const w = compiled.world, at = w.spawns['pw.arrive'].pos;
    const walk = flood(w.pieces, w.area, at, WORLD_LINT.stepUpM);
    expect(walk.holes).toBe(0);
    expect([walk.touchesEdge, walk.bordersHole]).toEqual([false, false]);
    // 96 × 64 cells; the rim takes the outer two rings, and the two cover blocks cannot be walked onto
    expect(walk.reached).toBe(92 * 60 - 2 * 12);
    // with no limit on a step (a body in the air lands on whatever is under it) the rim's top is reached: boxes do not close a world
    expect(flood(w.pieces, w.area, at, Infinity).touchesEdge).toBe(true);
    expect(walk.has({ x: 152, z: 0 })).toBe(true);    // the terrace, by its ramp
    expect(walk.has({ x: 125.5, z: 16 })).toBe(false);   // on top of a cover block
    expect(walk.has({ x: 102.5, z: 0 })).toBe(false);    // on top of the rim
  });

  const bites: [string, (s: WorldSpec) => void, RegExp][] = [
    ['a name an agent made up', (s) => { s.name = 'Starfall Reach'; }, /name must stay \[PLACEHOLDER\]/],
    ['a stand-in that does not say so', (s) => { s.name = '[PLACEHOLDER] A new world'; }, /a stand-in must say so/],
    ['a gate label an agent made up', (s) => { s.gates[0].label = 'Way Home'; }, /label must stay \[PLACEHOLDER\]/],
    ['unfinished art with nothing owed', (s) => { s.art.needs = []; }, /must list what it still needs/],
    ['an upper-case id', (s) => { s.id = 'PW'; }, /lower-case/],
    ['an id already on the map', (s) => { s.id = 'w1'; }, /already on the map/],
    ['a spawn id outside its world', (s) => { s.spawns = { arrive: s.spawns['pw.arrive'] }; s.arrive = 'arrive'; }, /must start with pw\./],
    ['a footprint on top of the hub', (s) => { s.place = { x: 0, z: 0 }; }, /within 16 m of hub/],
    ['a footprint 10 m from the hub', (s) => { s.place = { x: 36 + 10 + 48, z: 0 }; }, /within 16 m of hub/],
    ['a solid past the edge', (s) => { s.solids[0].maxX = 60; }, /leaves its footprint/],
    ['no arrival spawn', (s) => { s.arrive = 'pw.nowhere'; }, /no arrival spawn/],
    ['a spawn in the air', (s) => { s.spawns['pw.arrive'].pos.y = 2; }, /stands at y 2 but the ground is 0/],
    ['an anchor under its terrace', (s) => { s.anchors[0].pos.y = 0; }, /stands at y 0 but the ground is 1\.5/],
    ['no gate back', (s) => { s.gates = []; }, /no gate back to the hub/],
    ['a gate to a spawn the hub lacks', (s) => { s.gates[0].toHubSpawn = 'hub.nowhere'; }, /a spawn the hub does not have/],
    ['a gate on the arrival spawn', (s) => { s.gates[0].pos = { x: -38, y: 0, z: 1 }; }, /stands inside gate/],
    ['a hub gate on the hub\'s landing', (s) => { s.hubGate.pos = { x: 0, y: 0, z: -22 }; }, /hub's spawn hub\.landing stands inside/],
    ['a hub gate on top of the first gate', (s) => { s.hubGate.pos = { x: -22, y: 0, z: 4 }; }, /overlaps the hub's gate gate\.w1/],
    ['a hub gate off the hub', (s) => { s.hubGate.pos = { x: 60, y: 0, z: 0 }; }, /outside the hub/],
    ['a hub gate up on the flight-only level', (s) => { s.hubGate.pos = { x: 0, y: 8, z: 26 }; }, /cannot be walked to from the hub's home/],
    ['no rim', (s) => { s.rim.thickM = 0; }, /bounds are open: it has no rim/],
    ['a rim a walk climbs', (s) => { s.rim.heightM = 0.4; }, /bounds are open: the ground that can be walked to touches the edge/],
    ['a ramp up onto the rim', (s) => { s.solids.push({ id: 'pw.slip', kind: 'ramp', minX: 30, maxX: 46, minZ: -4, maxZ: 4, axis: 'x', y0: 0, y1: 4 }); }, /bounds are open: the ground that can be walked to touches the edge/],
    ['a spawn in the rim\'s shadow, outside the kept ground', (s) => { s.anchors[1].pos = { x: 45.8, y: 0, z: 22 }; }, /outside the ground the party is kept on/],
    ['a hole in the floor', (s) => { if (s.ground.kind === 'pieces') s.ground.pieces[0].maxX = 20; }, /ground has holes/],
    ['a gate walled off', (s) => { s.solids.push({ id: 'pw.box', kind: 'block', minX: -46, maxX: -30, minZ: -12, maxZ: -10, y0: 0, top: 2 }, { id: 'pw.box2', kind: 'block', minX: -31, maxX: -30, minZ: -30, maxZ: -10, y0: 0, top: 2 }); }, /gate gate\.pw\.home cannot be walked to/],
    ['no walk line', (s) => { s.walkLines = []; }, /no walk line/],
    ['a walk line through a cover block', (s) => { s.walkLines[0].points.splice(1, 0, { x: -24, y: 0, z: 16 }); }, /meets a step it cannot climb/],
    ['a walk line that starts somewhere else', (s) => { s.walkLines[0].points.shift(); }, /must start at the arrival spawn/],
    ['a walk line that does not come home', (s) => { s.walkLines[0].points.pop(); }, /no walk line ends inside a gate back/],
    ['a zone beside the arrival', (s) => { s.zones[0] = { ...s.zones[0], minX: -36, maxX: -28, minZ: 6, maxZ: 20 }; }, /within 16 m of spawn pw\.arrive/],
    ['a zone beside the gate home', (s) => { s.zones[0] = { ...s.zones[0], minX: -30, maxX: -22, minZ: -28, maxZ: -20 }; }, /within 16\.6 m of gate gate\.pw\.home/],
    ['a zone over the terrace', (s) => { s.zones[0] = { ...s.zones[0], minX: 4, maxX: 44 }; }, /not level ground/],
    ['a zone too small to stand a group in', (s) => { s.zones[0] = { ...s.zones[0], maxX: 32 }; }, /too small/],
    ['a zone past the edge', (s) => { s.zones[0] = { ...s.zones[0], maxX: 50 }; }, /outside its world/],
    ['a zone with a group nobody defined', (s) => { s.zones[0].encounters = ['roam.dragons']; }, /unknown group roam\.dragons/],
    ['a zone a level 1 player meets nothing in', (s) => { s.zones[0].encounters = ['roam.skitters']; }, /nothing for a level 1 player/],
    ['an anchor that reaches into the gate home', (s) => { s.anchors[1].pos = { x: -34, y: 0, z: -20 }; }, /reaches into gate/],
    ['a kill height above the floor', (s) => { s.killY = -2; }, /kill height/],
    ['no budget row', (s) => { s.budget.row = ''; }, /names no phone budget row/],
    ['a budget that is not what the code draws', (s) => { s.budget.counted.draws = 3; }, /its drawing code makes 4, 4, 2412/],
  ];
  it.each(bites)('the lint bites: %s', (_n, edit, want) => {
    const errs = lint(broken(edit));
    expect(errs.join('\n')).toMatch(want);
  });

  it('a world that is on but fails the lint is not listed: the map stays the one it was, and the problems are told', () => {
    const open: WorldEntry = { spec: broken((s) => { s.rim.thickM = 0; }), on: () => true };
    const base = BASE();
    const r = listWorlds(base, [open]);
    expect(r.listed).toEqual([]);
    expect(r.problems.join('\n')).toMatch(/bounds are open/);
    expect(registeredKeeps(['pw'], [open])).toHaveLength(1);   // asked by id it would answer, so callers pass the MAP's ids (the map has no pw)
    expect(withRegisteredWorlds(base, [open])).toBe(base);
    // two worlds on the same ground: the first is listed, the second is refused against the map WITH the first on it
    const twin: WorldEntry = { spec: broken((s) => { s.id = 'pw2'; s.spawns = { 'pw2.arrive': s.spawns['pw.arrive'] }; s.arrive = 'pw2.arrive'; }), on: () => true };
    const two = listWorlds(base, [{ spec: PROVING_WORLD, on: () => true }, twin]);
    expect(two.listed.map((c) => c.spec.id)).toEqual(['pw']);
    expect(two.problems.join('\n')).toMatch(/pw2: its footprint is within 16 m of pw/);
    expect(WORLD_REGISTRY.map((e) => e.spec.id)).toEqual(['pw']);
  });
});

describe('pass 26: the world\'s zones and anchors, in the other passes\' own terms', () => {
  it('pass 18: roaming\'s place rules accept the zone, and never pick a place on safe ground', () => {
    expect(validateRoamData()).toEqual([]);
    const map = withKnob(() => buildStoryMap());
    const zones = withKnob(() => registeredRoamZones([...map.worlds.keys()]));
    expect(zones.map((z) => z.id)).toEqual(['pw.zone.east']);
    const zone = zones[0], src = storyWorldSource(map), safe = safeSpotsForStory(map);
    for (const e of zone.encounters) expect(encounterById(e), e).not.toBeNull();
    // every 2 m of the zone can be stood on by roaming's own test, and none of it is safe ground
    let all = 0, open = 0;
    for (let x = zone.minX + 1; x <= zone.maxX - 1; x += 2) for (let z = zone.minZ + 1; z <= zone.maxZ - 1; z += 2) { all++; if (standable(zone, x, z, src, safe)) open++; }
    expect(all).toBeGreaterThan(100);
    expect(open).toBe(all);
    // a group can be placed there while the player stands at the arrival looking the other way
    let seed = 11;
    const rng = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
    const player = map.worlds.get('pw')!.spawns['pw.arrive'].pos;
    const at = pickPlace(zone, { rng, player, camYaw: -Math.PI / 2, minM: ROAM.safeSpawnM, maxM: 200, safe, world: src });
    expect(at).not.toBeNull();
    expect(inSafeSpot(at!, safe)).toBeNull();
    expect(at!.x).toBeGreaterThanOrEqual(zone.minX);
    expect(Math.hypot(at!.x - player.x, at!.z - player.z)).toBeGreaterThan(40);   // advRoam.spawnMinM's default
    expect(clearBetween(map.pieces, { x: at!.x, y: 1, z: at!.z }, { x: at!.x + 1, y: 1, z: at!.z })).toBe(true);
  });

  it('pass 24: a side story may start at the world\'s anchor and place foes round it', () => {
    const map = withKnob(() => buildStoryMap());
    const anchors = withKnob(() => registeredAnchors([...map.worlds.keys()]));
    expect(anchors.map((a) => [a.id, a.worldId, a.use])).toEqual([['pw.anchor.terrace', 'pw', 'side-story'], ['pw.anchor.field', 'pw', 'side-story']]);
    const known = new Set<string>([FLAG_FUSION_UNLOCKED, FLAG_FLIGHT_UNLOCKED]);
    for (const c of Object.values(ALL_CHAPTER_FILES)) { known.add(chapterDoneFlag(c.id)); for (const k of flagsWritten(c.beats)) known.add(k); }
    const ctx: SideContext = {
      cast: new Set(Object.keys(STORY_INDEX.cast)),
      worlds: new Map([...map.worlds.values()].map((w) => [w.id, {
        spawns: new Set(Object.keys(w.spawns)), encounters: new Set(w.encounters.map((e) => e.id)), gates: new Set(w.gates.map((g) => g.id)),
        callers: new Set((w.callers ?? []).map((c) => c.id)),
      }])),
      manuscript: null,
      spells: new Set([...STARTER_SPELLS.map((s) => s.id), PARTNER_BOLT]),
      chapters: new Set(STORY_INDEX_CH3.chapters.map((c) => c.id)),
      sideIds: new Set(SIDE_STORIES.map((s) => s.id)),
      foes: new Set(Object.keys(STORY_BESTIARY)),
      bosses: new Set(Object.keys(STORY_BOSSES)),
      knownFlags: known,
    };
    const mentor = sideStoryById('side.mentor.lamplight')!;
    const asIs = validateSideStory(mentor, ctx);
    // the same draft, picked up at the proving world's anchor instead: no new complaint
    const moved = { ...clone(mentor), start: { worldId: 'pw', spawnId: 'pw.anchor.field', radiusM: anchors[1].radiusM } };
    expect(validateSideStory(moved, ctx)).toEqual(asIs);
    // and a start at a spawn the world does not have IS a complaint, so the check above reads the map
    expect(validateSideStory({ ...moved, start: { ...moved.start, spawnId: 'pw.anchor.nowhere' } }, ctx).length).toBeGreaterThan(asIs.length);
    // an add-on's foes placed round the anchor land on the terrace's own ground
    const enc = resolveExtra({ id: 'x', worldId: 'pw', at: 'pw.anchor.terrace', foes: [{ id: 'x.1', def: 'swarm', dx: 2, dz: 3 }] }, map.worlds.get('pw')!)!;
    expect(enc.monsters[0].pos).toEqual({ x: 154, y: 1.5, z: 3 });
    expect(groundYOf(map.pieces, 154, 3)).toBe(1.5);
  });
});

// ── the scripted player ─────────────────────────────────────────────────────────────────────────────────────────────

type P = { x: number; z: number };
/** Steer the left stick at each point in turn (the camera looks along +z, so stick y −1 is +z and stick x is +x). */
function walkTo(s: StorySession, points: readonly P[], maxSec: number, o: { each?: (s: StorySession) => void; stop?: (s: StorySession) => boolean; reach?: number } = {}): { ticks: number; reached: number } {
  const mapper = createInputMapper();
  s.host.setInputSource(s.host.playerId, (out) => mapper.fill(out, { camYaw: 0, state: s.host.player.state }));
  let k = 0, ticks = 0;
  for (; ticks < maxSec * 60 && k < points.length && !o.stop?.(s); ticks++) {
    const p = s.host.player.pos, t = points[k], dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz);
    if (d < (o.reach ?? 0.8)) { k++; continue; }
    // ease off close to the point so a run does not overshoot it
    const m = Math.min(1, Math.max(0.35, d / 6));
    mapper.onInput({ t: 'stick', side: 'L', x: (dx / d) * m, y: (-dz / d) * m });
    s.tick();
    o.each?.(s);
  }
  mapper.onInput({ t: 'stick', side: 'L', x: 0, y: 0 });
  return { ticks, reached: k };
}
const finite = (s: StorySession): boolean => {
  for (const a of s.host.world.actors.values()) if (![a.pos.x, a.pos.y, a.pos.z, a.vel.x, a.vel.y, a.vel.z].every(Number.isFinite)) return false;
  return true;
};
const inArea = (p: P, a: StoryWorldSpec['area']): boolean => p.x >= a.minX && p.x <= a.maxX && p.z >= a.minZ && p.z <= a.maxZ;

describe('pass 26: the scripted player, worlds.proving on', () => {
  it('walks into the hub\'s gate, arrives, walks the walk line, cannot have left the world, and comes home with the save as it was', () => {
    withKnob(() => {
      const s = new StorySession({ save: clone(bothDoneHome), seed: 3 });
      expect(s.start()).toBe('free');
      expect(s.gates.spec('gate.pw')).not.toBeNull();
      const map: StoryMap = s.map, pw = map.worlds.get('pw')!;
      const before = { story: clone(s.save.story), progress: storyProgress(s.save), saved: clone(s.progressSave()) };
      expect(worldAt(map, s.host.player.pos)).toBe('hub');

      // 1. the hub: from where the save puts the party to the gate
      const toGate = walkTo(s, [compiled.hubGate.pos], 30, { stop: (x) => x.runtime.warps > 0 });
      expect(s.runtime.warps, `walked ${toGate.ticks} ticks, at ${JSON.stringify(s.host.player.pos)}`).toBe(1);
      const arrive = pw.spawns['pw.arrive'].pos;
      expect(Math.hypot(s.host.player.pos.x - arrive.x, s.host.player.pos.z - arrive.z)).toBeLessThan(1.5);
      expect(worldAt(map, s.host.player.pos)).toBe('pw');
      const partner = s.host.partnerActor;
      if (partner && !partner.fusion.active) expect(worldAt(map, partner.pos)).toBe('pw');

      // 2. the walk line, corner by corner; every tick the player is inside the footprint, on or above the ground, and finite
      const line = compiled.walkLines[0].points;
      let outside = 0, under = 0, bad = 0, top = 0;
      const walked = walkTo(s, line.slice(1), 120, {
        stop: (x) => x.runtime.warps > 1,
        each: (x) => {
          const p = x.host.player.pos;
          if (x.runtime.warps > 1) return;
          if (!inArea(p, pw.area)) outside++;
          const g = groundYOf(map.pieces, p.x, p.z);
          if (g === null || p.y < g - 0.05) under++;
          if (!finite(x)) bad++;
          top = Math.max(top, p.y);
        },
      });
      expect([outside, under, bad]).toEqual([0, 0, 0]);
      expect(top).toBeGreaterThan(1.4);                  // it stood on the terrace
      expect(top).toBeLessThan(PROVING_WORLD.rim.heightM);
      expect(s.runtime.respawns).toBe(0);

      // 3. the last corner is inside the gate home: the party is back in the hub
      expect(s.runtime.warps, `walked ${walked.ticks} ticks, reached ${walked.reached} of ${line.length - 1} corners, at ${JSON.stringify(s.host.player.pos)}`).toBe(2);
      expect(walked.reached).toBeGreaterThanOrEqual(line.length - 2);
      const landing = map.worlds.get('hub')!.spawns['hub.landing'].pos;
      expect(Math.hypot(s.host.player.pos.x - landing.x, s.host.player.pos.z - landing.z)).toBeLessThan(1.5);
      expect(worldAt(map, s.host.player.pos)).toBe('hub');

      // 4. the save: nothing of the story moved, no flag was written, and what would be stored is what would have been stored
      expect(s.save.story).toEqual(before.story);
      expect(storyProgress(s.save)).toEqual(before.progress);
      const after = s.progressSave();
      expect(after.story).toEqual(before.saved.story);
      expect(after.player).toEqual(before.saved.player);
      expect(after.partner).toEqual(before.saved.partner);
      expect(Object.keys(after.story.flags).filter((k) => k.includes('pw'))).toEqual([]);
      s.dispose();
    });
  }, 60_000);

  /** Push the stick at one side for 25 s, jumping every 40 ticks and dashing near the top of each jump. */
  function push(dir: P, keeper: boolean) {
    // the map always holds the proving world; the keeper is made only when the switch is on as the runtime starts
    const map = withKnob(() => buildStoryMap());
    const make = () => new StorySession({ save: clone(bothDoneHome), seed: 5, map });
    const s = keeper ? withKnob(make) : make();
    const k = (s.runtime as unknown as { keeper: WorldKeeper | null }).keeper;
    s.start();
    const pw = map.worlds.get('pw')!;
    s.runtime.warpParty('pw', 'pw.arrive');
    // start from the field so the gate home is not on the way
    walkTo(s, [{ x: pw.area.maxX - 20, z: 0 }], 30);
    const mapper = createInputMapper();
    s.host.setInputSource(s.host.playerId, (out) => mapper.fill(out, { camYaw: 0, state: s.host.player.state }));
    let outside = 0, offKept = 0, top = 0, nearest = Infinity, ok = true;
    const edge = (p: P) => Math.min(p.x - pw.area.minX, pw.area.maxX - p.x, p.z - pw.area.minZ, pw.area.maxZ - p.z);
    for (let i = 0; i < 25 * 60; i++) {
      mapper.onInput({ t: 'stick', side: 'L', x: dir.x, y: -dir.z });
      mapper.onInput({ t: 'button', btn: 'A', pressed: i % 40 < 20 });
      mapper.onInput({ t: 'button', btn: 'B', pressed: i % 40 >= 20 && i % 40 < 24 });
      s.tick();
      const p = s.host.player.pos;
      if (!inArea(p, pw.area)) outside++;
      if (!inArea(p, compiled.keep)) offKept++;
      top = Math.max(top, p.y);
      nearest = Math.min(nearest, edge(p));
      ok = ok && finite(s);
    }
    const out = { keeper: k, outside, offKept, top, nearest, ok, respawns: s.runtime.respawns, warps: s.runtime.warps, kept: k?.kept ?? 0, endsIn: worldAt(map, s.host.player.pos), y: s.host.player.pos.y };
    s.dispose();
    return out;
  }
  const sides: [string, P][] = [['west', { x: -1, z: 0 }], ['east', { x: 1, z: 0 }], ['south', { x: 0, z: -1 }], ['north', { x: 0, z: 1 }]];

  it.each(sides)('pushed at the %s side for 25 s, jumping and dashing, the player never leaves the kept ground', (_n, dir) => {
    const r = push(dir, true);
    expect(r.keeper).toBeInstanceOf(WorldKeeper);
    expect([r.outside, r.offKept, r.respawns, r.warps]).toEqual([0, 0, 0, 1]);
    expect(r.ok).toBe(true);
    expect(r.endsIn).toBe('pw');
    // it really was at the wall, it really did jump into it, and the keeper really did put it back
    expect(r.nearest).toBeCloseTo(PROVING_WORLD.rim.thickM + WORLD_LINT.keepBodyM, 5);
    expect(r.kept).toBeGreaterThan(0);
    expect(r.top).toBeGreaterThan(1.5);
    // a body that flew into the rim is put on its top by the landing rule for that one step, then dropped back over the floor
    expect(r.top).toBeLessThanOrEqual(PROVING_WORLD.rim.heightM + 1e-9);
  }, 60_000);

  it('THE CONTROL: the same push with no keeper goes over the 4 m rim and out of the world (the engine\'s landing rule, unchanged)', () => {
    const r = push({ x: -1, z: 0 }, false);
    expect(r.keeper).toBeNull();
    expect(r.outside).toBeGreaterThan(0);
    expect(r.respawns).toBeGreaterThan(0);   // it fell into the void and was put back at its checkpoint: lost ground, never a lost save
    expect(r.ok).toBe(true);
  }, 60_000);

  it('the keeper leaves alone a body that was never inside, and lets go of one that was moved away', () => {
    const k = new WorldKeeper([compiled.keep]);
    const body = { id: 'p', pos: { x: 0, y: 0, z: 0 }, vel: { x: 5, y: 0, z: 0 } };
    expect(k.keep(body)).toBe(false);                     // in the hub
    body.pos.x = 103;                                     // on the rim, coming from outside: not kept, not moved
    expect(k.keep(body)).toBe(false);
    expect(body.pos.x).toBe(103);
    body.pos.x = 150;                                     // inside
    expect(k.keep(body)).toBe(false);
    body.pos.x = 196.2; body.vel.x = 9; body.vel.z = -2;  // just past the east edge
    expect(k.keep(body)).toBe(true);
    expect(body.pos).toEqual({ x: 195.6, y: 0, z: 0 });
    expect(body.vel).toEqual({ x: 0, y: 0, z: -2 });      // only the outward part is taken
    body.pos.x = 0; body.pos.z = -22;                     // a gate took it to the hub
    expect(k.keep(body)).toBe(false);
    expect(body.pos).toEqual({ x: 0, y: 0, z: -22 });
    body.pos.x = 30;                                      // and it is no longer kept
    expect(k.keep(body)).toBe(false);
    expect(k.kept).toBe(1);
  });
});

describe.each([['off', false], ['on', true]] as const)('pass 26: old saves load unchanged, worlds.proving %s', (_n, on) => {
  it.each([
    ['a finished Chapter 1', ch1Done, { mode: 'chapter', chapterId: 'ch02', beat: 'b01-gate-wakes' }], ['mid Chapter 1', ch1Mid, { mode: 'chapter', chapterId: 'ch01', beat: ch1Mid.story.beatId }],
    ['mid Chapter 2', midCh2, { mode: 'chapter', chapterId: 'ch02', beat: 'b12-balance' }], ['a finished story', bothDone, { mode: 'free', chapterId: bothDone.story.chapterId, beat: null }],
  ] as const)('%s: the device store gives it back field for field, and the session starts where it did', (_name, save, want) => {
    const run = () => {
      const store = memory();
      expect(storeAdventureSave(clone(save), { now: 1, policy: DEVICE, storage: store }).status).toBe('stored');
      const back = loadAdventureSave({ now: 2, storage: store });
      expect(back.status).toBe('loaded');
      expect(back.save.story).toEqual(clone(save.story));
      expect(back.save.player).toEqual(clone(save.player));
      expect(back.save.partner).toEqual(clone(save.partner));
      const before = storyProgress(back.save);
      const s = new StorySession({ save: clone(back.save) as AdventureSave, seed: 5 });
      expect(s.map.worlds.has('pw')).toBe(on);
      const mode = s.start();
      expect(mode).toBe(want.mode);
      expect(s.runner.beat?.id ?? null).toBe(want.beat);
      const at = { ...s.host.player.pos };
      return { s, before, at };
    };
    const { s, before, at } = on ? withKnob(run) : run();
    // the party stands where the same save puts it with the switch off
    const plain = new StorySession({ save: clone(save), seed: 5 });
    plain.start();
    expect(at).toEqual({ ...plain.host.player.pos });
    plain.dispose();
    for (let i = 0; i < 120; i++) s.tick();
    expect(s.save.story.chapterId).toBe(want.chapterId);
    expect(s.save.story.checkpoint).toEqual(save === ch1Done ? { worldId: 'hub', spawnId: 'hub.home' } : save.story.checkpoint);   // Chapter 2's first beat saves at home
    if (save === ch1Done) expect(storyProgress(s.save)).toMatchObject({ kind: 'continue', chapterId: 'ch02', beatNumber: 1, chaptersDone: 1 });
    else expect(storyProgress(s.save)).toEqual(before);
    s.dispose();
  });
});

describe('pass 26: the phone budget, counted from code (NOT a phone measurement)', () => {
  const row = (budgetJson as unknown as { modes: Record<string, { measured: { drawCalls: number; activeMeshes: number }; budget: { drawCalls: number; activeMeshes: number } }> }).modes[PROVING_WORLD.budget.row];

  it('the row the world names exists, and nobody has measured it with the world in it', () => {
    expect(PROVING_WORLD.budget.row).toBe('adventure-story');
    expect(row).toBeDefined();
    expect(PROVING_WORLD.budget.phoneMeasured).toBeNull();
  });

  it('the undressed view: 4 meshes, 4 draws, 2412 triangles, and on paper it fits the row with 1 draw to spare', () => {
    const n = countWorldView(compiled.world, compiled.hubGate);
    expect(n).toEqual({ meshes: 4, draws: 4, triangles: 2 * BOX_TRIANGLES + 7 * BOX_TRIANGLES + 2 * GATE_TRIANGLES });
    expect(n).toEqual(PROVING_WORLD.budget.counted);
    // the worst case: every mesh of the world in view on the row's own worst frame
    expect(rowHeadroom(row, n)).toEqual({ draws: row.budget.drawCalls - row.measured.drawCalls - 4, meshes: row.budget.activeMeshes - row.measured.activeMeshes - 4, problems: [] });
    expect(rowHeadroom(row, { ...n, draws: n.draws + 2 }).problems.length).toBe(1);
  });

  it('the dressing that ships on (story.worldDressed) adds more than the row has on paper: a phone measurement is owed', () => {
    const plan = dressPlan(compiled.world), models = [...new Set(plan.map((p) => p.model))].sort();
    // two trim meshes (the floor's lip, the blocks' caps) and the nature kit's props: one draw per model PART, parts not read here
    expect(plan.length).toBeGreaterThan(0);
    expect(models.length).toBeGreaterThan(0);
    for (const p of plan) expect(inArea(p, compiled.world.area)).toBe(true);
    const n = countWorldView(compiled.world, compiled.hubGate);
    const atLeast = { ...n, meshes: n.meshes + 2 + models.length, draws: n.draws + 2 + models.length };
    expect(rowHeadroom(row, atLeast).problems.join(' ')).toMatch(/draws/);
    // recorded so the doc's numbers are this run's
    expect({ props: plan.length, models }).toMatchInlineSnapshot(`
      {
        "models": [
          "bush",
          "grass",
          "pineTall",
          "rockFlat",
          "rockSmall",
        ],
        "props": 17,
      }
    `);
  });
});
