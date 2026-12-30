// OPEN-WORLD PASS, phase 5 (lane/open-world-2): the Coast's assets, detailed — every box where its house, deck, marker or boat
// says it should be, nothing where you walk, and its cost counted.
// zoneView paints DynamicTextures, which reach for OffscreenCanvas — a no-op 2D surface lets it build under node.
if (typeof (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas === 'undefined') {
  const ctx2d = new Proxy({}, {
    get: (_t, k) => (k === 'measureText' ? () => ({ width: 0 })
      : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop: () => undefined })
      : k === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
      : () => undefined),
    set: () => true,
  });
  (globalThis as unknown as { OffscreenCanvas: unknown }).OffscreenCanvas = class {
    width: number; height: number;
    constructor(w: number, h: number) { this.width = w; this.height = h; }
    getContext(): unknown { return ctx2d; }
  };
}
import { describe, expect, it, vi } from 'vitest';
import { NullEngine, Scene, type Mesh } from '@babylonjs/core';
import { DECKS, DOCK_Z, SEA_Y, deckAt, terrainY } from './zoneLayout';
import { HOUSES, SPORT_SPOTS, STREET, houseBase } from './zoneTown';
import {
  BOAT, BOX_TRIS, COAST_ASSET_DETAIL, LANTERN, PROUD, WALK_HEADROOM, WINDOW, boatDetails, boatOrigin, deckDetails, deckPosts, detailTris, houseDetails,
  roofRise, sportDetails, townDetails,
} from './zoneAssets';
import { mountZoneTownView } from './zoneTownView';
import { mountZoneView } from './zoneView';

/** Is a box in the street's walking space (over the street, its foot below head height)? */
const inWalkSpace = (b: { x: number; y: number; z: number; w: number; h: number; d: number }): boolean =>
  b.x + b.w / 2 > STREET.x0 && b.x - b.w / 2 < STREET.x1 && b.z + b.d / 2 > STREET.z - STREET.halfWidth && b.z - b.d / 2 < STREET.z + STREET.halfWidth
  && b.y - b.h / 2 < terrainY(b.x, b.z) + WALK_HEADROOM;

describe('coast.assetDetail', () => {
  it('ships ON (the owner\'s pick, 2026-12-30)', () => { expect(COAST_ASSET_DETAIL).toBe(1); });
  it('every box has a real size, a colour and its own id', () => {
    const all = [...townDetails({ sports: true }), ...boatDetails()];
    expect(new Set(all.map((b) => b.id)).size).toBe(all.length);
    for (const b of all) {
      expect(b.w, b.id).toBeGreaterThan(0.01); expect(b.h, b.id).toBeGreaterThan(0.01); expect(b.d, b.id).toBeGreaterThan(0.01);
      expect(b.color, b.id).toMatch(/^#[0-9A-Fa-f]{6}$/);
      for (const v of [b.x, b.y, b.z]) expect(Number.isFinite(v), b.id).toBe(true);
    }
  });
});

describe('the houses', () => {
  for (const h of HOUSES) {
    const d = houseDetails(h), by = (s: string) => d.filter((b) => b.id.includes(s));
    const cx = (h.minX + h.maxX) / 2, top = houseBase(h) + h.h, front = terrainY(cx, h.minZ);
    it(`${h.id}: its front windows are on the street wall, proud of it, clear of the door, under the eaves and above the step`, () => {
      const glass = by('.win.').filter((b) => b.id.endsWith('.glass')), frames = by('.win.').filter((b) => b.id.endsWith('.frame'));
      expect(glass.length).toBe(2); expect(frames.length).toBe(2);
      glass.forEach((g, k) => {
        expect(g.z + g.d / 2).toBeCloseTo(h.minZ, 9);                        // its back on the wall's face
        expect(g.z - g.d / 2).toBeLessThan(frames[k].z - frames[k].d / 2);   // the glass stands out past its frame
        expect(frames[k].w).toBeGreaterThan(g.w);
        expect(g.x - WINDOW.frame / 2).toBeGreaterThan(h.minX + 0.2); expect(g.x + WINDOW.frame / 2).toBeLessThan(h.maxX - 0.2);
        expect(Math.abs(g.x - cx) - WINDOW.frame / 2).toBeGreaterThan(0.6 + 0.15);   // the door is 1.2 m wide at the middle
        expect(g.y + WINDOW.frame / 2).toBeLessThan(top - 0.2);
        expect(g.y - WINDOW.frame / 2).toBeGreaterThan(front + 0.6);
      });
      expect(PROUD.glass).toBeGreaterThan(PROUD.frame);
    });
    it(`${h.id}: a window each side wall, a step and an awning at the door, a chimney through the roof with its top above the ridge`, () => {
      const sides = by('.side.').filter((b) => b.id.endsWith('.glass'));
      expect(sides.length).toBe(2);
      expect(sides[0].x + sides[0].w / 2).toBeCloseTo(h.minX, 9); expect(sides[1].x - sides[1].w / 2).toBeCloseTo(h.maxX, 9);
      const step = by('.step')[0], awn = by('.awning')[0], ch = by('.chimney')[0];
      expect(step.x).toBeCloseTo(cx, 9); expect(step.y - step.h / 2).toBeCloseTo(front, 9);
      expect(awn.y - awn.h / 2).toBeGreaterThan(front + 2.1);   // over the 2.1 m door
      expect(awn.color).toBe(h.roof);
      expect(ch.y + ch.h / 2).toBeGreaterThan(top + roofRise(h) + 0.3);
      expect(ch.y - ch.h / 2).toBeLessThan(top + roofRise(h) * 0.5);       // its foot is inside the roof
      expect(ch.x).toBeGreaterThan(h.minX); expect(ch.x).toBeLessThan(h.maxX); expect(ch.z).toBeGreaterThan(h.minZ); expect(ch.z).toBeLessThan(h.maxZ);
      expect(d.length).toBe(16);
    });
  }
});

describe('nothing stands where you walk', () => {
  it('no detail is in the street\'s walking space, and none is on a deck\'s boards except on a post', () => {
    const posts = deckPosts();
    for (const b of townDetails({ sports: true })) {
      expect(inWalkSpace(b), b.id).toBe(false);
      if (deckAt(b.x, b.z)) expect(posts.some((p) => Math.abs(p.x - b.x) < 1e-6 && Math.abs(p.z - b.z) < 1e-6), b.id).toBe(true);
    }
  });
  it('CONTROL: the rule sees a box put in the street', () => {
    const x = (STREET.x0 + STREET.x1) / 2;
    expect(inWalkSpace({ x, y: terrainY(x, STREET.z) + 0.5, z: STREET.z, w: 1, h: 1, d: 1 })).toBe(true);
    expect(inWalkSpace({ x, y: terrainY(x, STREET.z) + 4, z: STREET.z, w: 1, h: 1, d: 1 })).toBe(false);
  });
});

describe('the decks\' lanterns', () => {
  it('one on every third post of the dock and the bridge, sitting on the post\'s top, with a cap', () => {
    const posts = deckPosts(), lamps = deckDetails().filter((b) => !b.id.endsWith('.cap')), caps = deckDetails().filter((b) => b.id.endsWith('.cap'));
    expect(lamps.length).toBe(posts.filter((p) => p.k % LANTERN.every === LANTERN.first).length);
    expect(caps.length).toBe(lamps.length);
    expect(lamps.length).toBeGreaterThanOrEqual(20);
    for (const l of lamps) {
      const p = posts.find((q) => Math.abs(q.x - l.x) < 1e-6 && Math.abs(q.z - l.z) < 1e-6)!;
      expect(p, l.id).toBeTruthy();
      expect(l.y - l.h / 2).toBeCloseTo(p.top, 9);
      const d = DECKS.find((x) => x.id === p.deck)!;
      expect(Math.min(Math.abs(l.z - d.minZ), Math.abs(l.z - d.maxZ))).toBeLessThan(0.1);   // on the deck's edge, where the rail is
    }
    for (const id of DECKS.map((d) => d.id)) expect(lamps.some((l) => l.id.startsWith(`${id}.`)), id).toBe(true);
  });
});

describe('the sports markers', () => {
  it('each spot gets its own, all inside or beside its ring and on the ground it stands on', () => {
    const d = sportDetails();
    for (const s of SPORT_SPOTS) {
      const mine = d.filter((b) => b.id.startsWith(`${s.id}.`));
      expect(mine.length, s.id).toBeGreaterThanOrEqual(3);
      const y = terrainY(s.at[0], s.at[1]);
      for (const b of mine) {
        expect(Math.hypot(b.x - s.at[0], b.z - s.at[1]), b.id).toBeLessThan(s.radius + 2);
        expect(b.y - b.h / 2, b.id).toBeGreaterThan(y - 0.15);
        expect(b.y + b.h / 2, b.id).toBeLessThan(y + 5.2);
      }
    }
    expect(townDetails({ sports: false }).length).toBe(townDetails({ sports: true }).length - d.length);
  });
});

describe('the boat', () => {
  const d = boatDetails();
  it('every detail is on the boat, above the water; the windows are proud of the cabin; the fenders hang on the dock\'s side', () => {
    for (const b of d) {
      expect(b.x - b.w / 2, b.id).toBeGreaterThanOrEqual(BOAT.hullMinX - 0.01); expect(b.x + b.w / 2, b.id).toBeLessThanOrEqual(BOAT.hullMaxX + 0.01);
      expect(Math.abs(b.z) + b.d / 2, b.id).toBeLessThanOrEqual(BOAT.halfBeam + 0.3);
      expect(b.y - b.h / 2, b.id).toBeGreaterThan(SEA_Y + 0.3);
    }
    for (const w of d.filter((b) => b.id.startsWith('boat.win.'))) expect(Math.abs(w.z) + w.d / 2).toBeGreaterThan(BOAT.cabinHalf);
    const fenders = d.filter((b) => b.id.startsWith('boat.fender'));
    expect(fenders.length).toBe(3);
    expect(boatOrigin().z).toBeGreaterThan(DOCK_Z);                     // the boat lies on the dock's +z side ...
    for (const f of fenders) expect(f.z).toBeLessThan(-BOAT.halfBeam);  // ... so its dock side is its −z
    const mast = d.find((b) => b.id === 'boat.mast')!;
    expect(mast.y - mast.h / 2).toBeCloseTo(BOAT.roofTop, 9);
    expect(mast.x).toBeGreaterThan(BOAT.cabinMinX); expect(mast.x).toBeLessThan(BOAT.cabinMaxX);
  });
});

describe('what it costs', () => {
  it('twelve triangles a box: under 2,000 in all', () => {
    const t = detailTris({ sports: true });
    console.log(`[coast.assetDetail] town +${t.town} triangles (${t.town / BOX_TRIS} boxes), boat +${t.boat} (${t.boat / BOX_TRIS} boxes)`);
    expect(t.town + t.boat).toBeLessThanOrEqual(2000);
    expect(t.town).toBe(townDetails({ sports: true }).length * 12);
  });

  it('the town\'s one mesh and the boat\'s one mesh carry them: more triangles, the same number of meshes', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);   // the models do not load under node
    const build = (detail: boolean) => {
      const engine = new NullEngine(), scene = new Scene(engine);
      const view = mountZoneView(scene, { streamOn: true, detail });
      const town = mountZoneTownView(scene, { townsfolk: 0, sports: true, heavyAfterSec: 1e9, detail });
      const tm = scene.getMeshByName('coast_town_built') as Mesh, bm = scene.getMeshByName('coast_boat') as Mesh;
      const out = { meshes: scene.meshes.length, townTris: tm.getTotalIndices() / 3, boatTris: bm.getTotalIndices() / 3 };
      town.dispose(); view.dispose(); scene.dispose(); engine.dispose();
      return out;
    };
    const off = build(false), on = build(true), t = detailTris({ sports: true });
    expect(on.meshes).toBe(off.meshes);
    expect(on.townTris - off.townTris).toBe(t.town);
    expect(on.boatTris - off.boatTris).toBe(t.boat);
  });
});
