/**
 * NATURE SET: the small test scene. The only place the set is shown: a promenade between a beach and a park, 96 × 72 m.
 * Nothing in the city, the Coast or Venice mounts this. The layout is pure (the same plot every time), so the picture
 * sheet can stand today's models on the very same spots.
 */
import { Color3, Mesh, MeshBuilder, StandardMaterial, VertexBuffer } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import { fbm, rngOf, smooth } from './natureMath';
import { castersOf, mountNature, type NatureField, type NaturePlacement } from './natureField';
import { mountNatureGround, rollingHeight, type NatureGround } from './natureGround';
import { LATE_SUN, natureOneOn, toScreen, type NatureLook, type NatureTier } from './natureOne';
import type { ShadeCaster, SurfaceMix } from './naturePixels';

export const SHOWCASE_RECT = { x0: -48, z0: -36, width: 96, depth: 72 } as const;
/** The promenade's middle line. */
/** The little square: its middle and radius (m). */
export const SHOWCASE_PLAZA: readonly [number, number, number] = [15, 21, 5.6];
const PLAZA = SHOWCASE_PLAZA;
export const pathZ = (x: number): number => 3 + 4.5 * Math.sin(x * 0.055 + 0.4);
const TRACK: readonly [number, number, number, number] = [-34, 31, 9, 17];
const segDist = (x: number, z: number, [ax, az, bx, bz]: readonly [number, number, number, number]): number => {
  const dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - ax - dx * t, z - az - dz * t);
};

export interface ShowcaseLayout { surfaceAt: (x: number, z: number) => SurfaceMix; placements: NaturePlacement[] }

/** The plot: where each surface lies and what stands where. Pure. */
export function showcaseLayout(seed = 11): ShowcaseLayout {
  const r = rngOf(seed), feet: [number, number, number][] = [], placements: NaturePlacement[] = [];
  const wob = (x: number, z: number): number => (fbm((x + 60) / 96, (z + 60) / 96, 6, 3, 9) - 0.5) * 5;
  const base = (x: number, z: number): { paving: number; sand: number; south: number } => {
    const south = pathZ(x) - z, paving = Math.max(1 - smooth(2.7, 3.3, Math.abs(south)), 1 - smooth(PLAZA[2] - 0.3, PLAZA[2] + 0.3, Math.hypot(x - PLAZA[0], z - PLAZA[1])));
    return { paving, sand: smooth(7.5, 11.5, south + wob(x, z)), south };
  };
  const surfaceAt = (x: number, z: number): SurfaceMix => {
    const b = base(x, z); let dirt = Math.max(1 - smooth(0.7, 1.5, segDist(x, z, TRACK) + 0.35 * wob(x * 3, z * 3)), b.south > 0 ? smooth(3.5, 6, b.south) * 0.9 : 0);
    for (const [fx, fz, fr] of feet) dirt = Math.max(dirt, 1 - smooth(fr * 0.5, fr, Math.hypot(x - fx, z - fz)));
    dirt = Math.max(dirt, smooth(0.6, 0.75, fbm((x + 60) / 96, (z + 60) / 96, 9, 3, 4)) * 0.8);
    const rest = 1 - b.paving, sand = rest * b.sand, d = (rest - sand) * dirt;
    return { paving: b.paving, sand, dirt: d, grass: rest - sand - d };
  };
  const put = (kind: NaturePlacement['kind'], x: number, z: number, scale: number, tall = 1): void => { placements.push({ kind, x, z, yaw: r() * 6.283, scale, tall }); };
  const free = (x: number, z: number, m: number): boolean => Math.abs(x) < 47 && Math.abs(z) < 35 && base(x, z).paving < 0.05 && placements.every((p) => p.kind === 'grass' || p.kind === 'flowers' || Math.hypot(p.x - x, p.z - z) > m);
  // tall palms line the promenade, both sides
  for (let x = -44; x <= 44; x += 8.5) for (const side of [-1, 1]) { const px = x + (side > 0 ? 4 : 0) + (r() - 0.5), pz = pathZ(px) + side * 4.6; if (Math.abs(px) < 46 && free(px, pz, 3)) { put('palmTall', px, pz, 0.92 + 0.16 * r(), 0.82 + 0.34 * r()); feet.push([px, pz, 1.3]); } }
  // feather palms stand in the sand
  for (let i = 0; i < 9; i++) { const x = -42 + r() * 84, z = pathZ(x) - 13 - r() * 16; if (free(x, z, 5)) put('palmFeather', x, z, 0.85 + 0.35 * r(), 0.9 + 0.25 * r()); }
  // flowering trees ring the little square and mark the path
  for (let i = 0; i < 5; i++) { const a = 0.4 + i * 1.2566, x = PLAZA[0] + Math.cos(a) * 9, z = PLAZA[1] + Math.sin(a) * 9; if (free(x, z, 4)) { put('bloomTree', x, z, 0.9 + 0.2 * r()); feet.push([x, z, 1.8]); } }
  for (const x of [-38, -12, 34]) { const z = pathZ(x) + 8.5; if (free(x, z, 5)) { put('bloomTree', x, z, 0.95 + 0.15 * r()); feet.push([x, z, 1.8]); } }
  // shade trees fill the park
  for (let i = 0; i < 40 && placements.filter((p) => p.kind === 'shadeTree').length < 9; i++) { const x = -44 + r() * 88, z = pathZ(x) + 9 + r() * 20; if (free(x, z, 8.5)) { put('shadeTree', x, z, 0.85 + 0.35 * r()); feet.push([x, z, 2.2]); } }
  // cypresses close the far side
  for (let x = -46; x <= 46; x += 3.4) { const z = 33.5 + Math.sin(x) * 0.6; if (r() < 0.82 && free(x, z, 2)) put('cypress', x, z, 0.75 + 0.4 * r(), 0.85 + 0.3 * r()); }
  // bushes hem the promenade and the square
  for (let x = -46; x <= 46; x += 2.6) for (const side of [-1, 1]) { if (r() < 0.55) continue; const px = x + r(), pz = pathZ(px) + side * (4.1 + r() * 0.8); if (free(px, pz, 1.5)) put(r() < 0.4 ? 'bushBloom' : 'bush', px, pz, 0.7 + 0.5 * r()); }
  for (let i = 0; i < 14; i++) { const a = i * 0.4488, x = PLAZA[0] + Math.cos(a) * 6.6, z = PLAZA[1] + Math.sin(a) * 6.6; if (r() < 0.7 && free(x, z, 1.4)) put(i % 3 ? 'bush' : 'bushBloom', x, z, 0.6 + 0.4 * r()); }
  // stones where the dirt meets the sand, and a few in the park
  for (let i = 0; i < 44; i++) { const x = -46 + r() * 92, park = r() < 0.25, z = park ? pathZ(x) + 6 + r() * 26 : pathZ(x) - 5 - r() * 9; if (free(x, z, 1.2)) put('stone', x, z, 0.5 + 1.3 * r() * r(), 0.7 + 0.6 * r()); }
  // grass and wild flowers wherever the ground is grass; dune grass thinly on the sand's edge
  for (let i = 0; i < 9000; i++) {
    const x = -47 + r() * 94, z = -35 + r() * 70, m = surfaceAt(x, z), g = m.grass ?? 0, dune = (m.sand ?? 0) > 0.5 && (m.sand ?? 0) < 0.98;
    if (!(g > 0.55 && r() < g) && !(dune && r() < 0.5)) continue;
    const bloom = smooth(0.52, 0.7, fbm((x + 60) / 96, (z + 60) / 96, 7, 2, 21));
    placements.push({ kind: g > 0.55 && r() < bloom * 0.5 ? 'flowers' : 'grass', x, z, yaw: r() * 6.283, scale: 0.75 + 0.7 * r(), tall: 0.8 + 0.6 * r() });
  }
  return { surfaceAt, placements };
}

/** Where to stand for each picture: the eye, and what it looks at. */
export const SHOWCASE_VIEWS: Record<string, { eye: [number, number, number]; look: [number, number, number]; fov?: number }> = {
  promenade: { eye: [-34, 1.7, -2.4], look: [-6, 3.3, 3.2] },
  park: { eye: [4, 1.7, 12], look: [-14, 3.6, 24] },
  beach: { eye: [25, 1.5, -9.5], look: [0, 3.4, -21] },
  ground: { eye: [10.5, 1.5, 12.2], look: [13.6, 0.1, 16.2], fov: 0.75 },
  square: { eye: [26, 2.2, 10], look: [13, 2.4, 22] },
  wide: { eye: [40, 15, -34], look: [-4, 1, 6] },
};

export interface NatureShowcase { ground: NatureGround; field: NatureField; layout: ShowcaseLayout; dispose(): void }

/** Build the test scene's ground and planting. Null while art.natureOne is 0 (unless forced). */
export function mountNatureShowcase(scene: Scene, o: { tier?: NatureTier; look?: NatureLook; force?: boolean; layout?: ShowcaseLayout; /** Shade thrown by what another set stands here. */ moreCasters?: readonly ShadeCaster[] } = {}): NatureShowcase | null {
  if (!o.force && !natureOneOn()) return null;
  const layout = o.layout ?? showcaseLayout(), heightAt = rollingHeight(layout.surfaceAt), placed = layout.placements.map((p) => ({ ...p, y: heightAt(p.x, p.z) - (p.kind === 'stone' ? 0.02 : 0) }));
  const ground = mountNatureGround(scene, { ...SHOWCASE_RECT, surfaceAt: layout.surfaceAt, heightAt, casters: [...castersOf(placed), ...(o.moreCasters ?? [])], tier: o.tier, look: o.look, force: true })!;
  const field = mountNature(scene, placed, { tier: o.tier, look: o.look, force: true })!; field.takeShade(ground.shade);
  const obs = scene.onBeforeRenderObservable.add(() => { const c = scene.activeCamera; if (c) field.update(c.globalPosition); });
  return { ground, field, layout, dispose() { scene.onBeforeRenderObservable.remove(obs); field.dispose(); ground.dispose(); } };
}

/** A late-afternoon sky for the test scene: blue overhead, gold at the horizon, a glow round the sun. One sphere, unlit. */
export function showcaseSky(scene: Scene, look: NatureLook = LATE_SUN): Mesh {
  const sky = MeshBuilder.CreateSphere('felNatureSky', { diameter: 1600, segments: 64, sideOrientation: Mesh.BACKSIDE }, scene), pos = sky.getVerticesData(VertexBuffer.PositionKind)!, col: number[] = [];
  const g = toScreen;
  for (let i = 0; i < pos.length; i += 3) {
    const l = Math.hypot(pos[i], pos[i + 1], pos[i + 2]), d = [pos[i] / l, pos[i + 1] / l, pos[i + 2] / l], up = Math.max(0, d[1]), toSun = Math.max(0, d[0] * look.sunTo[0] + d[1] * look.sunTo[1] + d[2] * look.sunTo[2]);
    const hz = Math.pow(1 - up, 4.5), glow = Math.pow(toSun, 6) * 0.9 + Math.pow(toSun, 48) * 2.5;
    const sunSide = 0.35 + 0.65 * Math.pow(toSun, 1.5), low = [0, 1, 2].map((k) => look.haze[k] * sunSide + [0.62, 0.7, 0.86][k] * (1 - sunSide));
    const c = [0, 1, 2].map((k) => [0.16, 0.36, 0.9][k] * (1 - hz) + low[k] * hz + look.sun[k] * glow * 0.5);
    // soft clouds low in the sky, gold where they face the sun
    const az = Math.atan2(d[2], d[0]) / 6.2832 + 0.5, cloud = smooth(0.5, 0.72, fbm(az, 0.5 + d[1] * 1.6, 8, 4, 77)) * smooth(0.03, 0.14, d[1]) * (1 - smooth(0.45, 0.8, d[1])) * 0.85;
    for (let k = 0; k < 3; k++) c[k] = c[k] * (1 - cloud) + cloud * (look.sun[k] * (0.3 + 0.5 * Math.pow(toSun, 2)) + [0.5, 0.48, 0.58][k] * 0.9);
    col.push(g(c[0]), g(c[1]), g(c[2]), 1);
  }
  sky.setVerticesData(VertexBuffer.ColorKind, col);
  const m = new StandardMaterial('felNatureSky', scene); m.disableLighting = true; m.emissiveColor = Color3.White(); m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black(); m.backFaceCulling = false;
  sky.material = m; sky.isPickable = false; sky.infiniteDistance = true; return sky;
}
