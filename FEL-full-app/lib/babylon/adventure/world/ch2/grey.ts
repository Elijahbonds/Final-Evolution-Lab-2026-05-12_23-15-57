/**
 * The creeping grey (lane/story-ch2, knob story.ch2Grey, OFF until measured; STORY-PROPOSALS §3.1: "inside the storm's reach the world
 * loses its colour; where you play, the colour comes back"). A colour shift on World 2's own materials, the same family as
 * world/grade.ts's story.gradeV2 (a material's colours, never a screen pass): each material's diffuse (and emissive) colour is drawn
 * toward its own grey as the court's light falls, and back as you play. No extra draw, no extra pass, no shader.
 *
 * The materials: the story view's World 2 pieces (`story_w2_*`), the dressing's (`dress_w2_*`), and the ones Chapter 2's view hands in.
 * Their colours are read once (the first sync after the dressing mounts) and only ever written as a mix of those. Every number [TUNE].
 */

import { Color3, MultiMaterial, StandardMaterial, type Scene } from '@babylonjs/core';
import type { Ch2Director } from './storm';

/** How far the colour drains at no light (1 = fully grey). [TUNE] */
export const GREY_MAX = 0.85;
/** The drained grey's brightness against the colour's own (a storm also dims). [TUNE] */
export const GREY_DIM = 0.75;
/** Below this change the colours are not rewritten. */
const EPS = 0.01;

interface Held { m: StandardMaterial; diffuse: Color3; emissive: Color3 }

const lum = (c: Color3): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
function toward(out: Color3, from: Color3, g: number): void {
  const y = lum(from) * GREY_DIM;
  out.r = from.r + (y - from.r) * g; out.g = from.g + (y - from.g) * g; out.b = from.b + (y - from.b) * g;
}

export function mountCh2Grey(scene: Scene, dir: Ch2Director, extra: readonly StandardMaterial[] = []): { sync(): void; readonly amount: number; dispose(): void } {
  let held: Held[] | null = null;
  let last = 0;
  const collect = (): Held[] => {
    const set = new Set<StandardMaterial>(extra);
    for (const m of scene.materials) {
      if (!/^(story|dress)_w2_/.test(m.name)) continue;
      if (m instanceof StandardMaterial) set.add(m);
      else if (m instanceof MultiMaterial) for (const s of m.subMaterials) if (s instanceof StandardMaterial) set.add(s);
    }
    return [...set].map((m) => ({ m, diffuse: m.diffuseColor.clone(), emissive: m.emissiveColor.clone() }));
  };
  const write = (g: number) => {
    for (const h of held!) { toward(h.m.diffuseColor, h.diffuse, g); toward(h.m.emissiveColor, h.emissive, g); }
  };
  return {
    get amount() { return last; },
    sync() {
      const g = dir.court() ? (1 - dir.light01) * GREY_MAX : 0;
      if (Math.abs(g - last) < EPS) return;
      held ??= collect();
      last = g;
      write(g);
    },
    dispose() { if (held) write(0); held = null; },
  };
}
