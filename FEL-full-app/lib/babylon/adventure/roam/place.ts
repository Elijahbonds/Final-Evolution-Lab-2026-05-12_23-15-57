/**
 * QUALITY PASS 18: where a roaming group may stand. Pure geometry over the world's two questions (how high is the ground;
 * can one point see another), so the same rules run in a headless test and on the page.
 *
 *   out of sight   a place is IN VIEW when it is within `farSightM` of the player, inside the camera's view cone
 *                  (`viewHalfAngleDeg` either side of where the camera looks) and nothing solid stands between. A group
 *                  only ever turns up at a place that is not in view. assumption: past `farSightM` a foe-sized body is a
 *                  few pixels; nobody has looked at one turning up at that range.
 *   far enough     never nearer the player than the spawn distance, never farther than the world keeps a group.
 *   safe ground    never within a safe spot: a named spawn point, a door or gate, the place of a story fight, a challenge
 *                  circle. The spots are read from the live world data (safeSpotsForYard, safeSpotsForStory).
 */

import type { Vec3 } from '../contracts';
import type { SandboxSpec } from '../world/sandbox';
import type { StoryMap } from '../world/story/storyMap';
import { ROAM_CHALLENGES_DATA, ROAM_ZONES, SAFE_WORLDS, pathLength, pathPoint, type RoamZone } from './data';
import { ROAM } from './switches';

export interface SafeSpot { x: number; z: number; r: number; why: 'spawn' | 'gate' | 'beat' | 'marker' }

export interface PlaceWorld {
  groundY(x: number, z: number): number | null;
  clear(a: Vec3, b: Vec3): boolean;
}

const planar = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Is `p` in the player's view: near enough, inside the camera's cone, and nothing solid between. */
export function inView(player: Readonly<Vec3>, camYaw: number, p: Readonly<Vec3>, world: Pick<PlaceWorld, 'clear'>): boolean {
  const dx = p.x - player.x, dz = p.z - player.z, d = Math.hypot(dx, dz);
  if (d > ROAM.farSightM) return false;
  if (d > 1e-6) {
    const cos = (dx * Math.sin(camYaw) + dz * Math.cos(camYaw)) / d;
    if (cos < Math.cos((ROAM.viewHalfAngleDeg * Math.PI) / 180)) return false;
  }
  return world.clear({ x: player.x, y: player.y + 1.5, z: player.z }, { x: p.x, y: p.y + 1, z: p.z });
}

export const inSafeSpot = (p: { x: number; z: number }, safe: readonly SafeSpot[]): SafeSpot | null => safe.find((s) => planar(p, s) < s.r) ?? null;

/** May a group stand at (x, z) of this zone at all (the ground is there and level with the zone, and it is not safe ground)? */
export function standable(zone: RoamZone, x: number, z: number, world: PlaceWorld, safe: readonly SafeSpot[]): boolean {
  const g = world.groundY(x, z);
  return g !== null && Math.abs(g - zone.y) <= 0.3 && !inSafeSpot({ x, z }, safe);
}

export interface PickOptions {
  rng: () => number;
  player: Readonly<Vec3>;
  camYaw: number;
  minM: number;
  maxM: number;
  safe: readonly SafeSpot[];
  world: PlaceWorld;
  tries?: number;
}

/** A place in the zone for a group, or null when none of the tries will do (the spawner looks again later). */
export function pickPlace(zone: RoamZone, o: PickOptions): Vec3 | null {
  const tries = o.tries ?? ROAM.spawnTries;
  for (let i = 0; i < tries; i++) {
    // a metre in from the zone's edge, so the group's members have room round it
    const x = zone.minX + 1.5 + o.rng() * Math.max(0, zone.maxX - zone.minX - 3);
    const z = zone.minZ + 1.5 + o.rng() * Math.max(0, zone.maxZ - zone.minZ - 3);
    if (!standable(zone, x, z, o.world, o.safe)) continue;
    const p = { x, y: zone.y, z };
    const d = planar(p, o.player);
    if (d < o.minM || d > o.maxM) continue;
    if (inView(o.player, o.camYaw, p, o.world)) continue;
    return p;
  }
  return null;
}

/** Where the members of a group of `n` stand round its place: a small ring, each on the ground (the place itself when not). */
export function memberSpots(at: Readonly<Vec3>, n: number, world: Pick<PlaceWorld, 'groundY'>, turn = 0): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 0; i < n; i++) {
    if (n === 1) { out.push({ x: at.x, y: at.y, z: at.z }); break; }
    const a = turn + (i / n) * Math.PI * 2, r = 1.4 + 0.3 * (i % 2);
    const x = at.x + Math.sin(a) * r, z = at.z + Math.cos(a) * r;
    const g = world.groundY(x, z);
    out.push(g !== null && Math.abs(g - at.y) <= 0.3 ? { x, y: at.y, z } : { x: at.x, y: at.y, z: at.z });
  }
  return out;
}

/** A place `dist` metres from a centre for a challenge's group: the first of eight directions, from `turn`, that is level ground. */
export function ringPlace(centre: { x: number; z: number }, y: number, dist: number, turn: number, world: Pick<PlaceWorld, 'groundY'>): Vec3 | null {
  for (let i = 0; i < 8; i++) {
    const a = turn + (i * Math.PI) / 4;
    const x = centre.x + Math.sin(a) * dist, z = centre.z + Math.cos(a) * dist;
    const g = world.groundY(x, z);
    if (g !== null && Math.abs(g - y) <= 0.3) return { x, y, z };
  }
  return null;
}

// ── safe ground, read from the live worlds ────────────────────────────────────────────────────────────────────────

const markerSpots = (worldIds: readonly string[]): SafeSpot[] =>
  ROAM_CHALLENGES_DATA.filter((c) => worldIds.includes(c.worldId)).map((c) => ({ x: c.marker.x, z: c.marker.z, r: ROAM.safeMarkerM, why: 'marker' as const }));

/** The test yard's safe ground: the party's spawn, the gate, the camp and the boss arena's spot, the challenge circles. */
export function safeSpotsForYard(spec: SandboxSpec): SafeSpot[] {
  const g = spec.gate;
  return [
    { x: spec.player.pos.x, z: spec.player.pos.z, r: ROAM.safeSpawnM, why: 'spawn' },
    { x: spec.partner.pos.x, z: spec.partner.pos.z, r: ROAM.safeSpawnM, why: 'spawn' },
    { x: (g.minX + g.maxX) / 2, z: (g.minZ + g.maxZ) / 2, r: ROAM.safeGateM, why: 'gate' },
    ...spec.camp.map((c) => ({ x: c.pos.x, z: c.pos.z, r: ROAM.safeBeatM, why: 'beat' as const })),
    { x: spec.boss.pos.x, z: spec.boss.pos.z, r: ROAM.safeBeatM, why: 'beat' },
    ...markerSpots([spec.id]),
  ];
}

/** The story map's safe ground: every named spawn point, every gate, every story fight's place, the challenge circles. */
export function safeSpotsForStory(map: StoryMap): SafeSpot[] {
  const out: SafeSpot[] = [];
  for (const w of map.worlds.values()) {
    for (const s of Object.values(w.spawns)) out.push({ x: s.pos.x, z: s.pos.z, r: ROAM.safeSpawnM, why: 'spawn' });
    for (const g of w.gates) out.push({ x: g.pos.x, z: g.pos.z, r: ROAM.safeGateM + g.radius, why: 'gate' });
    for (const e of w.encounters) {
      for (const m of e.monsters) out.push({ x: m.pos.x, z: m.pos.z, r: ROAM.safeBeatM, why: 'beat' });
      if (e.boss) out.push({ x: e.boss.pos.x, z: e.boss.pos.z, r: ROAM.safeBeatM, why: 'beat' });
    }
  }
  out.push(...markerSpots([...map.worlds.keys()]));
  return out;
}

/**
 * Authoring lint against a live world: every zone of these worlds lies inside the footprint on level ground with room to
 * stand (at least `minOpen01` of a 2 m grid is standable), and every challenge circle, ring, wave place and cart path of
 * these worlds is on level ground clear of spawn points, gates and story fights. Empty = the data fits the world.
 */
export function validateAgainstWorld(worldIds: readonly string[], world: PlaceWorld, safe: readonly SafeSpot[],
  footprint: (worldId: string) => { minX: number; maxX: number; minZ: number; maxZ: number } | null, minOpen01 = 0.5): string[] {
  const errs: string[] = [];
  for (const id of worldIds) if (SAFE_WORLDS.includes(id) && (ROAM_ZONES.some((z) => z.worldId === id) || ROAM_CHALLENGES_DATA.some((c) => c.worldId === id))) errs.push(`${id}: safe ground has a zone or a circle`);
  for (const z of ROAM_ZONES.filter((q) => worldIds.includes(q.worldId))) {
    const f = footprint(z.worldId);
    if (!f || z.minX < f.minX || z.maxX > f.maxX || z.minZ < f.minZ || z.maxZ > f.maxZ) { errs.push(`${z.id}: outside its world`); continue; }
    let all = 0, open = 0;
    for (let x = z.minX + 1; x <= z.maxX - 1; x += 2) for (let zz = z.minZ + 1; zz <= z.maxZ - 1; zz += 2) { all++; if (standable(z, x, zz, world, safe)) open++; }
    if (!(all > 0 && open / all >= minOpen01)) errs.push(`${z.id}: only ${open} of ${all} places can be stood on`);
  }
  const hard = safe.filter((s) => s.why !== 'marker');
  const level = (p: { x: number; z: number }, what: string) => {
    const g = world.groundY(p.x, p.z);
    if (g === null || Math.abs(g) > 0.3) errs.push(`${what}: not on level ground at (${p.x}, ${p.z})`);
  };
  for (const c of ROAM_CHALLENGES_DATA.filter((q) => worldIds.includes(q.worldId))) {
    level(c.marker, `${c.id} circle`);
    const near = inSafeSpot(c.marker, hard);
    if (near) errs.push(`${c.id}: its circle is on safe ground (${near.why})`);
    for (let i = 0; i < 8; i++) level({ x: c.marker.x + Math.sin((i * Math.PI) / 4) * 5, z: c.marker.z + Math.cos((i * Math.PI) / 4) * 5 }, `${c.id} ring`);
    if (!ringPlace(c.marker, 0, 9, 0, world)) errs.push(`${c.id}: no place for a group to come from`);
    if (c.kind === 'escort') {
      const len = pathLength(c.path);
      for (let m = 0; m <= len; m += 2) {
        const p = pathPoint(c.path, m);
        level(p, `${c.id} path`);
        const s = inSafeSpot(p, hard);
        if (s) { errs.push(`${c.id}: its path crosses safe ground (${s.why})`); break; }
      }
    }
  }
  return errs;
}
