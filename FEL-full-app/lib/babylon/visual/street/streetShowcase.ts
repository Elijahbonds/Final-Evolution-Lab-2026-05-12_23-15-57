/**
 * STREET SET: the furniture stood in the nature set's test scene, the only place it is shown. Lamps, benches, bins and
 * planters down the promenade; a bus shelter and its sign; bollards, bike racks and a fence round the little square.
 */
import type { Scene } from '@babylonjs/core';
import { rollingHeight } from '../nature/natureGround';
import type { NatureLook, NatureTier } from '../nature/natureOne';
import { SHOWCASE_PLAZA, mountNatureShowcase, pathZ, showcaseLayout, type NatureShowcase, type ShowcaseLayout } from '../nature/natureShowcase';
import { mountStreet, streetCasters, type StreetField, type StreetPlacement } from './streetField';
import { streetOneOn } from './streetOne';

/** Where the furniture stands: the same every time. `side` +1 is the park side of the promenade, -1 the beach side. */
export function streetShowcaseLayout(): StreetPlacement[] {
  const out: StreetPlacement[] = [], slope = (x: number): number => (pathZ(x + 0.5) - pathZ(x - 0.5));
  /** A spot `off` metres to a side of the path's middle, facing the path (or along it). */
  const at = (kind: StreetPlacement['kind'], x: number, side: 1 | -1, off: number, turn = 0): void => {
    const s = slope(x), n = Math.hypot(s, 1), px = x - (side * off * s) / n, pz = pathZ(x) + (side * off) / n;
    out.push({ kind, x: px, z: pz, yaw: (side > 0 ? Math.atan2(s, -1) : Math.atan2(-s, 1)) + turn });
  };
  for (let x = -42, i = 0; x <= 44; x += 14.5, i++) {
    const side = i % 2 ? -1 : 1; at('lamp', x, side, 2.75);
    at('bench', x + 3.2, side, 2.45); at('bin', x + 4.75, side, 2.5);
    at('planter', x + 7.6, -side as 1 | -1, 2.55, Math.PI / 2);
  }
  at('busStop', -17, -1, 2.2); at('signPost', -20.4, -1, 2.7); at('hydrant', -13.6, -1, 2.7); at('hydrant', 30.5, 1, 2.7);
  at('signPost', 8, 1, 2.8); at('bikeRack', -27, 1, 2.3, Math.PI / 2); at('bikeRack', 22.5, -1, 2.3, Math.PI / 2);
  // the little square: bollards across its mouth, benches and bins round it, a fence at its back, racks to one side
  const [cx, cz, r] = SHOWCASE_PLAZA, ring = (kind: StreetPlacement['kind'], a: number, rad: number, turn = 0): void => { out.push({ kind, x: cx + Math.sin(a) * rad, z: cz + Math.cos(a) * rad, yaw: a + Math.PI + turn }); };
  for (let i = -3; i <= 3; i++) ring('bollard', Math.PI + i * 0.21, r - 0.35);
  for (const a of [-1.15, 1.15]) { ring('bench', a, r - 0.9); ring('bin', a + 0.33, r - 0.75); }
  for (let i = -2; i <= 2; i++) ring('fence', i * 0.44, r - 0.2);
  ring('lamp', 0.72, r - 0.5); ring('lamp', -0.72, r - 0.5); ring('bikeRack', 2.05, r - 1.1, Math.PI / 2); ring('planter', -2.05, r - 0.8, Math.PI / 2);
  return out;
}

/** Where to stand for each street picture. */
export const STREET_VIEWS: Record<string, { eye: [number, number, number]; look: [number, number, number]; fov?: number }> = {
  walk: { eye: [-33, 1.7, 1.4], look: [-8, 2.2, 3.4] },
  seat: { eye: [-35.4, 1.5, -2.7], look: [-38.9, 0.7, 1.2], fov: 0.8 },
  stop: { eye: [-12.5, 1.7, 1.9], look: [-18, 1.35, -3.2] },
  square: { eye: [15.5, 1.75, 10.5], look: [15, 1.3, 21] },
  far: { eye: [-30, 6.5, -17], look: [8, 0.5, 13] },
};

export interface StreetShowcase { nature: NatureShowcase; street: StreetField; placements: StreetPlacement[]; dispose(): void }

/** The test scene with its furniture. Null while art.streetOne is 0 (unless forced). The planting and ground are the nature set's. */
export function mountStreetShowcase(scene: Scene, o: { tier?: NatureTier; look?: NatureLook; force?: boolean; layout?: ShowcaseLayout } = {}): StreetShowcase | null {
  if (!o.force && !streetOneOn()) return null;
  const layout = o.layout ?? showcaseLayout(), heightAt = rollingHeight(layout.surfaceAt), placements = streetShowcaseLayout().map((p) => ({ ...p, y: heightAt(p.x, p.z) }));
  const nature = mountNatureShowcase(scene, { tier: o.tier, look: o.look, force: true, layout, moreCasters: streetCasters(placements) })!;
  const street = mountStreet(scene, placements, { tier: o.tier, look: o.look, force: true })!; street.takeShade(nature.ground.shade);
  const obs = scene.onBeforeRenderObservable.add(() => { const c = scene.activeCamera; if (c) street.update(c.globalPosition); });
  return { nature, street, placements, dispose() { scene.onBeforeRenderObservable.remove(obs); street.dispose(); nature.dispose(); } };
}
