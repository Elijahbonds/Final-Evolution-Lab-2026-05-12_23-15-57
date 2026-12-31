// WAVE 8 loose ends (docs/PASS-LEDGER.md, passes 18 / 26):
//   1. Roaming in a REGISTERED world. Pass 26 left the hook; roam/mount.ts now takes it (`roamZonesFor`). Held here: with
//      `worlds.proving` 0 the zones are pass 18's own list, entry for entry, and nothing of a registered world is asked for a
//      zone; with `worlds.proving` AND `advRoam.encounters` on, a group turns up in the proving world's zone on the real host.
//   2. Posture across calm and rouse. Registration (combat/index.ts registerMonster) never wrote the posture fields, so a foe's
//      posture already outlives the re-registration roam/mount.ts does. Held here so it stays that way; no code was needed.
// Both worlds here are stand-ins and nothing was seen or played.
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { emptyAdventureSave } from '../contracts';
import { fightStateOf } from '../combat/fightState';
import { MONSTERS } from '../combat/monsters/defs';
import { WIN_POSTURE } from '../combat/winSwitches';
import { AdventureHost } from '../host/AdventureHost';
import { createSandbox } from '../world/sandboxSetup';
import { buildStoryMap, storyWorldSource, storyWorlds } from '../world/story/storyMap';
import { PROVING_ID } from '../worlds/proving';
import { WORLDS_PROVING } from '../worlds/switches';
import { ROAM_ZONES, zonesOf } from './data';
import { mountRoam, roamZonesFor } from './mount';
import { inSafeSpot, safeSpotsForStory } from './place';
import { daySchedule } from './schedule';
import { ROAM_ENCOUNTERS, ROAM_GROUPS_PER_DAY, ROAM_MAX_LIVE_PHONE } from './switches';
import { roamUi } from './uiBridge';

const knobs = (over: Record<string, number>): void => {
  setFeelUser(true); setFeelSession(null);
  for (const [id, v] of Object.entries(over)) expect(setFeelOverride(id, v), id).not.toBeNull();
};
afterEach(() => { resetFeelForTests(); roamUi.set({ line: null, sub: null, bar01: null, tone: 'info' }); });

const PW_ZONE = 'pw.zone.east';

describe('wave 8: roaming zones of a registered world (pass 26\'s hook)', () => {
  it('worlds.proving ships 0, encounters 1; with worlds.proving 0 the zones are pass 18\'s own list, the same entries in the same order', () => {
    expect(WORLDS_PROVING).toBe(0);
    expect(ROAM_ENCOUNTERS).toBe(1);
    for (const ids of [['sandbox'], ['hub', 'w1'], ['hub', 'w1', 'w2'], ['hub', 'w1', PROVING_ID], [PROVING_ID], []]) {
      const a = roamZonesFor(ids), b = zonesOf(ids);
      expect(a).toEqual(b);
      a.forEach((z, i) => expect(z).toBe(b[i]));   // the very objects of ROAM_ZONES
      expect(a.some((z) => z.worldId === PROVING_ID)).toBe(false);
    }
    // roaming on alone changes no zone either: a world must be registered AND on
    knobs({ 'advRoam.encounters': 1 });
    expect(roamZonesFor(['hub', 'w1', PROVING_ID])).toEqual(zonesOf(['hub', 'w1']));
    // and the story map with worlds.proving 0 holds no such world to ask about
    expect([...buildStoryMap(storyWorlds(false)).worlds.keys()]).toEqual(['hub', 'w1']);
  });

  it('worlds.proving on: the proving world\'s zone is added after pass 18\'s own, only for a map that holds the world, and the data list is not written', () => {
    const before = ROAM_ZONES.map((z) => z.id);
    knobs({ 'worlds.proving': 1 });
    const map = buildStoryMap(storyWorlds(false));
    const ids = [...map.worlds.keys()];
    expect(ids).toEqual(['hub', 'w1', PROVING_ID]);
    expect(roamZonesFor(ids).map((z) => z.id)).toEqual(['w1.arena.east', 'w1.arena.west', PW_ZONE]);
    expect(roamZonesFor(['hub', 'w1']).map((z) => z.id)).toEqual(['w1.arena.east', 'w1.arena.west']);   // the map decides, not the registry
    expect(roamZonesFor(['sandbox'])).toEqual(zonesOf(['sandbox']));
    expect(ROAM_ZONES.map((z) => z.id)).toEqual(before);
    // the zone is in the map's coordinates (the world sits 150 m east of the hub), on the world's own floor
    const z = roamZonesFor(ids).find((q) => q.id === PW_ZONE)!;
    expect(z.worldId).toBe(PROVING_ID);
    expect(z.minX).toBeGreaterThan(150);
    expect(storyWorldSource(map).groundY((z.minX + z.maxX) / 2, (z.minZ + z.maxZ) / 2)).toBe(z.y);
  });

  it('both on, the real host: a group turns up in the proving world\'s zone, out of sight, off safe ground, within the phone\'s budget, and goes the moment a chapter runs', () => {
    knobs({ 'worlds.proving': 1, 'advRoam.encounters': 1 });
    const map = buildStoryMap(storyWorlds(false));
    const ids = [...map.worlds.keys()], zones = roamZonesFor(ids), key = ids.join('+');
    // a day whose first slot is the proving world's zone (the day's order is a hash: found by asking, and the test says which)
    let day = 500;
    while (day < 600 && daySchedule(day, key, zones, ROAM_GROUPS_PER_DAY)[0]?.zoneId !== PW_ZONE) day++;
    expect(day, 'a day in a hundred starts in the proving zone').toBeLessThan(600);
    const arrive = map.worlds.get(PROVING_ID)!.spawns['pw.arrive'];
    const host = new AdventureHost({ world: storyWorldSource(map), save: emptyAdventureSave(0), playerSpawn: { pos: { ...arrive.pos }, yaw: 0 }, seed: 3 });
    host.setInputSource(host.playerId, (out) => { out.camYaw = -Math.PI / 2; });   // the camera looks west, away from the field
    let chapter = false;
    const safe = safeSpotsForStory(map);
    const roam = mountRoam(host, { worldIds: ids, safe, phone: true, storage: null, day: () => day, blocked: () => chapter, publish: false })!;
    expect(roam).not.toBeNull();
    for (let i = 0; i < 60 * 90 && !roam.director.groups().length; i++) host.tick();
    const g = roam.director.groups()[0];
    expect(g, 'a group within 90 s').toBeTruthy();
    expect(g.zoneId).toBe(PW_ZONE);
    const zone = zones.find((z) => z.id === PW_ZONE)!;
    expect(g.anchor.x).toBeGreaterThanOrEqual(zone.minX); expect(g.anchor.x).toBeLessThanOrEqual(zone.maxX);
    expect(g.anchor.z).toBeGreaterThanOrEqual(zone.minZ); expect(g.anchor.z).toBeLessThanOrEqual(zone.maxZ);
    expect(inSafeSpot(g.anchor, safe)).toBeNull();
    expect(Math.hypot(g.anchor.x - host.player.pos.x, g.anchor.z - host.player.pos.z)).toBeGreaterThanOrEqual(40);   // advRoam.spawnMinM
    expect(g.members.length).toBeGreaterThan(0);
    expect(g.members.length).toBeLessThanOrEqual(ROAM_MAX_LIVE_PHONE);
    expect(host.world.actors.size).toBe(1 + g.members.length);
    for (const m of g.members) expect(host.world.groundY(m.home.x, m.home.z)).toBe(zone.y);
    // the story takes the world, as in the story's own worlds
    chapter = true;
    host.tick();
    expect(host.world.actors.size).toBe(1);
    expect(host.errors).toEqual([]);
  });

  it('worlds.proving off, roaming on, the same stand: nothing turns up where the proving world would be', () => {
    knobs({ 'advRoam.encounters': 1 });
    const map = buildStoryMap(storyWorlds(false));
    const host = new AdventureHost({ world: storyWorldSource(map), save: emptyAdventureSave(0), playerSpawn: { pos: { x: 0, y: 0, z: 0 }, yaw: 0 }, seed: 3 });
    const roam = mountRoam(host, { worldIds: [...map.worlds.keys()], safe: safeSpotsForStory(map), phone: true, storage: null, day: () => 500, publish: false })!;
    for (let i = 0; i < 60 * 60; i++) host.tick();
    for (const g of roam.director.groups()) expect(g.zoneId).toMatch(/^w1\./);
    expect(host.errors).toEqual([]);
  });

  it('the mount takes its zones in one place, and no world or combat file was edited for it', () => {
    const mount = readFileSync('lib/babylon/adventure/roam/mount.ts', 'utf8');
    expect((mount.match(/zones: roamZonesFor\(o\.worldIds\)/g) ?? []).length).toBe(1);
    expect(mount).not.toMatch(/zones: zonesOf\(/);
    expect(readFileSync('lib/babylon/adventure/roam/data.ts', 'utf8')).not.toContain('registry');
  });
});

describe('wave 8: posture across calm and rouse (advWin.posture)', () => {
  it('ships 1; a foe\'s posture record is not written by the re-registration the roam mount does, switch off or on', () => {
    expect(WIN_POSTURE).toBe(1);
    for (const on of [0, 1]) {
      resetFeelForTests();
      if (on) knobs({ 'advWin.posture': 1 });
      const sb = createSandbox({ seed: 11 });
      const a = sb.host.spawnMonster(MONSTERS.brute, `test.brute.${on}`, { x: 4, y: 0, z: 4 });
      const fs = fightStateOf(a);
      fs.posture = 37.5; fs.postureIdleSec = 0.25; fs.postureOpenSec = 0.8; fs.postureSafeSec = 1.9; fs.postureBreaks = 2;
      sb.host.combat.unregister(a.id);
      sb.host.combat.registerMonster(a, { ...MONSTERS.brute, aggroM: 0 });   // calm
      sb.host.combat.unregister(a.id);
      sb.host.combat.registerMonster(a, MONSTERS.brute);                      // roused
      expect(fightStateOf(a)).toBe(fs);   // the same record: it is keyed by the body, not by the registration
      expect([fs.posture, fs.postureIdleSec, fs.postureOpenSec, fs.postureSafeSec, fs.postureBreaks]).toEqual([37.5, 0.25, 0.8, 1.9, 2]);
    }
  });

  it('the roam mount writes no posture field, so there is nothing to keep (the aura is the one field registration refills)', () => {
    const mount = readFileSync('lib/babylon/adventure/roam/mount.ts', 'utf8');
    expect(mount).not.toMatch(/posture/i);
    const reg = readFileSync('lib/babylon/adventure/combat/index.ts', 'utf8');
    const body = reg.slice(reg.indexOf('registerMonster(actor, def) {'), reg.indexOf('registerBoss(actor, def) {'));
    expect(body.length).toBeGreaterThan(100);
    expect(body).not.toMatch(/posture/i);
    expect(body).toMatch(/setShield\(fs, wf\.aura\)/);
  });
});
