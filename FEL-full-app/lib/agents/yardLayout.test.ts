import { describe, expect, it } from 'vitest';
import { v1Area } from '@/lib/adventure/venice/hubWorld';
import { FLEET } from './fleet';
import {
  DEEPEST_RANK, HUB_MAX_X, PATH_HALF_W, PATH_JOIN_M, PATH_Z, RANK_STEP_Z, RANK_WIDTH, RANK_Z0, STATION_STEP_X, YARD,
  inYard, layOutStations, overlaps, yardEntry, yardGate, yardHeart, yardPieces,
  type StationWanted,
} from './yardLayout';

const wantedFromFleet = (): StationWanted[] => FLEET.map((a) => ({ id: a.id, name: a.name, post: a.post }));

describe('where the yard is', () => {
  it('sits outside the hub grid, so it squats on no district\u2019s planned content', () => {
    // Every cell of the 5-column grid belongs to a district, and protoScene.ts stands a placeholder block in each.
    // Two earlier drafts stood ranks of desks inside the town's blocks and then inside the stage/screen/arcade column.
    expect(YARD.minX).toBeGreaterThan(HUB_MAX_X);
  });

  it('runs its path from the hub grid\u2019s east edge, so the yard is reachable on foot', () => {
    const path = yardPieces().find((p) => p.id === 'yard.path')!;
    expect(path.minX).toBe(HUB_MAX_X - PATH_JOIN_M);   // it reaches back into the town, so the way out is visible from it
    expect(path.maxX).toBe(YARD.minX);
  });

  it('never overlaps the shipped V1 walkable area', () => {
    // THE RULE: the yard adds ground east of the courts. Nothing of V1's park moves to make room for it.
    expect(overlaps(YARD, v1Area())).toBe(false);
    expect(YARD.minX).toBeGreaterThan(v1Area().maxX);
  });

  it('makes the path as wide as it says it is', () => {
    const path = yardPieces().find((p) => p.id === 'yard.path')!;
    expect(path.maxZ - path.minZ).toBe(PATH_HALF_W * 2);
  });

  it('rims the yard on every side but the gap the path comes through', () => {
    const ids = yardPieces().map((p) => p.id);
    for (const side of ['yard.rim.n', 'yard.rim.s', 'yard.rim.e', 'yard.rim.w.n', 'yard.rim.w.s']) expect(ids).toContain(side);
    // the west rim is broken exactly at the path
    const wn = yardPieces().find((p) => p.id === 'yard.rim.w.n')!;
    const ws = yardPieces().find((p) => p.id === 'yard.rim.w.s')!;
    expect(wn.maxZ).toBe(PATH_Z - PATH_HALF_W);
    expect(ws.minZ).toBe(PATH_Z + PATH_HALF_W);
  });

  it('starts the walker on the path, looking up the ranks', () => {
    const e = yardEntry();
    expect(e.pos.z).toBe(PATH_Z);
    expect(inYard(e.pos.x, e.pos.z)).toBe(true);
  });
});

describe('layOutStations', () => {
  it('stands every agent of the fleet, once', () => {
    const got = layOutStations(wantedFromFleet());
    expect(got).toHaveLength(FLEET.length);
    expect(new Set(got.map((s) => s.id)).size).toBe(FLEET.length);
  });

  it('keeps every station inside the yard, fleet and lane workers together', () => {
    const wanted = [...wantedFromFleet(), ...Array.from({ length: 8 }, (_, i) => ({ id: `lane:${i}`, name: `l${i}`, post: 'lane' as const }))];
    for (const s of layOutStations(wanted)) {
      expect(inYard(s.at[0], s.at[1]), `${s.id} at ${s.at.join(',')}`).toBe(true);
    }
  });

  it('is deterministic: the same input gives the same places', () => {
    expect(layOutStations(wantedFromFleet())).toEqual(layOutStations(wantedFromFleet()));
  });

  it('wraps a group wider than a rank into the row behind it', () => {
    const many = Array.from({ length: RANK_WIDTH + 2 }, (_, i) => ({ id: `r${i}`, name: `r${i}`, post: 'role' as const }));
    const got = layOutStations(many);
    expect(got[RANK_WIDTH - 1].rank).toBe(got[0].rank);
    expect(got[RANK_WIDTH].rank).toBe(got[0].rank + 1);
    expect(got[RANK_WIDTH].slot).toBe(0);
  });

  it('does not stand two bodies in the same place', () => {
    const wanted = [...wantedFromFleet(), ...Array.from({ length: 8 }, (_, i) => ({ id: `lane:${i}`, name: `l${i}`, post: 'lane' as const }))];
    const seen = new Set(layOutStations(wanted).map((s) => `${s.at[0]},${s.at[1]}`));
    expect(seen.size).toBe(wanted.length);
  });

  it('spaces a rank evenly, west to east', () => {
    const got = layOutStations([
      { id: 'a', name: 'a', post: 'hub' }, { id: 'b', name: 'b', post: 'hub' },
    ]);
    expect(got[1].at[0] - got[0].at[0]).toBe(STATION_STEP_X);
    expect(got[1].at[1]).toBe(got[0].at[1]);
  });

  it('faces every body the same way, toward the path you arrive on', () => {
    const yaws = new Set(layOutStations(wantedFromFleet()).map((s) => s.yaw));
    expect(yaws.size).toBe(1);
  });

  it('puts the lane workers behind the named posts', () => {
    const got = layOutStations([
      { id: 'builder', name: 'Builder', post: 'builder' },
      { id: 'lane:x', name: 'x', post: 'lane' },
    ]);
    const builder = got.find((s) => s.id === 'builder')!;
    const lane = got.find((s) => s.id === 'lane:x')!;
    expect(lane.rank).toBeGreaterThan(builder.rank);
    expect(lane.at[1]).toBeLessThan(builder.at[1]);   // further north = further up the yard
  });
});

describe('the yard is deep enough for the whole fleet', () => {
  it('holds the deepest rank the layout can produce, with room to stand', () => {
    const wanted = [
      ...wantedFromFleet(),
      ...Array.from({ length: 8 }, (_, i) => ({ id: `lane:${i}`, name: `l${i}`, post: 'lane' as const })),
    ];
    const deepest = Math.max(...layOutStations(wanted).map((s) => s.rank));
    expect(deepest).toBeLessThanOrEqual(DEEPEST_RANK);
    expect(RANK_Z0 - DEEPEST_RANK * RANK_STEP_Z).toBeGreaterThan(YARD.minZ);
  });
});

describe('walking in from the hub', () => {
  it('the gate stands inside the hub, not in the yard — so walking in is a walk', () => {
    const g = yardGate();
    expect(g.pos.x).toBeLessThan(HUB_MAX_X);        // still in the town
    expect(g.pos.x).toBeLessThan(YARD.minX);        // and short of the yard
    expect(inYard(g.pos.x, g.pos.z)).toBe(false);
  });

  it('the gate stands on the path, and faces the ranks rather than along it', () => {
    const g = yardGate();
    expect(g.lookAt.x).toBeGreaterThan(g.pos.x);    // looking east, toward the yard
    expect(g.lookAt).toEqual(yardHeart());          // at the bodies, not at the empty ground the path crosses
    const path = yardPieces().find((p) => p.id === 'yard.path');
    expect(path).toBeTruthy();
    expect(g.pos.x).toBeGreaterThanOrEqual(Math.min(path!.minX, path!.maxX));
    expect(path!.minZ).toBeLessThanOrEqual(g.pos.z);
    expect(path!.maxZ).toBeGreaterThanOrEqual(g.pos.z);
  });

  it('the heart it faces is the middle of the standing ranks, and inside the yard', () => {
    const h = yardHeart();
    const st = layOutStations(FLEET.map((a) => ({ id: a.id, name: a.name, post: a.post })));
    const xs = st.map((p) => p.at[0]), zs = st.map((p) => p.at[1]);
    expect(h.x).toBeGreaterThanOrEqual(Math.min(...xs));
    expect(h.x).toBeLessThanOrEqual(Math.max(...xs));
    expect(h.z).toBeGreaterThanOrEqual(Math.min(...zs));
    expect(h.z).toBeLessThanOrEqual(Math.max(...zs));
    expect(inYard(h.x, h.z)).toBe(true);
  });

  it('the walk from the gate to the first body is short enough to be worth taking', () => {
    const g = yardGate();
    const steps = YARD.minX - g.pos.x;
    expect(steps).toBeGreaterThan(4);               // far enough that it reads as arriving somewhere
    expect(steps).toBeLessThan(40);                 // close enough that it is not a hike
  });

  it('the ground runs unbroken from the hub to the yard — no gap to look across', () => {
    const ps = yardPieces();
    const apron = ps.find((p) => p.id === 'yard.apron')!;
    const floor = ps.find((p) => p.id === 'yard.floor')!;
    expect(apron.minX).toBe(HUB_MAX_X);            // starts where the hub's own tiles stop
    expect(apron.maxX).toBe(floor.minX);           // and meets the yard with nothing between
    expect(apron.minZ).toBeLessThanOrEqual(floor.minZ);
    expect(apron.maxZ).toBeGreaterThanOrEqual(floor.maxZ);
  });
});
