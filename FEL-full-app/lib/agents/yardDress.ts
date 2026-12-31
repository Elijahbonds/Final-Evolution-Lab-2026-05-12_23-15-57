/**
 * THE YARD, DRESSED (lane/hub-yard, 2026-12-30; phase 1 of docs/PLAN-AGENT-HUB-10PHASE.md; the owner on the hub:
 * "Make it look good too"). The yard was three flat coloured rectangles. This lays the game's own code-made sets on it:
 * paving under the ranks and down the path, grass and sand round it, palms down both sides, cypresses along the back,
 * flowering trees at the gate, and street furniture where agents and the owner would use it.
 *
 * This file is the plan of it, pure: where each thing stands. `lib/babylon/agents/yardDressView.ts` stands it in a scene.
 * Everything planted stands OUTSIDE the yard's walkable rectangle or along its edges, so no body, desk or walk is blocked
 * (yardDress.test.ts measures it against every station the layout can make).
 *
 * Knob art.yardDressed: 0 (the yard as it was).
 */
import { fbm, rngOf, smooth } from '@/lib/babylon/visual/nature/natureMath';
import type { NaturePlacement } from '@/lib/babylon/visual/nature/natureField';
import type { SurfaceMix } from '@/lib/babylon/visual/nature/naturePixels';
import type { StreetPlacement } from '@/lib/babylon/visual/street/streetField';
import { HUB_MAX_X, PATH_HALF_W, PATH_JOIN_M, PATH_Z, YARD } from './yardLayout';

export const ART_YARD_DRESSED = 0;

/**
 * A look before the switch: `/owner/agent-yard?dressed=1` dresses the yard for that visit only. The page is owner-only and
 * the feel panel is not open on it, so the address is how the owner (or the picture probe) sees the dressing while it ships 0.
 */
export function dressedPreview(search: string): boolean { return new URLSearchParams(search).get('dressed') === '1'; }

/** How far the dressed ground reaches beyond the yard (m). [TUNE] */
export const DRESS_MARGIN_M = 10;
/** The ground the dressing covers: from where the path leaves the town to past the yard's far sides. */
export const DRESS_RECT = { x0: HUB_MAX_X - PATH_JOIN_M, z0: YARD.minZ - DRESS_MARGIN_M, width: YARD.maxX + DRESS_MARGIN_M - (HUB_MAX_X - PATH_JOIN_M), depth: YARD.maxZ - YARD.minZ + 2 * DRESS_MARGIN_M } as const;
/** The clear way through the gate (m, each side of the path's middle): nothing stands in it. */
export const GATE_CLEAR_M = 3.2;

export interface YardDress { surfaceAt: (x: number, z: number) => SurfaceMix; nature: NaturePlacement[]; street: StreetPlacement[] }

const inYardRect = (x: number, z: number, grow = 0): boolean => x > YARD.minX - grow && x < YARD.maxX + grow && z > YARD.minZ - grow && z < YARD.maxZ + grow;
const onPath = (x: number, z: number, grow = 0): boolean => x < YARD.minX + 1 && Math.abs(z - PATH_Z) < PATH_HALF_W + grow;

/** Where everything stands. The same every time. */
export function yardDressLayout(seed = 7): YardDress {
  const r = rngOf(seed), nature: NaturePlacement[] = [], street: StreetPlacement[] = [];
  const surfaceAt = (x: number, z: number): SurfaceMix => {
    // paving: the yard's floor (soft at its edge) and the path in
    const edge = Math.min(x - YARD.minX, YARD.maxX - x, z - YARD.minZ, YARD.maxZ - z), yard = smooth(-0.4, 0.4, edge), path = x < YARD.minX + 1 ? 1 - smooth(PATH_HALF_W - 0.4, PATH_HALF_W + 0.4, Math.abs(z - PATH_Z)) : 0;
    const paving = Math.max(yard, path), rest = 1 - paving;
    // toward the town the ground is the town's sand; round the yard it is grass, with worn dirt beside the path
    const sand = rest * smooth(YARD.minX - 6, HUB_MAX_X - 4, x + 5 * (fbm(x * 0.05, z * 0.05, 8, 3, 3) - 0.5)) * (x < YARD.minX ? 1 : 0);
    const dirt = (rest - sand) * Math.max(smooth(0.62, 0.8, fbm(x * 0.07, z * 0.07, 8, 3, 5)) * 0.8, x < YARD.minX ? 1 - smooth(1.2, 3, Math.abs(z - PATH_Z) - PATH_HALF_W) : 0);
    return { paving, sand, dirt, grass: rest - sand - dirt };
  };
  const tree = (kind: NaturePlacement['kind'], x: number, z: number, scale = 1, tall = 1): void => { nature.push({ kind, x, z, yaw: r() * Math.PI * 2, scale, tall }); };
  // palms down both long sides, outside the rim; flowering trees stand either side of the gate instead
  for (const [x, west] of [[YARD.minX - 3.2, true], [YARD.maxX + 3.2, false]] as [number, boolean][]) {
    for (let z = YARD.maxZ - 5; z > YARD.minZ + 3; z -= 9.5) {
      if (west && Math.abs(z - PATH_Z) < PATH_HALF_W + 5) continue;
      tree('palmTall', x + (r() - 0.5) * 0.8, z + (r() - 0.5), 0.92 + 0.16 * r(), 0.85 + 0.3 * r());
    }
  }
  for (const s of [-1, 1]) tree('bloomTree', YARD.minX - 4, PATH_Z + s * (PATH_HALF_W + 4.2), 1.05);
  // cypresses close the back; shade trees round the two front corners and out on the apron
  for (let x = YARD.minX + 1.5; x < YARD.maxX; x += 3.7) tree('cypress', x + (r() - 0.5) * 0.5, YARD.minZ - 3.4 - r() * 0.8, 0.9 + 0.3 * r(), 0.9 + 0.35 * r());
  tree('shadeTree', YARD.maxX + 5, YARD.maxZ + 5, 1.15); tree('shadeTree', YARD.minX - 6.5, YARD.maxZ + 4.5, 1.05); tree('shadeTree', HUB_MAX_X - 3, PATH_Z - 19, 1.1); tree('palmFeather', HUB_MAX_X + 2, PATH_Z + 15, 1.05); tree('palmFeather', HUB_MAX_X - 6, PATH_Z + 24, 0.95);
  // low planting: bushes hem the rim outside, stones and grass and flowers fill the green
  const R = DRESS_RECT, green = (x: number, z: number): boolean => !inYardRect(x, z, 1.4) && !onPath(x, z, 0.9) && x > R.x0 + 0.5 && x < R.x0 + R.width - 0.5 && z > R.z0 + 0.5 && z < R.z0 + R.depth - 0.5;
  for (let z = YARD.maxZ + 1.8; z > YARD.minZ - 2; z -= 2.4) for (const x of [YARD.minX - 1.9, YARD.maxX + 1.9]) { if (r() < 0.35 || !green(x, z)) continue; nature.push({ kind: r() < 0.4 ? 'bushBloom' : 'bush', x: x + (r() - 0.5) * 0.5, z: z + r() * 0.8, yaw: r() * 6.28, scale: 0.7 + 0.45 * r() }); }
  for (let x = YARD.minX; x < YARD.maxX; x += 2.4) { if (r() < 0.3) continue; nature.push({ kind: r() < 0.5 ? 'bushBloom' : 'bush', x: x + r(), z: YARD.maxZ + 1.9 + r() * 0.5, yaw: r() * 6.28, scale: 0.7 + 0.45 * r() }); }
  for (let i = 0; i < 26; i++) { const x = R.x0 + r() * R.width, z = R.z0 + r() * R.depth; if (green(x, z)) nature.push({ kind: 'stone', x, z, yaw: r() * 6.28, scale: 0.45 + 1.1 * r() * r(), tall: 0.7 + 0.6 * r() }); }
  for (let i = 0; i < 2600; i++) {
    const x = R.x0 + r() * R.width, z = R.z0 + r() * R.depth; if (!green(x, z)) continue; const m = surfaceAt(x, z);
    if ((m.grass ?? 0) > 0.45) nature.push({ kind: r() < 0.06 ? 'flowers' : 'grass', x, z, yaw: r() * 6.28, scale: 0.8 + 0.6 * r() });
  }
  // the furniture: lamps down the path and the yard's two long edges; a place to sit by the gate; the gate itself
  const put = (kind: StreetPlacement['kind'], x: number, z: number, yaw = 0): void => { street.push({ kind, x, z, yaw }); };
  for (let x = HUB_MAX_X + 1; x < YARD.minX - 3; x += 10.5) for (const s of [-1, 1]) put('lamp', x, PATH_Z + s * (PATH_HALF_W - 0.7), s > 0 ? Math.PI : 0);
  for (let z = PATH_Z - 14; z > YARD.minZ + 4; z -= 17) { put('lamp', YARD.minX + 1.1, z, Math.PI / 2); put('lamp', YARD.maxX - 1.1, z, -Math.PI / 2); }
  for (const s of [-1, 1]) for (const k of [0, 1]) put('bollard', YARD.minX + 0.3, PATH_Z + s * (GATE_CLEAR_M + 0.4 + k * 1.3));
  put('signPost', YARD.minX - 1.2, PATH_Z + PATH_HALF_W - 0.5, -Math.PI / 2);
  // the front court, south of the path: where an idle agent would sit
  const fz = YARD.maxZ - 1.3;
  for (const x of [YARD.minX + 7, YARD.minX + 13, YARD.maxX - 13, YARD.maxX - 7]) put('bench', x, fz, Math.PI);
  put('bin', YARD.minX + 10, fz); put('bin', YARD.maxX - 10, fz); put('planter', YARD.minX + 16, fz - 0.1); put('planter', YARD.maxX - 16, fz - 0.1);
  put('bikeRack', YARD.minX + 2.2, YARD.maxZ - 5, 0); put('hydrant', YARD.maxX - 1.2, YARD.maxZ - 1.2);
  for (let x = YARD.minX + 1.25; x < YARD.maxX; x += 2.46) put('fence', x, YARD.minZ + 0.25, 0);
  // the stop on the path, on the town's side: how an agent arrives
  put('busStop', HUB_MAX_X + 4, PATH_Z + PATH_HALF_W - 1.1, Math.PI); put('bench', HUB_MAX_X + 9.5, PATH_Z - PATH_HALF_W + 0.9, 0); put('bin', HUB_MAX_X + 11.2, PATH_Z - PATH_HALF_W + 0.9);
  return { surfaceAt, nature, street };
}
