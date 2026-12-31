// OPEN-WORLD PASS, phase 4 (lane/open-world-2): the Coast's richer ground — colour that costs no triangles, more dressing from
// the same seven models, all of it clear of everything you walk to, and its phone cost measured here.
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
import fs from 'node:fs';
import path from 'node:path';
import { Color3, NullEngine, Scene, VertexBuffer, type Mesh } from '@babylonjs/core';
import {
  COAST_STREAM_FULL, COAST_STREAM_KEEP, COAST_STREAM_LOD, DECKS, PROP_MODELS, SANDBAR, SEA_Y, ZONE_COLS, ZONE_MAX_X, ZONE_MAX_Z, ZONE_MIN_X, ZONE_MIN_Z, ZONE_ROWS,
  ZoneStreamer, deckAt, mainlandShoreX, pieceAt, propsDrawnAt, terrainY, walkable, zoneProps, type PropPlace, type Tier,
} from './zoneLayout';
import { ALL_SPOTS, HOUSES, STREET } from './zoneTown';
import { ZONE_CREATURES } from './zoneCreatures';
import { APART, COAST_RICH_GROUND, GROUND_LOOK, MARKER, dressingClear, enrichGround, groundNoise, pathDist, richProps, wadeDist, zonePaths } from './zoneDressing';
import { FINE_DIV, loadMasters, mountZoneView, terrainColor } from './zoneView';

const glb = (file: string) => `data:;base64,${fs.readFileSync(path.resolve(__dirname, '../../../public/models/props/nature', file)).toString('base64')}`;

describe('coast.richGround', () => {
  it('ships ON (the owner\'s pick, 2026-12-30)', () => {
    expect(COAST_RICH_GROUND).toBe(1);
  });
  it('leaves the shipped dressing alone: zoneProps() is what it was (the phone budget guard still measures the shipped zone)', () => {
    const before = JSON.stringify(zoneProps());
    richProps();
    expect(JSON.stringify(zoneProps())).toBe(before);
  });
});

describe('the extra dressing', () => {
  const rich = richProps();
  const ids = new Set(PROP_MODELS.map((m) => m.id));

  it('is a real amount of it, the same every load, from the seven models the zone already loads', () => {
    expect(rich.length).toBeGreaterThan(100);
    expect(rich.length).toBeLessThan(220);
    expect(JSON.stringify(richProps())).toBe(JSON.stringify(rich));
    for (const p of rich) expect(ids.has(p.model), p.model).toBe(true);
    expect(PROP_MODELS.length).toBe(7);
  });

  it('every prop stands on the terrain, inside the zone, clear of the decks, the town, the street, every spot and every creature\'s home', () => {
    for (const p of rich) {
      const at = `${p.model} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`;
      expect(p.y, at).toBeCloseTo(terrainY(p.x, p.z), 9);
      expect(dressingClear(p.x, p.z), at).toBe(true);
      expect(deckAt(p.x, p.z), at).toBeNull();
      for (const h of HOUSES) expect(p.x > h.minX - 2 && p.x < h.maxX + 2 && p.z > h.minZ - 2 && p.z < h.maxZ + 2, at).toBe(false);
      for (const s of ALL_SPOTS) expect(Math.hypot(p.x - s.at[0], p.z - s.at[1]), `${at} / ${s.id}`).toBeGreaterThan(s.radius + 2);
      for (const c of ZONE_CREATURES) expect(Math.hypot(p.x - c.home[0], p.z - c.home[1]), at).toBeGreaterThan(2.5);
      expect(p.x > STREET.x0 && p.x < STREET.x1 && Math.abs(p.z - STREET.z) < STREET.halfWidth, at).toBe(false);
    }
  });

  it('CONTROL: the rule sees what it guards — a house, a spot, the street, a deck and the open sea past the zone are not clear', () => {
    const h = HOUSES[0];
    expect(dressingClear((h.minX + h.maxX) / 2, (h.minZ + h.maxZ) / 2)).toBe(false);
    expect(dressingClear(ALL_SPOTS[1].at[0], ALL_SPOTS[1].at[1])).toBe(false);
    expect(dressingClear((STREET.x0 + STREET.x1) / 2, STREET.z + 3)).toBe(false);
    expect(dressingClear((DECKS[1].minX + DECKS[1].maxX) / 2, (DECKS[1].minZ + DECKS[1].maxZ) / 2)).toBe(false);
    expect(dressingClear(ZONE_MAX_X + 5, 0)).toBe(false);
    expect(dressingClear(150, -100)).toBe(true);   // open grass
  });

  it('no palm or bush is planted in the water or the wet sand; no new prop sits on top of a shipped one', () => {
    for (const p of rich) if (p.model.startsWith('palm') || p.model === 'bush') expect(p.y, `${p.model} ${p.x.toFixed(0)},${p.z.toFixed(0)}`).toBeGreaterThan(0.9);
    const shipped = zoneProps();
    let nearest = Infinity;
    for (const p of rich) for (const q of shipped) nearest = Math.min(nearest, Math.hypot(p.x - q.x, p.z - q.z));
    expect(nearest).toBeGreaterThanOrEqual(APART.shipped);
    let own = Infinity;
    rich.forEach((p, a) => rich.forEach((q, b) => { if (a < b) own = Math.min(own, Math.hypot(p.x - q.x, p.z - q.z)); }));
    expect(own).toBeGreaterThanOrEqual(APART.own);
  });

  it('the marker rocks stand in the water down both wading lines, off the crest you walk, and their tops are out of the water', async () => {
    const markers = rich.filter((p) => p.model === 'rockTall');
    expect(markers.length).toBeGreaterThanOrEqual(8);
    for (const m of markers) {
      expect(m.y).toBeLessThan(SEA_Y);
      expect(wadeDist(m.x, m.z)).toBeGreaterThan(SANDBAR.halfFlat + 1);   // not on the flat crest
      expect(wadeDist(m.x, m.z)).toBeLessThan(MARKER.offM + 0.01);
    }
    // the model's real height, through the zone's own loader
    const engine = new NullEngine(), scene = new Scene(engine);
    const masters = await loadMasters(scene, PROP_MODELS.find((x) => x.id === 'rockTall')!, glb('rock_tallA.glb'));
    let top = -Infinity;
    for (const mesh of masters) { mesh.refreshBoundingInfo(); top = Math.max(top, mesh.getBoundingInfo().boundingBox.maximum.y); }
    scene.dispose(); engine.dispose();
    expect(top).toBeGreaterThan(0.5);
    for (const m of markers) expect(m.y + top * m.scale, `marker ${m.x.toFixed(0)},${m.z.toFixed(0)} (model ${top.toFixed(2)} m tall)`).toBeGreaterThan(SEA_Y + 0.6);
  });
});

describe('the paths', () => {
  it('every path corner is a place you can stand, and the path is 0 m from its own corners', () => {
    for (const p of zonePaths()) for (const [x, z] of p) { expect(walkable(x, z), `${x.toFixed(0)},${z.toFixed(0)}`).toBe(true); expect(pathDist(x, z)).toBeLessThan(1e-6); }
    expect(zonePaths().length).toBe(5);
  });
});

describe('the ground\'s colour', () => {
  const base = (y: number, x: number, z: number) => terrainColor(y, x, z, new Color3());
  const lum = (c: { r: number; g: number; b: number }) => c.r + c.g + c.b;

  it('the land varies, by no more than the look says; the same point is the same colour every time', () => {
    let lo = Infinity, hi = -Infinity;
    // the dry sand between the tide line and the grass (brightness only there), on a coarse mesh (no tide line, no paths)
    for (let z = -150; z <= 150; z += 3) for (const d of [10, 14, 18]) {
      const x = mainlandShoreX(z) + d;
      const y = terrainY(x, z), b = base(y, x, z), c = enrichGround(base(y, x, z), y, x, z, false);
      if (y < GROUND_LOOK.tideY || y > 2.2) continue;
      const k = lum(c) / lum(b);
      lo = Math.min(lo, k); hi = Math.max(hi, k);
    }
    expect(hi - lo).toBeGreaterThan(0.04);                 // it does vary
    expect(lo).toBeGreaterThanOrEqual(1 - GROUND_LOOK.vary - 1e-6);
    expect(hi).toBeLessThanOrEqual(1 + GROUND_LOOK.vary + 1e-6);
    const y = terrainY(120, 40);
    expect(enrichGround(base(y, 120, 40), y, 120, 40, true)).toEqual(enrichGround(base(y, 120, 40), y, 120, 40, true));
    expect(Math.abs(groundNoise(120, 40))).toBeLessThanOrEqual(1);
  });

  it('a path is paler packed sand on a fine mesh; CONTROL: a coarse mesh does not paint it, and 8 m off the path it is not there', () => {
    const p = zonePaths()[1], [ax, az] = p[0], [bx, bz] = p[1];
    const x = ax + (bx - ax) * 0.6, z = az + (bz - az) * 0.6, y = terrainY(x, z);
    expect(y).toBeGreaterThan(GROUND_LOOK.tideY);
    const fine = enrichGround(base(y, x, z), y, x, z, true), coarse = enrichGround(base(y, x, z), y, x, z, false);
    expect(lum(fine)).not.toBeCloseTo(lum(coarse), 3);
    expect(Math.abs(fine.r - 0.93)).toBeLessThan(Math.abs(coarse.r - 0.93) + 1e-9);   // pulled toward the packed sand's red
    const ox = x + 8 * (bz - az) / Math.hypot(bx - ax, bz - az), oz = z - 8 * (bx - ax) / Math.hypot(bx - ax, bz - az), oy = terrainY(ox, oz);
    if (oy > GROUND_LOOK.tideY + 0.2 && pathDist(ox, oz) > 4) expect(lum(enrichGround(base(oy, ox, oz), oy, ox, oz, true))).toBeCloseTo(lum(enrichGround(base(oy, ox, oz), oy, ox, oz, false)), 9);
  });

  it('the wading line is paler through the water on its crest than the same depth away from it', () => {
    const mx = (SANDBAR.from[0] + SANDBAR.to[0]) / 2, mz = (SANDBAR.from[1] + SANDBAR.to[1]) / 2, y = terrainY(mx, mz);
    expect(y).toBeLessThan(-0.2); expect(y).toBeGreaterThan(-1.4);
    expect(lum(enrichGround(base(y, mx, mz), y, mx, mz, false))).toBeGreaterThan(lum(base(y, mx, mz)) + 0.02);
    // the same depth on the mainland's shelf, far from both lines: untouched
    const sz = -150; let sx = 60; while (terrainY(sx, sz) > y && sx > 0) sx -= 0.25;
    expect(wadeDist(sx, sz)).toBeGreaterThan(40);
    const sy = terrainY(sx, sz);
    expect(lum(enrichGround(base(sy, sx, sz), sy, sx, sz, false))).toBeCloseTo(lum(base(sy, sx, sz)), 9);
  });

  it('never leaves a colour outside 0..1', () => {
    for (let z = ZONE_MIN_Z; z <= ZONE_MAX_Z; z += 11) for (let x = ZONE_MIN_X; x <= ZONE_MAX_X; x += 11) {
      const y = terrainY(x, z), c = enrichGround(base(y, x, z), y, x, z, true);
      for (const v of [c.r, c.g, c.b]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
    }
  });

  it('the view paints it: with rich on the terrain\'s vertex colours change and the mesh does not (same vertices, same triangles)', () => {
    const colours = (rich: boolean) => {
      vi.spyOn(console, 'warn').mockImplementation(() => undefined);   // the prop models do not load under node
      const engine = new NullEngine(), scene = new Scene(engine);
      const view = mountZoneView(scene, { streamOn: true, rich });
      const out = (scene.meshes.filter((m) => m.name.startsWith('coast_t_c_')) as Mesh[]).map((m) => ({ name: m.name, n: m.getTotalVertices(), i: m.getTotalIndices(), col: Array.from(m.getVerticesData(VertexBuffer.ColorKind)!) }));
      view.dispose(); scene.dispose(); engine.dispose();
      return out;
    };
    const off = colours(false), on = colours(true);
    expect(on.length).toBe(off.length);
    expect(on.length).toBeGreaterThan(10);
    let changed = 0;
    on.forEach((m, k) => { expect(m.name).toBe(off[k].name); expect(m.n).toBe(off[k].n); expect(m.i).toBe(off[k].i); if (m.col.some((v, q) => Math.abs(v - off[k].col[q]) > 1e-4)) changed++; });
    expect(changed).toBeGreaterThan(on.length / 2);
    expect(FINE_DIV).toBe(32);
  });
});

/** The most triangles the extra props may add to any place you can stand. The shipped place is held to 42,900 (PLACE_TRIS,
 *  scripts/coast-zone-budget-tests.ts): this is the measured cost + 5 %, and turning the knob ON by default means raising that guard. */
const RICH_TRIS = 6628;   // measured 6,312 at piece 5,1 (+15 % on the shipped place)

describe('what it costs a phone', () => {
  it('the extra props add a measured, bounded number of triangles to the worst place you can stand, and the draws of at most two models', async () => {
    const engine = new NullEngine(), scene = new Scene(engine);
    const tris = new Map<string, number>();
    for (const m of PROP_MODELS) {
      const masters = await loadMasters(scene, m, glb(m.file));
      tris.set(m.id, masters.reduce((n, x) => n + x.getTotalIndices() / 3, 0));
    }
    scene.dispose(); engine.dispose();
    const rich = richProps(), shipped = zoneProps();
    const cost = (props: PropPlace[], tiers: ReadonlyMap<string, Tier>) => {
      let t = 0; const shown = new Set<string>();
      for (const p of props) { const m = PROP_MODELS.find((x) => x.id === p.model)!; if (propsDrawnAt(tiers.get(p.piece) ?? 'far', m)) { t += tris.get(m.id)!; shown.add(m.id); } }
      return { t, shown };
    };
    const standable = new Set<string>();
    for (let z = ZONE_MIN_Z + 2; z < ZONE_MAX_Z; z += 4) for (let x = ZONE_MIN_X + 2; x < ZONE_MAX_X; x += 4) if (walkable(x, z)) standable.add(pieceAt(x, z).join(','));
    let worstAdd = 0, worstAt = '', newModels = 0;
    for (const key of standable) {
      const [i, j] = key.split(',').map(Number);
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const s = new ZoneStreamer({ full: COAST_STREAM_FULL, lod: COAST_STREAM_LOD, keep: COAST_STREAM_KEEP });
        s.step(Math.max(0, Math.min(ZONE_COLS - 1, i + di)), Math.max(0, Math.min(ZONE_ROWS - 1, j + dj)));
        s.step(i, j);
        const a = cost(rich, s.tiers), b = cost(shipped, s.tiers);
        if (a.t > worstAdd) { worstAdd = a.t; worstAt = key; }
        newModels = Math.max(newModels, [...a.shown].filter((id) => !b.shown.has(id)).length);
      }
    }
    console.log(`[coast.richGround] ${rich.length} extra props; worst place ${worstAt}: +${worstAdd} triangles; models newly drawn somewhere: ${newModels}; per model ${JSON.stringify([...tris])}`);
    expect(worstAdd).toBeGreaterThan(0);
    expect(worstAdd).toBeLessThanOrEqual(RICH_TRIS);
    expect(RICH_TRIS).toBeLessThanOrEqual(Math.ceil(worstAdd * 1.05) + 1);   // the measurement + 5 %, not a raise
    // somewhere, a model the shipped zone was not drawing from that place is now drawn (a master per material: a draw or two each)
    expect(newModels).toBeLessThanOrEqual(2);
  });
});
