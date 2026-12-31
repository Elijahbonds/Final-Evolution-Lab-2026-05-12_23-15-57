/**
 * THE YARD, DRESSED, IN A SCENE (lib/agents/yardDress.ts is the plan; this stands it up). One ground, and the nature and
 * street sets' batches: about thirty draws for everything, however much is planted. The yard's three flat rectangles are
 * hidden while the dressing is up and come back when it goes. Null while art.yardDressed is 0.
 */
import type { Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { castersOf, mountNature, mountNatureGround, type NatureTier } from '@/lib/babylon/visual/nature';
import { mountStreet, streetCasters } from '@/lib/babylon/visual/street';
import { ART_YARD_DRESSED, DRESS_RECT, yardDressLayout, type YardDress } from '@/lib/agents/yardDress';

export function yardDressedOn(): boolean { return feel('art.yardDressed', ART_YARD_DRESSED) >= 0.5; }
/** The dressed ground lies this far above the yard's own floor height (m), so nothing fights with what stands at 0. */
export const DRESS_LIFT_M = 0.012;
const OLD_FLOOR = /^__agent_yard_(floor|apron|path)$/;

export interface YardDressView {
  layout: YardDress;
  /** Hide the yard's flat rectangles again (the yard rebuilds them when its roster changes). */
  hideOldFloor(): number;
  stats(): { draws: number; triangles: number; textureBytes: number };
  dispose(): void;
}

export function mountYardDress(scene: Scene, o: { tier?: NatureTier; force?: boolean; layout?: YardDress } = {}): YardDressView | null {
  if (!o.force && !yardDressedOn()) return null;
  const layout = o.layout ?? yardDressLayout(), nature = layout.nature.map((p) => ({ ...p, y: DRESS_LIFT_M })), street = layout.street.map((p) => ({ ...p, y: DRESS_LIFT_M }));
  const ground = mountNatureGround(scene, { ...DRESS_RECT, surfaceAt: layout.surfaceAt, heightAt: () => DRESS_LIFT_M, casters: [...castersOf(nature), ...streetCasters(street)], tier: o.tier, force: true })!;
  const plants = mountNature(scene, nature, { tier: o.tier, force: true })!, furniture = mountStreet(scene, street, { tier: o.tier, force: true })!;
  plants.takeShade(ground.shade); furniture.takeShade(ground.shade);
  const hidden = new Set<string>();
  const hideOldFloor = (): number => { let n = 0; for (const m of scene.meshes) if (OLD_FLOOR.test(m.name) && m.isEnabled()) { m.setEnabled(false); hidden.add(m.name); n++; } return n; };
  hideOldFloor();
  const obs = scene.onBeforeRenderObservable.add(() => { const c = scene.activeCamera; if (c) { plants.update(c.globalPosition); furniture.update(c.globalPosition); } });
  return {
    layout, hideOldFloor,
    stats() { const a = plants.stats(), b = furniture.stats(); return { draws: a.draws + b.draws + 1, triangles: a.triangles + b.triangles + ground.triangles, textureBytes: ground.textureBytes }; },
    dispose() {
      scene.onBeforeRenderObservable.remove(obs); furniture.dispose(); plants.dispose(); ground.dispose();
      for (const m of scene.meshes) if (hidden.has(m.name)) m.setEnabled(true);
    },
  };
}
