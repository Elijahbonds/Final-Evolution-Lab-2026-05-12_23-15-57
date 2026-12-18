// ARENA SURROUND (2026-12-17) — the middle distance between the arena's walls and its horizon: the shipped prop placer
// (visual/VenueProps) with the arena's own sets. Knob arena.surroundV1. Visual only: no colliders, nothing pickable.
import type { Scene } from '@babylonjs/core';
import { mountVenueProps, type VenuePropsHandle } from '../visual/VenueProps';
import { arenaSurroundOn } from './arenaConfig';

/** Mount the set for `sport`; null when the knob is off. Models land later; one that lands after dispose is dropped at once. */
export function mountArenaSurround(scene: Scene, sport: 'court' | 'pitch'): { dispose(): void } | null {
  if (!arenaSurroundOn()) return null;
  let gone = false, props: VenuePropsHandle | null = null;
  void mountVenueProps(scene, `arena-${sport}`).then((h) => { if (gone) h?.dispose(); else props = h; }, () => { /* no models: the ground stays empty */ });
  return { dispose() { gone = true; props?.dispose(); props = null; } };
}
