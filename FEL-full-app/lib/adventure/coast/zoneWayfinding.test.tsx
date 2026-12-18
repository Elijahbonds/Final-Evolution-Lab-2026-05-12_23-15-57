// OPEN-WORLD PASS, phase 3 (lane/open-world-2): finding your way on the Coast — the map is the ground, the goal is your quest's
// place, and nothing the zone sends you to is a dead end.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ISLANDS, GULL_KEY, ZONE_MAX_X, ZONE_MAX_Z, ZONE_MIN_X, ZONE_MIN_Z, arrivalSpawn } from './zoneLayout';
import { HOUSES, SPORT_SPOTS, TOWNSFOLK } from './zoneTown';
import { QUESTS, type QuestEntry } from './zoneQuests';
import {
  COAST_WAYFINDING, MAP_H, MAP_W, compassTo, goalFor, mapDecks, mapMarks, mapRuns, questPlaceIds, reachableFrom, toZoneMap, wayStatus, zonePlaces, zonePos,
} from './zoneWayfinding';
import { CoastMiniMap } from '@/app/play/coast/wayfinding';

const quests = (state: Record<string, 0 | 1 | 2> = {}): QuestEntry[] => QUESTS.map((q) => ({ id: q.id, title: q.title, ask: q.ask, from: q.from, state: state[q.id] ?? 0 }));
const inRun = (x: number, z: number, kind: 'land' | 'shallows'): boolean => {
  const [px, py] = toZoneMap(x, z);
  return mapRuns().some((r) => r.kind === kind && px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h);
};

describe('coast.wayfinding', () => {
  it('ships OFF: nobody has seen where the map sits on a phone yet', () => {
    expect(COAST_WAYFINDING).toBe(0);
  });
});

describe('the map is the ground', () => {
  it('spans the zone, north up and the open sea on the left', () => {
    expect(toZoneMap(ZONE_MIN_X, ZONE_MIN_Z)).toEqual([0, 0]);
    expect(toZoneMap(ZONE_MAX_X, ZONE_MAX_Z)[0]).toBeCloseTo(MAP_W, 6);
    expect(toZoneMap(ZONE_MAX_X, ZONE_MAX_Z)[1]).toBeCloseTo(MAP_H, 6);
    expect(MAP_H).toBeCloseTo((MAP_W * (ZONE_MAX_Z - ZONE_MIN_Z)) / (ZONE_MAX_X - ZONE_MIN_X), 6);   // the zone's own shape, 512 m by 384 m
    expect(MAP_H).toBeCloseTo(90, 6);
  });

  it('every island and the mainland are land, the sandbar is shallows, the open sea is neither', () => {
    for (const isl of [...ISLANDS, GULL_KEY]) expect(inRun(isl.at[0], isl.at[1], 'land'), isl.id).toBe(true);
    expect(inRun(150, 0, 'land')).toBe(true);
    expect(inRun(-83, 24, 'shallows')).toBe(true);   // the sandbar's middle
    expect(inRun(-180, -180, 'land') || inRun(-180, -180, 'shallows')).toBe(false);
    expect(mapRuns().length).toBeLessThan(400);       // a few hundred rects, not 3,840 cells
    for (const r of mapRuns()) { expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.w).toBeLessThanOrEqual(MAP_W + 1e-6); }
  });

  it('carries the dock and the bridge, the boat, the four sports spots, and only the townsfolk whose quest is still on offer', () => {
    expect(mapDecks().length).toBe(2);
    const all = mapMarks(quests());
    expect(all.filter((m) => m.kind === 'boat').length).toBe(1);
    expect(all.filter((m) => m.kind === 'sport').map((m) => m.id)).toEqual(SPORT_SPOTS.map((s) => s.id));
    expect(all.filter((m) => m.kind === 'person').map((m) => m.id)).toEqual(TOWNSFOLK.filter((t) => t.questId).map((t) => t.id));
    expect(mapMarks(quests({ 'q.reefstone': 1, 'q.net': 2 })).filter((m) => m.kind === 'person').map((m) => m.id)).toEqual(['npc.kid']);
    for (const m of all) { expect(m.x).toBeGreaterThan(0); expect(m.x).toBeLessThan(MAP_W); expect(m.y).toBeGreaterThan(0); expect(m.y).toBeLessThan(MAP_H); expect(m.label).not.toContain('PLACEHOLDER'); }
  });
});

describe('the goal is where your quest sends you', () => {
  const dock = arrivalSpawn().pos;
  it('every quest has a place', () => {
    expect(questPlaceIds().sort()).toEqual(QUESTS.map((q) => q.id).sort());
  });
  it('none taken: the nearest of the townsfolk with a quest on offer (from the dock, the harbourmaster)', () => {
    const g = goalFor(quests(), dock)!;
    expect(g.why).toBe('offer');
    expect(g.id).toBe('npc.harbour');
  });
  it('a taken quest outranks an offer, and its place is the thing it asks for', () => {
    const g = goalFor(quests({ 'q.reefstone': 1 }), dock)!;
    expect(g.why).toBe('quest');
    expect(Math.hypot(g.x - ISLANDS[1].at[0], g.z - ISLANDS[1].at[1])).toBeLessThan(ISLANDS[1].radius);
    const net = SPORT_SPOTS.find((s) => s.id === 'volley.net')!;
    const g2 = goalFor(quests({ 'q.net': 1 }), dock)!;
    expect([g2.x, g2.z]).toEqual([net.at[0], net.at[1]]);
  });
  it('two taken: the nearer one; all done: nothing', () => {
    const reef = ISLANDS[1].at;
    expect(goalFor(quests({ 'q.reefstone': 1, 'q.net': 1 }), { x: reef[0], z: reef[1] })!.id).toBe('q.reefstone');
    expect(goalFor(quests({ 'q.reefstone': 1, 'q.net': 1 }), dock)!.id).toBe('q.net');
    expect(goalFor(quests({ 'q.reefstone': 2, 'q.net': 2, 'q.shell': 2 }), dock)).toBeNull();
  });
  it('the compass: north is −z, east is +x', () => {
    expect(compassTo(0, 0, 0, -10)).toBe('north');
    expect(compassTo(0, 0, 10, 0)).toBe('east');
    expect(compassTo(0, 0, 0, 10)).toBe('south');
    expect(compassTo(0, 0, -10, 0)).toBe('west');
    expect(compassTo(0, 0, -10, 10)).toBe('south-west');
  });
  it('the spoken line: the goal, its distance to 10 m and its compass point', () => {
    const g = goalFor(quests({ 'q.reefstone': 1 }), dock)!;
    expect(wayStatus(g, dock)).toMatch(/^Your quest: Reef Rock, \d+0 metres (south-)?west\.$/);
    expect(wayStatus(g, { x: g.x + 2, z: g.z })).toBe('Your quest: Reef Rock, right here.');
    expect(wayStatus(goalFor(quests(), dock), dock)).toMatch(/^Marisol has a quest for you, /);
    expect(wayStatus(null, dock)).toMatch(/^Coast map:/);
  });
});

describe('no dead ends', () => {
  const dock = arrivalSpawn().pos;
  const reach = reachableFrom(dock.x, dock.z);
  it('every spot, every one of the townsfolk, every creature\'s home and every island is reachable on foot from the dock', () => {
    const places = zonePlaces();
    expect(places.length).toBeGreaterThanOrEqual(1 + 4 + 4 + 4 + 3);
    for (const p of places) expect(reach(p.at[0], p.at[1]), p.id).toBe(true);
  });
  it('CONTROL: the open sea, the inside of a house and a point off the zone are not', () => {
    expect(reach(-180, -180)).toBe(false);
    const h = HOUSES[0];
    expect(reach((h.minX + h.maxX) / 2, (h.minZ + h.maxZ) / 2)).toBe(false);
    expect(reach(ZONE_MAX_X + 20, 0)).toBe(false);
  });
});

describe('the page\'s map', () => {
  it('draws nothing until the mode says where you are; then the land, the marks, you, and the goal with its line', () => {
    zonePos.reset();
    expect(renderToStaticMarkup(<CoastMiniMap quests={quests()} />)).toBe('');
    const dock = arrivalSpawn().pos;
    zonePos.set(dock.x, dock.z, 0);
    const html = renderToStaticMarkup(<CoastMiniMap quests={quests({ 'q.reefstone': 1 })} />);
    expect(html).toContain('data-testid="coast-minimap"');
    expect(html).toContain('data-testid="coast-minimap-goal"');
    expect(html).toContain('data-testid="coast-minimap-way"');
    expect(html).toContain('data-testid="coast-minimap-surf.break"');
    expect(html).toContain('Your quest: Reef Rock');
    const none = renderToStaticMarkup(<CoastMiniMap quests={quests({ 'q.reefstone': 2, 'q.net': 2, 'q.shell': 2 })} />);
    expect(none).not.toContain('coast-minimap-goal');
    zonePos.reset();
  });
});
