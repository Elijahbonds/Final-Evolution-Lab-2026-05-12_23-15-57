/**
 * QUALITY PASS 18: the day's roaming schedule. From the day and the world alone (a hash, no clock, no Math.random): the same
 * day gives the same order on every device and in every test. A day has `count` slots; a slot names a zone and a group. The
 * spawner takes the day's slots in order, one group at a time, and a slot is spent when the player first restores one of its
 * foes (roam/director.ts), so a day's roaming fights, and what they pay, end with the day's slots. Pure.
 */

import type { RoamZone } from './data';

/** A 32-bit hash of numbers and strings (FNV-1a over the parts, then an avalanche). */
export function hash32(...parts: (number | string)[]): number {
  let h = 0x811c9dc5;
  for (const p of parts) {
    const s = typeof p === 'number' ? `#${Math.trunc(p)}` : p;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    h ^= 0x7c; h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}

/** A small seeded generator (mulberry32), 0..1. */
export function rngFrom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface DaySlot {
  index: number;
  zoneId: string;
  encounterId: string;
  /** Seeds where in the zone the group stands. */
  seed: number;
}

/** The day's slots for a world (its zones, in the data's order). The same zone is never scheduled twice running when there are two. */
export function daySchedule(day: number, worldKey: string, zones: readonly RoamZone[], count: number): DaySlot[] {
  const out: DaySlot[] = [];
  if (!zones.length) return out;
  let last = -1;
  for (let i = 0; i < Math.max(0, Math.floor(count)); i++) {
    const h = hash32('roam', day, worldKey, i);
    let zi = h % zones.length;
    if (zi === last && zones.length > 1) zi = (zi + 1 + (hash32('skip', day, i) % (zones.length - 1))) % zones.length;
    last = zi;
    const zone = zones[zi];
    out.push({ index: i, zoneId: zone.id, encounterId: zone.encounters[hash32('group', day, worldKey, i) % zone.encounters.length], seed: hash32('place', day, worldKey, i) });
  }
  return out;
}
