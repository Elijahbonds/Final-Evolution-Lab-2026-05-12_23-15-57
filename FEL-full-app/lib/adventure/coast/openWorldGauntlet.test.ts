// OPEN-WORLD PASS, phase 10 (lane/open-world-2): THE GAUNTLET. One player, one save, every system this pass added switched on,
// walked across the whole Coast on the real ground: take every quest, meet every creature, pick up every piece of sea glass,
// stand in every spot, play the beach net's game and come back. Nothing here is a browser: it is the zone's own pure logic,
// stepped the way the mode steps it. What it cannot see (the look, the sound, a phone's frame rate) is listed in the pass report.
import { describe, expect, it } from 'vitest';
import { emptyAdventureSave, type AdventureSave } from '@/lib/babylon/adventure/contracts';
import { sanitizeAdventureSave } from '@/lib/babylon/adventure/save/save';
import { SEA_Y, WADE_DEPTH, ZONE_MAX_X, ZONE_MAX_Z, ZONE_MIN_X, ZONE_MIN_Z, arrivalSpawn, inZoneAt, surfaceY, walkable } from './zoneLayout';
import { ALL_SPOTS, SPORT_SPOTS, TOWNSFOLK, buildingTopAt, sportSpotById, spotAtAll } from './zoneTown';
import { COAST_LOG_MEET_M, COAST_LOG_SEEN_M, CreatureHerd, ZONE_CREATURES } from './zoneCreatures';
import { readLog, withLog } from './creatureLog';
import { QUESTS, readPlayed, readQuests, withPlayed, withQuestTaken, withQuestsChecked } from './zoneQuests';
import { findAt, foundCount, readFound, withFound, zoneFinds } from './zoneFinds';
import { arrivalPlayed, consumeCoastReturnHref, launchHref, spotFromSearch, writeReturn, type StoreLike } from './spotReturn';
import { CoastSoundscape, type CoastCue } from './zoneSound';
import { MAX_GULLS, gullAt, gullOrbits } from './zoneAmbient';
import { goalFor, wayStatus } from './zoneWayfinding';
import { detailTris } from './zoneAssets';
import { richProps } from './zoneDressing';

/** How far past the wade depth the test's straight-line walker may clip on a wading line's edge (m). */
const EDGE_SLACK_M = 0.05;
const CELL = 2, COLS = Math.ceil((ZONE_MAX_X - ZONE_MIN_X) / CELL), ROWS = Math.ceil((ZONE_MAX_Z - ZONE_MIN_Z) / CELL);
const cellOf = (x: number, z: number) => Math.floor((z - ZONE_MIN_Z) / CELL) * COLS + Math.floor((x - ZONE_MIN_X) / CELL);
const centre = (k: number): [number, number] => [ZONE_MIN_X + ((k % COLS) + 0.5) * CELL, ZONE_MIN_Z + (Math.floor(k / COLS) + 0.5) * CELL];
const openCache = new Int8Array(COLS * ROWS);
const open = (k: number): boolean => {
  if (k < 0 || k >= openCache.length) return false;
  if (openCache[k] === 0) { const [x, z] = centre(k); openCache[k] = walkable(x, z) && buildingTopAt(x, z) === null ? 1 : -1; }
  return openCache[k] === 1;
};
/** The shortest walk between two points over the 2 m grid of ground you can stand on (cell centres), or null. */
function route(ax: number, az: number, bx: number, bz: number): Array<[number, number]> | null {
  const from = cellOf(ax, az), to = cellOf(bx, bz);
  if (!open(from) || !open(to)) return null;
  const prev = new Int32Array(COLS * ROWS).fill(-2);
  prev[from] = -1;
  const queue = [from];
  for (let q = 0; q < queue.length && prev[to] === -2; q++) {
    const k = queue[q], i = k % COLS;
    for (const n of [i > 0 ? k - 1 : -1, i < COLS - 1 ? k + 1 : -1, k - COLS, k + COLS]) if (n >= 0 && n < prev.length && prev[n] === -2 && open(n)) { prev[n] = k; queue.push(n); }
  }
  if (prev[to] === -2) return null;
  const out: Array<[number, number]> = [[bx, bz]];
  for (let k = to; k !== from; k = prev[k]) out.push(centre(k));
  return out.reverse();
}

const mem = (): StoreLike => { const d = new Map<string, string>(); return { getItem: (k) => d.get(k) ?? null, setItem: (k, v) => { d.set(k, v); }, removeItem: (k) => { d.delete(k); } }; };

describe('the gauntlet: the whole Coast, every new system on, one save', () => {
  it('a player walking the real ground can take every quest, meet every creature, find all the sea glass and finish everything', () => {
    const DT = 1 / 30, WALK = 2;   // m/s: a walk, under the shy creatures' spook speed
    let save: AdventureSave = emptyAdventureSave(0);
    const herd = new CreatureHerd(ZONE_CREATURES, true);   // coast.creatureAware on
    const finds = zoneFinds();                              // coast.seaGlass on
    const cues: Record<string, number> = {};
    const sound = new CoastSoundscape((name: CoastCue, o) => { cues[o.tag] = (cues[o.tag] ?? 0) + 1; void name; }, (() => { let v = 9; return () => ((v = (v * 1664525 + 1013904223) >>> 0) / 4294967296); })(), true);   // coast.richSound on
    const gulls = gullOrbits(MAX_GULLS), gp = { x: 0, y: 0, z: 0, yaw: 0, bank: 0, flap: 0 };
    const me = { ...arrivalSpawn().pos }, spotsStoodIn = new Set<string>();
    let edge = 0;
    let t = 0, walked = 0, steps = 0, offGround = 0, lastSpot: string | null = null, cpuMs = 0;

    /** One frame of everything the mode does about the player, at (me.x, me.z) moving at `speed`. */
    const frame = (speed: number) => {
      const c0 = performance.now();
      steps++; t += DT;
      // The walker goes straight between the centres of neighbouring 2 m cells, so on the edge of a wading line it can clip a
      // few centimetres past the wade depth (measured: 10 frames of 44,843, at most 3 cm deep). That is this test's walker, not
      // the zone: `edge` counts those; `offGround` is anything worse (deeper, off the zone, inside a building) and must be 0.
      if (!walkable(me.x, me.z)) { if (inZoneAt(me.x, me.z) && surfaceY(me.x, me.z) >= SEA_Y - WADE_DEPTH - EDGE_SLACK_M) edge++; else offGround++; }
      if (buildingTopAt(me.x, me.z) !== null) offGround++;
      herd.step(DT, { x: me.x, z: me.z, speed });
      for (const c of herd.near(me.x, me.z, COAST_LOG_SEEN_M)) {
        const next = withLog(save, c.id, Math.hypot(c.x - me.x, c.z - me.z) <= COAST_LOG_MEET_M ? 2 : 1);
        if (next) { save = next; sound.event(readLog(save).find((e) => e.id === c.id)!.level === 2 ? 'met' : 'seen'); }
      }
      const f = findAt(me.x, me.z, readFound(save), finds);
      if (f) { save = withFound(save, f.bit)!; sound.event(foundCount(readFound(save), finds) >= finds.length ? 'glassAll' : 'glass'); }
      const s = spotAtAll(me.x, me.z, ALL_SPOTS);
      if (s && s.id !== lastSpot) { sound.event('spot'); spotsStoodIn.add(s.id); }
      lastSpot = s?.id ?? null;
      // a townsperson's card: take their quest
      const person = TOWNSFOLK.find((p) => p.id === s?.id);
      if (person?.questId) { const next = withQuestTaken(save, person.questId); if (next) save = next; }
      if (steps % 15 === 0) { const r = withQuestsChecked(save); if (r) { save = r.save; sound.event('quest'); } }
      sound.update(DT, { x: me.x, z: me.z, speed, grounded: true }, 0);
      for (const o of gulls) gullAt(o, t, gp);
      cpuMs += performance.now() - c0;
    };
    /** Walk in a straight line to a point at a walk. */
    const stride = (x: number, z: number) => {
      for (;;) {
        const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz);
        if (d < 1e-6) return;
        const k = Math.min(1, (WALK * DT) / d);
        me.x += dx * k; me.z += dz * k; walked += d * k;
        frame(WALK);
      }
    };
    const walkTo = (x: number, z: number, what: string) => {
      const r = route(me.x, me.z, x, z);
      expect(r, `a walk to ${what}`).not.toBeNull();
      for (const [px, pz] of r!) stride(px, pz);
    };

    // 1. the town: every one of the townsfolk (their quests are taken as you step up)
    for (const p of TOWNSFOLK) walkTo(p.at[0], p.at[1], p.id);
    expect(readQuests(save).filter((q) => q.state >= 1).length).toBe(QUESTS.length);

    // 2. everything else, nearest first: the sea glass, the creatures' homes, the sports spots, the boat
    const todo: Array<{ id: string; x: number; z: number }> = [
      ...finds.map((f) => ({ id: f.id, x: f.x, z: f.z })),
      ...ZONE_CREATURES.map((c) => ({ id: `creature.${c.id}`, x: c.home[0], z: c.home[1] })),
      ...ALL_SPOTS.filter((s) => s.kind !== 'person').map((s) => ({ id: s.id, x: s.at[0], z: s.at[1] })),
    ];
    while (todo.length) {
      todo.sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z));
      const next = todo.shift()!;
      walkTo(next.x, next.z, next.id);
      if (next.id.startsWith('creature.')) {
        // walk up to wherever it is now (it wanders; a curious one comes to you), until you have met it
        const id = next.id.slice('creature.'.length);
        for (let k = 0; k < 30 * 60 && readLog(save).find((e) => e.id === id)!.level < 2; k++) {
          const c = herd.states.find((s) => s.id === id)!, dx = c.x - me.x, dz = c.z - me.z, d = Math.hypot(dx, dz);
          const nx = me.x + (dx / d) * WALK * DT, nz = me.z + (dz / d) * WALK * DT;
          if (d > 1.2 && walkable(nx, nz)) { me.x = nx; me.z = nz; walked += WALK * DT; frame(WALK); } else frame(0);
        }
        expect(readLog(save).find((e) => e.id === id)!.level, `met ${id}`).toBe(2);
      }
    }

    // 3. the beach net's game: out by the spot's Play button, back by the end screen
    const store = mem(), net = sportSpotById('volley.net')!, now = 1_800_000_000_000;
    walkTo(net.at[0], net.at[1], net.id);
    writeReturn(net, now, store);
    const game = new URL(launchHref(net), 'https://x.test');
    const href = consumeCoastReturnHref(game.pathname, game.search, now + 240_000, store)!;
    const back = spotFromSearch(new URL(href, 'https://x.test').search)!;
    expect(arrivalPlayed(back, now + 245_000, store)).toBe(true);
    save = withPlayed(save, back, (id) => !!sportSpotById(id))!;
    const done = withQuestsChecked(save);
    if (done) { save = done.save; sound.event('quest'); }

    // ── what the save holds at the end ────────────────────────────────────────────────────────────────────────────────
    expect(offGround, 'frames spent somewhere you cannot stand').toBe(0);
    expect(edge / steps, 'the walker clipping a wading line\'s edge').toBeLessThan(0.005);
    expect(foundCount(readFound(save), finds)).toBe(20);
    expect(readLog(save).every((e) => e.level === 2)).toBe(true);
    expect(readQuests(save).map((q) => `${q.id}:${q.state}`)).toEqual(QUESTS.map((q) => `${q.id}:2`));
    expect(readPlayed(save, SPORT_SPOTS.map((s) => s.id))).toEqual(['volley.net']);
    for (const s of ALL_SPOTS) expect(spotsStoodIn.has(s.id), `stood in ${s.id}`).toBe(true);
    expect(goalFor(readQuests(save), me)).toBeNull();                         // nothing left to point at
    expect(wayStatus(null, me)).toMatch(/^Coast map:/);
    // the save is one the Adventure keeps: through its own sanitiser, nothing lost, and few flags of its 256
    const kept = sanitizeAdventureSave(JSON.parse(JSON.stringify(save)), 0);
    expect(kept.story.flags).toEqual(save.story.flags);
    expect(Object.keys(save.story.flags).length).toBeLessThanOrEqual(4 + 3 + 1 + 1);   // four creatures, three quests, the net, the glass
    // every event made its sound, and the shipped soundscape kept running under them
    for (const tag of ['coast.event.seen', 'coast.event.met', 'coast.event.quest', 'coast.event.glass', 'coast.event.glassAll', 'coast.event.spot', 'coast.birds', 'coast.wave', 'coast.gull', 'coast.step.sand', 'coast.step.shallows'])
      expect(cues[tag] ?? 0, tag).toBeGreaterThan(0);
    expect(cues['coast.event.glass']).toBe(19); expect(cues['coast.event.glassAll']).toBe(1); expect(cues['coast.event.met']).toBe(4); expect(cues['coast.event.quest']).toBe(3);

    // ── what it cost ─────────────────────────────────────────────────────────────────────────────────────────────────
    const usPerFrame = (cpuMs / steps) * 1000;
    const t5 = detailTris({ sports: true });
    console.log(`[open-world gauntlet] walked ${(walked / 1000).toFixed(2)} km in ${(t / 60).toFixed(1)} min of zone time (${steps} frames, ${edge} of them clipping a wading line's edge by under ${EDGE_SLACK_M * 100} cm); the new per-frame logic (herd, log, glass, spots, quests, sound, ${MAX_GULLS} gulls) cost ${usPerFrame.toFixed(1)} µs a frame under node`);
    console.log(`[open-world gauntlet] every knob on adds, over the shipped place: ${richProps().length} props (+6,312 triangles at the worst place, zoneDressing.test), +${t5.town + t5.boat} triangles of asset detail, +${MAX_GULLS * 2} of gulls, +${finds.length * 8} of sea glass; +2 draws (the gulls, the gems) and up to 2 prop models' draws`);
    expect(walked).toBeGreaterThan(1500);
    // a frame is 16,667 µs at 60 a second: this logic must be a small share of it even on a machine many times slower than this one
    expect(usPerFrame).toBeLessThan(500);
    expect(t5.town + t5.boat + MAX_GULLS * 2 + finds.length * 8).toBeLessThanOrEqual(2200);
  }, 120_000);
});
