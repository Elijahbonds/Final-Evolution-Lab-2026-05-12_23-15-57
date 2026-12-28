/**
 * QUALITY PASS 18: what roams, where, and the four challenges, as data. Pure: no Babylon, no host.
 *
 *   encounters   small groups of the five foes the fights already have (combat/monsters/defs.ts MONSTERS). No new foe, no new
 *                move: a group is a list of kinds, a size that grows with the player's level, and the element it leans on.
 *   zones        where a group may turn up, per world, declared HERE against the worlds as they are built (world/sandbox.ts,
 *                world/ch1/world1.ts). The world files are not edited; roam/roam.test.ts holds every zone and circle to the
 *                live world data (on the ground, inside the footprint, clear of spawn points, gates and story fights).
 *                The hub has no zone and never gets one (validateRoamData refuses it): the hub is safe ground.
 *   challenges   four, each a circle to step into. Played today by one person and their partner; the state machine takes
 *                the number of players as an input, so a second person is a number, not a rewrite (roam/challenge.ts).
 *
 * WORDS. Foes are restored and groups calm; nothing here is beaten, hurt or ended (docs/ADVENTURE-PLAN.md, "Clean combat").
 * Names are the agent's drafts: the owner names things in this game. assumption: every number.
 */

import type { Element } from '../contracts';
import type { MonsterArchetype } from '../combat/monsters/defs';

// ── encounters ────────────────────────────────────────────────────────────────────────────────────────────────────

export interface RoamEncounterDef {
  id: string;
  /** What the HUD calls the group (a draft). */
  label: string;
  /** The members in the order they are added: a group of size n is the first n. */
  fill: readonly MonsterArchetype[];
  /** Group size by the player's Adventure level: the last row whose `fromLevel` the player has reached. */
  sizes: readonly { fromLevel: number; size: number }[];
  /** The element every member leans on (null = each kind keeps its own). */
  element: Element | null;
  /** Never offered below this level. */
  minLevel: number;
  /** XP for restoring the whole group, paid once, through the bus event the story's own rewards use. */
  xp: number;
}

export const ROAM_ENCOUNTERS_DATA: readonly RoamEncounterDef[] = [
  { id: 'roam.swarmlings', label: 'Restless swarmlings', fill: ['swarm', 'swarm', 'swarm', 'swarm', 'swarm'],
    sizes: [{ fromLevel: 1, size: 2 }, { fromLevel: 3, size: 3 }, { fromLevel: 6, size: 4 }, { fromLevel: 10, size: 5 }],
    element: null, minLevel: 1, xp: 20 },
  { id: 'roam.skitters', label: 'Restless skitters', fill: ['skitter', 'skitter', 'swarm', 'skitter'],
    sizes: [{ fromLevel: 2, size: 2 }, { fromLevel: 5, size: 3 }, { fromLevel: 9, size: 4 }],
    element: 'wind', minLevel: 2, xp: 25 },
  { id: 'roam.casters', label: 'Restless casters', fill: ['caster', 'swarm', 'swarm', 'caster'],
    sizes: [{ fromLevel: 3, size: 2 }, { fromLevel: 6, size: 3 }, { fromLevel: 10, size: 4 }],
    element: 'lightning', minLevel: 3, xp: 30 },
  { id: 'roam.flyers', label: 'Restless flyers', fill: ['flyer', 'flyer', 'skitter'],
    sizes: [{ fromLevel: 4, size: 2 }, { fromLevel: 8, size: 3 }],
    element: 'wind', minLevel: 4, xp: 30 },
  { id: 'roam.brute', label: 'A restless brute', fill: ['brute', 'swarm', 'swarm'],
    sizes: [{ fromLevel: 5, size: 1 }, { fromLevel: 8, size: 2 }, { fromLevel: 12, size: 3 }],
    element: 'earth', minLevel: 5, xp: 40 },
];

export const encounterById = (id: string): RoamEncounterDef | null => ROAM_ENCOUNTERS_DATA.find((e) => e.id === id) ?? null;

/**
 * A group's size: the row for the level, one more with two or more players, never more than the group has members or the
 * `cap` (the live budget) allows. 0 = the group cannot be offered (the level is under its first row, or there is no room).
 */
export function groupSizeFor(def: RoamEncounterDef, level: number, players: number, cap: number): number {
  let size = 0;
  for (const r of def.sizes) if (level >= r.fromLevel) size = r.size;
  if (size <= 0 || level < def.minLevel) return 0;
  if (players >= 2) size += 1;
  return Math.max(0, Math.min(size, def.fill.length, Math.floor(cap)));
}

// ── zones ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface RoamZone {
  id: string;
  /** The world it belongs to: 'sandbox' (the test yard) or a story world's id. */
  worldId: string;
  minX: number; maxX: number; minZ: number; maxZ: number;
  /** The ground's height across the zone (a zone is flat ground). */
  y: number;
  /** The groups that may turn up here. */
  encounters: readonly string[];
}

export const YARD_WORLD = 'sandbox';
/** The story's hub: safe ground, no zone, no circle. */
export const SAFE_WORLDS: readonly string[] = ['hub'];

export const ROAM_ZONES: readonly RoamZone[] = [
  // the test yard: the open ground either side of the lane, clear of the spawn, the rail loop, the slope and the camp
  { id: 'yard.east', worldId: YARD_WORLD, minX: 44, maxX: 60, minZ: 24, maxZ: 138, y: 0,
    encounters: ['roam.swarmlings', 'roam.skitters', 'roam.casters', 'roam.flyers', 'roam.brute'] },
  { id: 'yard.west', worldId: YARD_WORLD, minX: -60, maxX: -44, minZ: 24, maxZ: 138, y: 0,
    encounters: ['roam.swarmlings', 'roam.skitters', 'roam.flyers'] },
  { id: 'yard.mid', worldId: YARD_WORLD, minX: 10, maxX: 21, minZ: 44, maxZ: 136, y: 0,
    encounters: ['roam.swarmlings', 'roam.skitters'] },
  // Chapter 1's world: only its last arena has open ground clear of every spawn point and story fight (the field's camps
  // sit 40 m apart along a 36 m lane). Roaming runs there only between chapters (roam/mount.ts: never while a chapter runs).
  { id: 'w1.arena.east', worldId: 'w1', minX: 15, maxX: 27, minZ: -166, maxZ: -126, y: 0,
    encounters: ['roam.swarmlings', 'roam.skitters', 'roam.casters', 'roam.brute'] },
  { id: 'w1.arena.west', worldId: 'w1', minX: -27, maxX: -15, minZ: -166, maxZ: -126, y: 0,
    encounters: ['roam.swarmlings', 'roam.skitters', 'roam.flyers'] },
];

export const zonesOf = (worldIds: readonly string[]): RoamZone[] => ROAM_ZONES.filter((z) => worldIds.includes(z.worldId));

// ── challenges ────────────────────────────────────────────────────────────────────────────────────────────────────

export type ChallengeKind = 'holdRing' | 'restoreGroups' | 'escort' | 'auraTogether';

export interface ChallengeBase {
  id: string;
  kind: ChallengeKind;
  /** The HUD's name for it and its one line of what to do (drafts). */
  title: string;
  brief: string;
  worldId: string;
  /** The circle you step into, and its radius. */
  marker: { x: number; z: number };
  markerR: number;
  /** Out of time = not this time. */
  timeLimitSec: number;
  /** XP for the first clear of a day (a later clear the same day pays nothing). */
  xp: number;
}

/** Hold the lantern ring: stay inside it until the count is full. Groups come while you hold. */
export interface HoldRingDef extends ChallengeBase {
  kind: 'holdRing';
  radiusM: number;
  holdSec: number;
  /** The ring may stand empty this long before the light goes out. */
  emptyGraceSec: number;
  /** Groups that come, by the seconds held. */
  waves: readonly { atHeldSec: number; encounter: string }[];
}

/** Restore the groups, one after another, without taking too many hits. */
export interface RestoreGroupsDef extends ChallengeBase {
  kind: 'restoreGroups';
  encounters: readonly string[];
  /** Hits the players may take: with one player the next hit after this many ends it; two or more players get one more. */
  hitsAllowed: number;
  /** The quiet between one group and the next, seconds. */
  gapSec: number;
}

/** Walk the lantern cart along its path. It rolls only while someone walks with it; a foe beside it dims its light. */
export interface EscortDef extends ChallengeBase {
  kind: 'escort';
  path: readonly { x: number; z: number }[];
  speedMps: number;
  /** The cart rolls while a player is within this of it. */
  nearM: number;
  light: number;
  /** Light lost a second for each roused foe within `foeNearM` of the cart. */
  dimPerFoeSec: number;
  foeNearM: number;
  /** Groups that come, by how far along the path the cart is (0..1). */
  waves: readonly { atPath01: number; encounter: string }[];
}

/** Break a warden's aura together: only the partner's element, and the partner's own hits, wear it down. */
export interface AuraTogetherDef extends ChallengeBase {
  kind: 'auraTogether';
  /** The warden is this kind of foe, with its health multiplied so the aura goes first. */
  foe: MonsterArchetype;
  hpMult: number;
  aura: number;
  /** With two or more taking part the aura is this much bigger. */
  auraDuoMult: number;
  /** With two or more taking part a hit wears the aura only if another of them also landed one within this, seconds. */
  togetherSec: number;
}

export type ChallengeDef = HoldRingDef | RestoreGroupsDef | EscortDef | AuraTogetherDef;

const base = (id: string, title: string, brief: string, worldId: string, x: number, z: number, timeLimitSec: number, xp: number) =>
  ({ id, title, brief, worldId, marker: { x, z }, markerR: 2.5, timeLimitSec, xp });

const HOLD = { radiusM: 5, holdSec: 60, emptyGraceSec: 6 } as const;
const AURA = { foe: 'brute', hpMult: 4, aura: 100, auraDuoMult: 1.6, togetherSec: 5 } as const;

export const ROAM_CHALLENGES_DATA: readonly ChallengeDef[] = [
  // ── the test yard: all four, on the open south apron and the east side ──
  { ...base('yard.ring', 'Hold the lantern ring', 'Stay inside the ring with your partner until the lantern is full.', YARD_WORLD, 30, -8, 150, 60),
    kind: 'holdRing', ...HOLD, waves: [{ atHeldSec: 10, encounter: 'roam.skitters' }, { atHeldSec: 35, encounter: 'roam.flyers' }] },
  { ...base('yard.three', 'Restore three groups', 'Three groups come one after another. Restore them all, and do not get hit twice.', YARD_WORLD, -30, -8, 240, 80),
    kind: 'restoreGroups', encounters: ['roam.swarmlings', 'roam.skitters', 'roam.casters'], hitsAllowed: 1, gapSec: 3 },
  { ...base('yard.cart', 'Guide the lantern cart', 'Walk beside the lantern cart to the end of its path. Keep restless foes away from its light.', YARD_WORLD, 52, 8, 240, 80),
    kind: 'escort', path: [{ x: 52, z: 14 }, { x: 52, z: 60 }, { x: 48, z: 100 }, { x: 52, z: 134 }], speedMps: 2.2, nearM: 8,
    light: 100, dimPerFoeSec: 8, foeNearM: 4, waves: [{ atPath01: 0.25, encounter: 'roam.swarmlings' }, { atPath01: 0.65, encounter: 'roam.skitters' }] },
  { ...base('yard.aura', 'Break the aura together', 'A warden stands behind an aura. Only your partner and your partner element can wear it down.', YARD_WORLD, -52, 8, 180, 100),
    kind: 'auraTogether', ...AURA },
  // ── Chapter 1's last arena, between chapters ──
  { ...base('w1.ring', 'Hold the lantern ring', 'Stay inside the ring with your partner until the lantern is full.', 'w1', -18, -148, 150, 60),
    kind: 'holdRing', ...HOLD, waves: [{ atHeldSec: 10, encounter: 'roam.skitters' }, { atHeldSec: 35, encounter: 'roam.swarmlings' }] },
  { ...base('w1.aura', 'Break the aura together', 'A warden stands behind an aura. Only your partner and your partner element can wear it down.', 'w1', 18, -148, 180, 100),
    kind: 'auraTogether', ...AURA },
];

export const challengeById = (id: string): ChallengeDef | null => ROAM_CHALLENGES_DATA.find((c) => c.id === id) ?? null;
export const challengesOf = (worldIds: readonly string[]): ChallengeDef[] => ROAM_CHALLENGES_DATA.filter((c) => worldIds.includes(c.worldId));

/** Where a challenge is played: the ring and the circle share a centre; the cart has its path. */
export function challengeCentre(def: ChallengeDef): { x: number; z: number } { return def.marker; }

/** The length of an escort's path, metres. */
export function pathLength(path: readonly { x: number; z: number }[]): number {
  let m = 0;
  for (let i = 1; i < path.length; i++) m += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
  return m;
}

/** The point `m` metres along a path (held at its ends). */
export function pathPoint(path: readonly { x: number; z: number }[], m: number): { x: number; z: number } {
  let left = Math.max(0, m);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], seg = Math.hypot(b.x - a.x, b.z - a.z);
    if (left <= seg && seg > 0) { const k = left / seg; return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }; }
    left -= seg;
  }
  const end = path[path.length - 1];
  return { x: end.x, z: end.z };
}

// ── authoring lint ────────────────────────────────────────────────────────────────────────────────────────────────

/** Empty = the data is consistent with itself. (Against the live worlds: roam/place.ts validateAgainstWorld.) */
export function validateRoamData(): string[] {
  const errs: string[] = [];
  const ids = new Set<string>();
  const once = (id: string) => { if (ids.has(id)) errs.push(`${id}: used twice`); ids.add(id); };
  for (const e of ROAM_ENCOUNTERS_DATA) {
    once(e.id);
    if (!e.fill.length) errs.push(`${e.id}: no members`);
    if (!e.sizes.length || e.sizes[0].fromLevel !== e.minLevel) errs.push(`${e.id}: the first size row must start at its minimum level`);
    for (let i = 1; i < e.sizes.length; i++) if (!(e.sizes[i].fromLevel > e.sizes[i - 1].fromLevel && e.sizes[i].size >= e.sizes[i - 1].size)) errs.push(`${e.id}: sizes must grow with the level`);
    if (e.sizes.some((s) => s.size < 1 || s.size > e.fill.length)) errs.push(`${e.id}: a size outside its members`);
    if (!(e.xp > 0 && e.xp <= 60)) errs.push(`${e.id}: xp out of range`);
  }
  for (const z of ROAM_ZONES) {
    once(z.id);
    if (SAFE_WORLDS.includes(z.worldId)) errs.push(`${z.id}: the hub is safe ground`);
    if (!(z.maxX - z.minX >= 8 && z.maxZ - z.minZ >= 8)) errs.push(`${z.id}: too small`);
    if (!z.encounters.length) errs.push(`${z.id}: nothing roams here`);
    for (const id of z.encounters) if (!encounterById(id)) errs.push(`${z.id}: unknown group ${id}`);
    if (!z.encounters.some((id) => encounterById(id)?.minLevel === 1)) errs.push(`${z.id}: nothing for a level 1 player`);
  }
  for (const c of ROAM_CHALLENGES_DATA) {
    once(c.id);
    if (SAFE_WORLDS.includes(c.worldId)) errs.push(`${c.id}: the hub is safe ground`);
    if (!(c.timeLimitSec > 0 && c.xp > 0 && c.xp <= 120)) errs.push(`${c.id}: time or xp out of range`);
    const groups = c.kind === 'holdRing' ? c.waves.map((w) => w.encounter) : c.kind === 'restoreGroups' ? [...c.encounters] : c.kind === 'escort' ? c.waves.map((w) => w.encounter) : [];
    for (const id of groups) if (!encounterById(id)) errs.push(`${c.id}: unknown group ${id}`);
    if (c.kind === 'holdRing' && !(c.holdSec < c.timeLimitSec)) errs.push(`${c.id}: cannot be held inside its time`);
    if (c.kind === 'escort' && !(pathLength(c.path) / c.speedMps < c.timeLimitSec)) errs.push(`${c.id}: the path is longer than its time`);
  }
  return errs;
}
