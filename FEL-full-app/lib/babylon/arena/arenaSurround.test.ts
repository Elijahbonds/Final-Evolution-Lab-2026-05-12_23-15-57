// ARENA SURROUND (2026-12-17): the middle distance — textured models only, and never in the court camera's way.
import { describe, expect, it } from 'vitest';
import { BAKED_PALM, SMOOTH_TENT, VENUE_PROP_SETS } from '../visual/venuePropSets';
import { ARENA_RIM } from './hoopGeometry';

const CAM_PITCH = (12 * Math.PI) / 180, LOOK_Y = 1.3, CAM_BACK = 14;   // CameraDirector's 'team' preset: its flattest pitch, look height, and 9.5 m + the 4.5 m most it pulls back
/** Does the line from the look point to the camera, `d` m back, pass through a prop (a tent's body, or a palm's crown from 6 m up)? */
function blocked(set: string, at: { x: number; z: number }, aim: { x: number; z: number }, d: number): string | null {
  const l = Math.hypot(at.x - aim.x, at.z - aim.z) || 1, ux = (at.x - aim.x) / l, uz = (at.z - aim.z) / l;
  for (const p of VENUE_PROP_SETS[set]) {
    const tent = p.model === SMOOTH_TENT.model, r = tent ? (p.scale ?? 1) * 0.72 : 0.4, top = tent ? (p.scale ?? 1) * 1.06 : 5;
    for (let s = 0; s <= d; s += 0.25) {
      const y = LOOK_Y + s * Math.tan(CAM_PITCH), gap = Math.hypot(at.x + ux * s - p.at[0], at.z + uz * s - p.at[2]);
      if (y < top && gap < r) return `${p.model} at ${p.at[0]},${p.at[2]} from ${at.x},${at.z}`;
      if (!tent && y > 6 && gap < 3.5) return `crown at ${p.at[0]},${p.at[2]} from ${at.x},${at.z}`;
    }
  }
  return null;
}

describe('arena surround', () => {
  it('stands only textured models, in two depths, quiet behind what you aim at', () => {
    for (const set of ['arena-court', 'arena-pitch']) {
      const ps = VENUE_PROP_SETS[set];
      for (const p of ps) expect([BAKED_PALM.model, SMOOTH_TENT.model]).toContain(p.model);
      const r = ps.map((p) => Math.hypot(p.at[0], p.at[2]));
      expect(r.some((d) => d < 27)).toBe(true); expect(r.some((d) => d > 35)).toBe(true);
      expect(ps.some((p) => Math.abs(p.at[0]) < 14 && p.at[2] < 0)).toBe(false);
    }
    expect(VENUE_PROP_SETS['arena-pitch'].some((p) => Math.abs(p.at[0]) < 14)).toBe(false);
  });
  it('nothing stands between the court camera and the player, wherever he is', () => {
    const hit: string[] = [];
    for (let x = -7; x <= 7; x += 1) for (let z = 0; z <= 11; z += 1) { const b = blocked('arena-court', { x, z }, ARENA_RIM, CAM_BACK); if (b) hit.push(b); }
    for (let x = -7; x <= 7; x += 1) for (let z = -12; z <= 12; z += 1) for (const gz of [-13, 13]) { const b = blocked('arena-pitch', { x, z }, { x: 0, z: gz }, CAM_BACK); if (b) hit.push(b); }
    expect([...new Set(hit)]).toEqual([]);
  });
});
