/**
 * lane/lock-swarm (2026-12-28): The Hundred's crowd takes turns (knob `combat.hordeTurns`, 0 = as it was: Karate Endless is locked, owner 2026-12-29). Pure rules; KarateEndlessMode draws.
 * As it was: a body with no free slot shuffled 0.34 s at arm's length and pressed again, so the pack stood shoulder to shoulder on the hero, and
 * two or three could square up on the same frame, one of them behind the camera. With the knob: a body with no slot backs off to a ring and
 * circles there until a slot is free, starts are a beat apart, and one you cannot see shows its red arrow first. The caps, wind-ups, damage,
 * speed and score are the mode's own, untouched.
 */
import { feel } from '@/lib/feel-panel/feel';

export const HORDE_TURNS_ON = 0;
export const hordeTurnsOn = (): boolean => feel('combat.hordeTurns', HORDE_TURNS_ON) >= 1;

/** [TUNE] ringM: where the waiting ones stand (by their number, in turn). backMps: how fast they step out. startGapSec: between two wind-ups. spare: how many may be stepping in beyond the free slots.
 *  unseenSec: how long the arrow burns before one behind the camera may start. holdSec / holdMaxSec: the shortest and longest wait. */
export const HORDE_TURNS = { ringM: [2.1, 2.9, 3.7] as readonly number[], backMps: 2.2, startGapSec: 0.2, spare: 1, unseenSec: 0.45, holdSec: 0.3, holdMaxSec: 2.4 } as const;
export const ringOf = (i: number): number => HORDE_TURNS.ringM[i % HORDE_TURNS.ringM.length];

/** May this one start its wind-up now? free = a slot is free; sinceStart = seconds since the last start; warned = how long its arrow has burnt (seen: any). */
export function mayStart(free: boolean, sinceStart: number, seen: boolean, warned: number): boolean {
  return free && sinceStart >= HORDE_TURNS.startGapSec && (seen || warned >= HORDE_TURNS.unseenSec);
}
/** May one more leave the ring to step in? inside = those already in or on their way. */
export const mayGoIn = (inside: number, cap: number): boolean => inside < cap + HORDE_TURNS.spare;
/** Has a waiting one waited enough? The inner ring goes in first. */
export function mayPress(waited: number, free: boolean, ring: number): boolean {
  return waited >= HORDE_TURNS.holdMaxSec || (free && waited >= HORDE_TURNS.holdSec + (ring - HORDE_TURNS.ringM[0]) * 0.18);
}
/** How far to move in or out this frame to stand on the ring. */
export function ringStep(dist: number, ring: number, dt: number): number {
  const d = ring - dist, m = HORDE_TURNS.backMps * dt; return Math.max(-m, Math.min(m, d));
}

/** A body never arrives on top of the hero (always on): closer than this to where it would appear, it comes in from the far side of the floor. */
export const SPAWN_CLEAR_M = 3.5;
export function clearOfHero(x: number, z: number, hx: number, hz: number): boolean { return (x - hx) ** 2 + (z - hz) ** 2 >= SPAWN_CLEAR_M * SPAWN_CLEAR_M; }
