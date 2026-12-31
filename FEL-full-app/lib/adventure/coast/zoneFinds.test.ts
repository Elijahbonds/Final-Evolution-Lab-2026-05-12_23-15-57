// OPEN-WORLD PASS, phase 7 (lane/open-world-2): sea glass — twenty pieces across the whole zone, each one walkable to, kept in
// the Adventure save as one flag.
import { describe, expect, it } from 'vitest';
import { NullEngine, Scene } from '@babylonjs/core';
import { emptyAdventureSave } from '@/lib/babylon/adventure/contracts';
import { sanitizeAdventureSave } from '@/lib/babylon/adventure/save/save';
import { GULL_KEY, ISLANDS, SEA_Y, WADE_DEPTH, arrivalSpawn, deckAt, islandShoreR, mainlandShoreX, setZoneGrow, surfaceY, walkable, zoneGrown } from './zoneLayout';
import { ALL_SPOTS, buildingTopAt } from './zoneTown';
import { reachableFrom } from './zoneWayfinding';
import {
  COAST_SEA_GLASS, FIND_APART_M, FIND_OFF_SPOT_M, FIND_PICK_M, GLASS_FLAG, findAt, foundCount, hasFound, readFound, withFound, zoneFinds,
} from './zoneFinds';
import { FindsView, GEM } from './zoneFindsView';

const onIsland = (x: number, z: number, isl: { at: readonly [number, number]; radius: number; wobble: number; id: string }): boolean => {
  const dx = x - isl.at[0], dz = z - isl.at[1];
  return Math.hypot(dx, dz) < islandShoreR(isl as Parameters<typeof islandShoreR>[0], dx, dz) + 14;
};

describe('coast.seaGlass', () => {
  it('ships ON (the owner\'s pick, 2026-12-30)', () => { expect(COAST_SEA_GLASS).toBe(1); });
});

describe('where the pieces lie', () => {
  const finds = zoneFinds();
  const a = arrivalSpawn().pos, reach = reachableFrom(a.x, a.z);

  it('twenty of them, each with its own bit, the same every load', () => {
    expect(finds.length).toBe(20);
    expect(finds.map((f) => f.bit)).toEqual(Array.from({ length: 20 }, (_, i) => i));
    expect(new Set(finds.map((f) => f.id)).size).toBe(20);
    expect(JSON.stringify(zoneFinds())).toBe(JSON.stringify(finds));
  });

  it('every piece can be WALKED to from the Landing, on ground you can stand on, outside every building', () => {
    for (const f of finds) {
      expect(reach(f.x, f.z), f.id).toBe(true);
      expect(walkable(f.x, f.z), f.id).toBe(true);
      expect(buildingTopAt(f.x, f.z), f.id).toBeNull();
      expect(deckAt(f.x, f.z), f.id).toBeNull();
      expect(f.y, f.id).toBeCloseTo(surfaceY(f.x, f.z), 9);
      expect(f.y, f.id).toBeGreaterThanOrEqual(SEA_Y - WADE_DEPTH);
    }
  });

  it('none is inside a spot\'s ring (picking one up never opens a card), and none is near another', () => {
    for (const f of finds) for (const s of ALL_SPOTS) expect(Math.hypot(f.x - s.at[0], f.z - s.at[1]), `${f.id} / ${s.id}`).toBeGreaterThanOrEqual(s.radius + FIND_OFF_SPOT_M);
    finds.forEach((f, i) => finds.forEach((g, j) => { if (i < j) expect(Math.hypot(f.x - g.x, f.z - g.z), `${f.id} / ${g.id}`).toBeGreaterThanOrEqual(FIND_APART_M); }));
  });

  it('they are spread over every landform: the beach, the back land, both big islands, Gull Key, and both wading lines', () => {
    const palm = ISLANDS[0], reef = ISLANDS[1];
    const where = (f: { x: number; z: number; y: number }) => onIsland(f.x, f.z, palm) ? 'palm' : onIsland(f.x, f.z, reef) ? 'reef' : onIsland(f.x, f.z, GULL_KEY) ? 'gull'
      : f.x > mainlandShoreX(f.z) - 14 ? (f.x > mainlandShoreX(f.z) + 60 ? 'back' : 'beach') : 'water';
    const n: Record<string, number> = {};
    for (const f of finds) n[where(f)] = (n[where(f)] ?? 0) + 1;
    expect(n.beach).toBeGreaterThanOrEqual(4);
    expect(n.back).toBeGreaterThanOrEqual(3);
    expect(n.palm).toBeGreaterThanOrEqual(3);
    expect(n.reef).toBeGreaterThanOrEqual(2);
    expect(n.gull).toBeGreaterThanOrEqual(2);
    expect(n.water).toBeGreaterThanOrEqual(2);                       // out on the sandbar and the sandbank
    expect(finds.filter((f) => f.y < SEA_Y).length).toBeGreaterThanOrEqual(2);
    // each lies near where it was meant to (the search did not carry it across the zone)
    expect(finds.every((f) => f.id === `glass.${f.region}`)).toBe(true);
  });

  it('with the zone not grown, every piece is still placed and still reachable (the far three fall back to Reef Rock\'s side)', () => {
    expect(zoneGrown()).toBe(true);
    setZoneGrow(false);
    try {
      const small = zoneFinds(), r = reachableFrom(a.x, a.z);
      expect(small.length).toBeGreaterThanOrEqual(17);
      for (const f of small) { expect(r(f.x, f.z), f.id).toBe(true); expect(walkable(f.x, f.z), f.id).toBe(true); }
      // a piece keeps its bit whatever the zone's size: a save's bits always mean the same piece
      for (const f of small) expect(f.id).toBe(finds[f.bit].id);
    } finally { setZoneGrow(true); }
    expect(zoneFinds().length).toBe(20);
  });
});

describe('picking one up', () => {
  const finds = zoneFinds();
  it('within FIND_PICK_M it is under you; CONTROL: a step further and it is not, and a found piece never is', () => {
    const f = finds[3];
    expect(findAt(f.x + FIND_PICK_M - 0.05, f.z, 0)?.id).toBe(f.id);
    expect(findAt(f.x + FIND_PICK_M + 0.05, f.z, 0)).toBeNull();
    expect(findAt(f.x, f.z, 2 ** f.bit)).toBeNull();
    const a = arrivalSpawn().pos;
    expect(findAt(a.x, a.z, 0)).toBeNull();   // you do not arrive standing on one
  });
});

describe('the save', () => {
  it('one flag, a bit a piece: found pieces add up, a piece is found once, and the count reads back', () => {
    let save = emptyAdventureSave(0);
    expect(readFound(save)).toBe(0);
    for (const bit of [0, 7, 19]) { const next = withFound(save, bit); expect(next).not.toBeNull(); save = next!; }
    expect(save.story.flags[GLASS_FLAG]).toBe(1 + 128 + 524288);
    expect(withFound(save, 7)).toBeNull();
    expect(foundCount(readFound(save))).toBe(3);
    expect(hasFound(readFound(save), 19)).toBe(true); expect(hasFound(readFound(save), 18)).toBe(false);
    expect(Object.keys(save.story.flags)).toEqual([GLASS_FLAG]);
    expect(withFound(save, -1)).toBeNull(); expect(withFound(save, 30)).toBeNull(); expect(withFound(save, 1.5)).toBeNull();
  });

  it('all twenty found is a number the save keeps through its own sanitiser', () => {
    let save = emptyAdventureSave(0);
    for (let b = 0; b < 20; b++) save = withFound(save, b)!;
    expect(foundCount(readFound(save))).toBe(20);
    const back = sanitizeAdventureSave(JSON.parse(JSON.stringify(save)), 0);
    expect(readFound(back)).toBe(2 ** 20 - 1);
  });

  it('a flag that is not a whole number in range reads as nothing found', () => {
    const s = emptyAdventureSave(0);
    for (const bad of ['7', true, -1, 1.5, 2 ** 31, Number.NaN]) expect(readFound({ story: { ...s.story, flags: { [GLASS_FLAG]: bad as number } } })).toBe(0);
  });
});

describe('the gems', () => {
  it('one mesh, a thin instance per piece still to find, eight triangles; found pieces are not drawn, and none is left at twenty', () => {
    const engine = new NullEngine(), scene = new Scene(engine);
    const before = scene.meshes.length, finds = zoneFinds();
    const view = new FindsView(scene, finds, 0);
    expect(scene.meshes.length).toBe(before + 1);
    expect(view.mesh.getTotalIndices() / 3).toBe(8);
    expect(view.shown).toBe(20); expect(view.mesh.thinInstanceCount).toBe(20);
    view.setFound(1 + 2 + 4);
    expect(view.shown).toBe(17); expect(view.mesh.thinInstanceCount).toBe(17);
    view.frame(0.25);
    view.setFound(2 ** 20 - 1);
    expect(view.shown).toBe(0); expect(view.mesh.isEnabled()).toBe(false);
    expect(GEM.upM).toBeGreaterThan(0.4);   // over the sand, and over the water for a piece in the shallows
    view.dispose();
    expect(scene.meshes.length).toBe(before);
    scene.dispose(); engine.dispose();
  });
});
