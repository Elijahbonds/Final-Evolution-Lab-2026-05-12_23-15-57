// lane/city-c4a (2026-12-16): the shared interior kit (docs/WORLD-LOCATIONS-SPEC.md §5.3). A room is data; what is drawn and what is
// solid come from the same spec; every room can be walked from its door to its desk and back to its way out; the world a room takes
// over gives the city back when it closes; the controller's in, out and fast-travel-out.
import { describe, expect, it, onTestFinished } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { pieceY } from '@/lib/babylon/adventure/world/pieces';
import {
  DOOR_W, KIT_KINDS, ROOM_H, ROOM_MAX_TRIS, ROOM_RING_R, entryAt, exitAt, kitSolid, roomBoxes, roomDeskId, roomExitId, roomSolids, roomSpotOf,
  roomSpots, roomTris, shade, type RoomSpec,
} from './roomKit';
import { NullEngine, Scene, TransformNode } from '@babylonjs/core';
import { ROOM_BAY, ROOM_BAY_R, mountRooms, roomUi, withRoomWorld } from './cityRooms';
import { roomGeometry } from './roomView';
import { ARTS_ROOMS } from '../cityArts';
import { HOUSE_ROOMS } from '../cityHouseRooms';   // lane/city-finish: Evolution Hall's wings, the Nexus Classroom and Help Desk

const PAL = { floor: '#808080', wall: '#A0A0A0', trim: '#404040', accent: '#C04040', lit: '#FFFFE0' };
const EVERY: RoomSpec = {
  id: 'test.every', w: 18, d: 14, palette: PAL, desk: [0, -2.4],
  items: KIT_KINDS.map((kind, i) => ({ kind, x: -7 + (i % 8) * 2, z: -5.5 + Math.floor(i / 8) * 2.2 })),
};

/** Ground under (x, z) in a room's solids, as the world sees it (the highest piece). */
const groundIn = (pieces: ReturnType<typeof roomSolids>) => (x: number, z: number): number | null => {
  let best: number | null = null;
  for (const p of pieces) { const y = pieceY(p, x, z); if (y !== null && (best === null || y > best)) best = y; }
  return best;
};

/** Every 0.25 m cell reached on foot from (x0, z0) on ground lower than a step, inside the room. */
function walk(spec: RoomSpec, from: readonly [number, number]): (x: number, z: number) => boolean {
  const g = groundIn(roomSolids(spec, [0, 0])), S = 0.25, nx = Math.ceil((spec.w + 2) / S), nz = Math.ceil((spec.d + 2) / S);
  const x0 = -spec.w / 2 - 1, z0 = -spec.d / 2 - 1, ok = (i: number, j: number) => { const y = g(x0 + i * S + S / 2, z0 + j * S + S / 2); return y !== null && y < 0.46; };
  const idx = (x: number, z: number) => Math.floor((x - x0) / S) + Math.floor((z - z0) / S) * nx;
  const seen = new Uint8Array(nx * nz), q = [idx(from[0], from[1])];
  seen[q[0]] = 1;
  while (q.length) {
    const c = q.pop()!, i = c % nx, j = (c - i) / nx;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
      const n = a + b * nx;
      if (seen[n] || !ok(a, b)) continue;
      seen[n] = 1; q.push(n);
    }
  }
  return (x, z) => seen[idx(x, z)] === 1;
}

describe('the kit', () => {
  it('every kind draws; the shell is quads facing in (floor up, ceiling down), the door in the +z wall', () => {
    const r = roomBoxes(EVERY);
    expect(r.boxes.length).toBeGreaterThan(KIT_KINDS.length);
    const n = r.quads.map((q) => q.n.join(','));
    expect(n).toContain('0,1,0');
    expect(n).toContain('0,-1,0');
    for (const q of r.quads) for (const p of q.p) {   // nothing outside the room's box
      expect(Math.abs(p[0])).toBeLessThanOrEqual(EVERY.w / 2 + 1e-9);
      expect(Math.abs(p[2])).toBeLessThanOrEqual(EVERY.d / 2 + 1e-9);
      expect(p[1]).toBeLessThanOrEqual(ROOM_H + 1e-9);
    }
    // the walls face IN: each wall's normal points at the room's centre
    for (const q of r.quads.filter((q) => q.n[1] === 0)) {
      const c = q.p.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[2] / 4], [0, 0]);
      expect(c[0] * q.n[0] + c[1] * q.n[2]).toBeLessThan(0);
    }
    // the daylight in the door: as wide as the door, on the +z wall
    expect(r.quads.some((q) => q.color === PAL.lit && Math.abs(q.p[1][0] - q.p[0][0] - DOOR_W) < 1e-9 && q.p[0][2] > EVERY.d / 2 - 0.1)).toBe(true);
  });

  it('a piece is turned about its centre: a quarter turn swaps its width and depth', () => {
    const one = (turn: 0 | 1) => roomBoxes({ ...EVERY, items: [{ kind: 'counter', x: 2, z: -1, w: 3, d: 0.8, turn }] }).boxes.filter((b) => b.solid);
    const [a, b] = [one(0)[0], one(1)[0]];
    expect(a.maxX - a.minX).toBeCloseTo(3);
    expect(b.maxZ - b.minZ).toBeCloseTo(3);
    expect((b.minX + b.maxX) / 2).toBeCloseTo(2);
    expect((b.minZ + b.maxZ) / 2).toBeCloseTo(-1);
  });

  it('what stands is what is drawn: every solid piece is a block where its boxes are, the low ones stepped on', () => {
    const solids = roomSolids(EVERY, [100, 50]);
    const drawn = roomBoxes(EVERY).boxes.filter((b) => b.solid && b.y0 <= 1.5);
    const blocks = solids.filter((p) => p.kind === 'block' && /\.p\d+$/.test(p.id));
    expect(blocks.length).toBe(drawn.length);
    for (const k of KIT_KINDS) if (!kitSolid(k)) expect(['chair', 'screen', 'light', 'stage', 'rug', 'mirror', 'seats', 'board']).toContain(k);
    // the four walls hold the player in, the door too (its ring is the way out)
    const g = groundIn(solids);
    for (const [x, z] of [[100, 50 - EVERY.d / 2 - 0.3], [100, 50 + EVERY.d / 2 + 0.3], [100 - EVERY.w / 2 - 0.3, 50], [100 + EVERY.w / 2 + 0.3, 50]]) expect(g(x, z)).toBeGreaterThan(2);
    expect(g(100, 50)).toBe(0);
  });

  it('two rings: the desk and the way out, by id, and never on a solid piece', () => {
    const spots = roomSpots(EVERY, [0, 0]);
    expect(spots.map((s) => s.id)).toEqual([roomDeskId('test.every'), roomExitId('test.every')]);
    expect(roomSpotOf(spots[0].id)).toEqual({ place: 'test.every', kind: 'desk' });
    expect(roomSpotOf(spots[1].id)).toEqual({ place: 'test.every', kind: 'exit' });
    expect(roomSpotOf('com.courts')).toBeNull();
    expect(roomSpotOf('room.sr.studio.out')).toEqual({ place: 'sr.studio', kind: 'exit' });
    expect(exitAt(EVERY)[1]).toBeGreaterThan(entryAt(EVERY)[1]);
  });

  it('shade() lightens and darkens', () => {
    expect(shade('#808080', 0)).toBe('#808080');
    expect(shade('#808080', 1)).toBe('#FFFFFF');
    expect(shade('#808080', -1)).toBe('#000000');
  });
});

describe('every arts room (lane/city-finish: and every house room), walked', () => {
  for (const [id, spec] of Object.entries({ ...ARTS_ROOMS, ...HOUSE_ROOMS })) {
    it(`${id}: in at the door, the desk and the way out reached on foot; the entry is in neither ring; small enough for a phone`, () => {
      expect(spec.id).toBe(id);
      const entry = entryAt(spec), reached = walk(spec, entry), g = groundIn(roomSolids(spec, [0, 0]));
      expect(g(entry[0], entry[1]), 'entry on the floor').toBe(0);
      for (const s of roomSpots(spec, [0, 0])) {
        expect(reached(s.x, s.z), `${s.kind} reached`).toBe(true);
        expect(Math.hypot(entry[0] - s.x, entry[1] - s.z), `${s.kind}: the entry is outside its ring`).toBeGreaterThan(ROOM_RING_R + 0.3);
      }
      // the rings do not overlap each other
      const [a, b] = roomSpots(spec, [0, 0]);
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(2 * ROOM_RING_R + 0.5);
      expect(roomTris(spec)).toBeLessThanOrEqual(ROOM_MAX_TRIS);
      for (const it of spec.items) {   // every piece inside the walls
        expect(Math.abs(it.x), `${it.kind} x`).toBeLessThan(spec.w / 2);
        expect(Math.abs(it.z), `${it.kind} z`).toBeLessThan(spec.d / 2);
      }
      // round the desk's ring (and a metre past it: a walker slows to a stop there) nothing you can stand inside of: the shots found
      // the studio's chair there, walked into and hiding the player's legs at the desk
      const [dx, dz] = spec.desk, R = ROOM_RING_R + 1;
      const into = roomBoxes(spec).boxes.filter((q) => !q.solid && q.y1 > 0.45 && q.y0 < 1.8
        && Math.max(q.minX - dx, 0, dx - q.maxX) ** 2 + Math.max(q.minZ - dz, 0, dz - q.maxZ) ** 2 < R * R);
      expect(into.length, 'a walk-through piece by the desk').toBe(0);
    });
  }
});

describe('the world a room takes over', () => {
  const base = {
    pieces: [], area: { minX: 0, maxX: 1, minZ: 0, maxZ: 1 }, spawn: { pos: { x: 0, y: 0, z: 0 }, yaw: 0 },
    source: { groundY: () => 7, clear: () => true, rails: { rails: [] } as never, walls: [] },
  };

  it('off: the world as it was; open: the room alone (the bay\'s floor, its walls); closed: the world again', () => {
    const w = withRoomWorld(base);
    expect(w.source.groundY(5, 5)).toBe(7);
    expect(w.rooms.active).toBe(false);
    const spec = ARTS_ROOMS['sr.studio'];
    w.rooms.set(roomSolids(spec, ROOM_BAY));
    expect(w.rooms.active).toBe(true);
    expect(w.source.groundY(ROOM_BAY[0], ROOM_BAY[1])).toBe(0);
    expect(w.source.groundY(5, 5)).toBeNull();
    expect(w.source.clear({ x: ROOM_BAY[0], y: 1, z: ROOM_BAY[1] }, { x: ROOM_BAY[0] + 20, y: 1, z: ROOM_BAY[1] })).toBe(false);   // the wall
    w.rooms.set(null);
    expect(w.source.groundY(ROOM_BAY[0], ROOM_BAY[1])).toBe(7);
  });

  it('every room fits inside the bay\'s radius (a player still in the room never reads as gone)', () => {
    for (const spec of Object.values({ ...ARTS_ROOMS, ...HOUSE_ROOMS })) expect(Math.hypot(spec.w / 2, spec.d / 2)).toBeLessThan(ROOM_BAY_R);
  });

  it('the page\'s asks are taken once', () => {
    roomUi.reset();
    roomUi.enter('sr.studio');
    expect(roomUi.take()).toEqual({ kind: 'enter', id: 'sr.studio' });
    expect(roomUi.take()).toBeNull();
    roomUi.exit();
    expect(roomUi.take()).toEqual({ kind: 'exit' });
  });
});

describe('the controller: in, out, and a fast travel from inside', () => {
  it('a room is ONE mesh with no texture; going in hides the city and Venice, puts you inside facing the desk; out puts you at the door', () => {
    // city.dressRooms ships 1 since 2026-12-30 and hangs the room's dressing (roomDress.test.ts holds it); this case is the bare room
    setFeelUser(true); setFeelSession(null); setFeelOverride('city.dressRooms', 0); onTestFinished(() => resetFeelForTests());
    const scene = new Scene(new NullEngine());
    const city = new TransformNode('city', scene), venice = new TransformNode('venice', scene);
    const w = withRoomWorld({ pieces: [], area: { minX: 0, maxX: 1, minZ: 0, maxZ: 1 }, spawn: { pos: { x: 0, y: 0, z: 0 }, yaw: 0 }, source: { groundY: () => 0, clear: () => true, rails: { rails: [] } as never, walls: [] } });
    const player = { pos: { x: 320, y: 0, z: -195 }, facingYaw: 0, warp: null as null | { x: number; y: number; z: number } };
    const snaps: Array<readonly [number, number]> = [];
    const door = { id: 'sr.studio', name: 'Groove Academy (music studio)', district: 'soundcheck', spec: ARTS_ROOMS['sr.studio'], back: [320, -195.8] as const, face: [320, -186.8] as const };
    const r = mountRooms({ scene, doors: [door], hook: w.rooms, player, roots: [city, venice], snap: (at) => snaps.push(at) });
    const meshes0 = scene.meshes.length;
    roomUi.enter('sr.studio');
    r.frame();
    expect(r.inside()).toBe('sr.studio');
    expect(roomUi.getSnapshot().inside).toBe('sr.studio');
    expect(scene.meshes.length - meshes0).toBe(1);
    expect(scene.textures.length).toBe(0);
    expect([city.isEnabled(), venice.isEnabled()]).toEqual([false, false]);
    expect(w.rooms.active).toBe(true);
    const e = entryAt(door.spec);
    expect(player.warp).toEqual({ x: ROOM_BAY[0] + e[0], y: 0, z: ROOM_BAY[1] + e[1] });
    expect(player.facingYaw).toBeCloseTo(Math.PI);   // facing −z, the desk
    // the desk's ring, after the dwell
    Object.assign(player.pos, player.warp); player.warp = null;
    const desk = roomSpots(door.spec, ROOM_BAY)[0];
    expect(r.spot(desk.x, desk.z, 0.1)).toBeNull();
    expect(r.spot(desk.x, desk.z, 0.2)?.id).toBe('room.sr.studio');
    expect(r.savePos()).toEqual({ x: 320, z: -195.8, yaw: expect.any(Number) });
    roomUi.exit();
    r.frame();
    expect(r.inside()).toBeNull();
    expect([city.isEnabled(), venice.isEnabled()]).toEqual([true, true]);
    expect(w.rooms.active).toBe(false);
    expect(player.warp).toEqual({ x: 320, y: 0, z: -195.8 });
    expect(scene.meshes.length).toBe(meshes0);
    expect(r.spot(desk.x, desk.z, 0.5)).toBeUndefined();   // outside: the city's walk-ups decide
    // in again, then a fast travel lands somewhere else: the room closes itself, no warp of its own
    roomUi.enter('sr.studio'); r.frame();
    player.warp = null; Object.assign(player.pos, { x: 608, z: 52 });
    r.frame();
    expect(r.inside()).toBeNull();
    expect(player.warp).toBeNull();
    expect(city.isEnabled()).toBe(true);
    r.dispose();
    expect(snaps.length).toBe(3);
  });

  it('the geometry is the kit\'s: two triangles a quad, five quads a box', () => {
    const spec = ARTS_ROOMS['sr.cypher'], d = roomBoxes(spec), g = roomGeometry(spec);
    expect(g.indices.length / 3).toBe(d.quads.length * 2 + d.boxes.length * 10);
    expect(g.indices.length / 3).toBe(roomTris(spec));
  });
});
