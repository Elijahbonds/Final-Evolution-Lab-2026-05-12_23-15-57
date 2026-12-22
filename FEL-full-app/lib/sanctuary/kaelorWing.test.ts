// lane/kaelor-wings: Kaelor's wings rebuilt as wing shapes (kaelorWing.ts). The first frame's wing was a fan laid nearly edge-on to every
// camera the game uses, so it read as sticks; these hold the new one to: a membrane with area, both faces drawn, a face toward every view
// (front, back, side, three-quarter, the play camera above), a leading edge and three fingers ending on the trailing edge, scallops, a
// mirror for the left wing, and bones whose faces look out (Babylon's winding, the rule its culling follows).
import { describe, expect, it } from 'vitest';
import { VertexData } from '@babylonjs/core';
import { BONE_R, SKIN_UP, WING_TIPS, kaelorWingParts, wingAxes, type V3, type WingGeo } from './kaelorWing';

const k = 1.02, span = 0.78 * k;
const root: V3 = [-0.03 * k, -0.07 * k, -0.34 * k];
const tri = (g: WingGeo, j: number): [V3, V3, V3] => {
  const P = (q: number): V3 => [g.positions[q * 3], g.positions[q * 3 + 1], g.positions[q * 3 + 2]];
  return [P(g.indices[j]), P(g.indices[j + 1]), P(g.indices[j + 2])];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
/** Babylon's face normal (VertexData.ComputeNormals: (a-b) x (c-b)), not normalised: twice the area. */
const face = (g: WingGeo, j: number): V3 => { const [a, b, c] = tri(g, j); return cross(sub(a, b), sub(c, b)); };

describe('Kaelor s wings (kaelorWing.ts)', () => {
  const R = kaelorWingParts(1, span, span, root, k, null);
  const L = kaelorWingParts(-1, span, span, root, k, null);

  it('the membrane is a real surface: about a third of a square metre a wing on the grown pup, drawn on both faces', () => {
    expect(R.area).toBeGreaterThan(0.25);
    const { n } = wingAxes();
    // half its triangles face out of the wing's face, half face the other way (two layers), and Babylon's normals agree
    let out = 0, back = 0;
    for (let j = 0; j < R.skin.indices.length; j += 3) { const f = face(R.skin, j); if (dot(f, n) > 0) out++; else back++; }
    expect(out).toBe(back);
    // its normals are Babylon's for its winding (so each layer is lit from its own side), leaned up by SKIN_UP and still unit
    const nn: number[] = [];
    VertexData.ComputeNormals(R.skin.positions, R.skin.indices, nn);
    for (let j = 0; j < nn.length; j += 3) {
      const a: V3 = [nn[j], nn[j + 1], nn[j + 2]], b: V3 = [R.skin.normals[j], R.skin.normals[j + 1], R.skin.normals[j + 2]];
      expect(Math.hypot(...b)).toBeCloseTo(1, 6);
      expect(b[1]).toBeGreaterThan(a[1]);
      expect(dot(unit([a[0], a[1] + SKIN_UP, a[2]]), b)).toBeCloseTo(1, 6);
    }
  });

  it('shows its face to every view the game uses (never edge-on): front, back, side, three-quarter and the play camera above', () => {
    // a view's share = the membrane's area seen from that direction over its whole area (one layer)
    const share = (g: WingGeo, area: number, v: V3): number => {
      let s = 0;
      for (let j = 0; j < g.indices.length / 2; j += 3) s += Math.abs(dot(face(g, j), unit(v))) / 2;
      return s / area;
    };
    const views: Record<string, V3> = {
      front: [0, 0.15, 1], back: [0, 0.15, -1], side: [1, 0.15, 0], otherSide: [-1, 0.15, 0], tqFront: [0.7, 0.2, 0.7], tqBack: [0.7, 0.2, -0.7],
      tqFrontFar: [-0.7, 0.2, 0.7], play: [0.5, 0.92, 0.5], top: [0, 1, 0],
    };
    for (const [name, v] of Object.entries(views)) {
      expect(share(R.skin, R.area, v), `right wing, ${name}`).toBeGreaterThan(0.12);
      expect(share(L.skin, L.area, v), `left wing, ${name}`).toBeGreaterThan(0.12);
    }
    // from either side a wing shows about half its face or more, and the near wing from the front three-quarter as much
    for (const g of [R, L]) for (const v of [views.side, views.otherSide]) expect(share(g.skin, g.area, v)).toBeGreaterThan(0.45);
    expect(share(R.skin, R.area, views.tqFront)).toBeGreaterThan(0.45);
  });

  it('a leading edge and three fingers end on the trailing edge, and the edge between two tips is cut in toward the wrist', () => {
    const { d, c } = wingAxes();
    const at = (uv: readonly [number, number]): V3 => [d[0] * uv[0] * span + c[0] * uv[1] * span, d[1] * uv[0] * span + c[1] * uv[1] * span, d[2] * uv[0] * span + c[2] * uv[1] * span];
    const near = (g: WingGeo, p: V3, tol: number): boolean => {
      for (let i = 0; i < g.positions.length; i += 3) if (Math.hypot(g.positions[i] - p[0], g.positions[i + 1] - p[1], g.positions[i + 2] - p[2]) < tol) return true;
      return false;
    };
    expect(WING_TIPS.length).toBe(4);
    for (const t of WING_TIPS) {
      expect(near(R.bone, at(t), 0.012), `a bone ends at ${t}`).toBe(true);
      expect(near(R.skin, at(t), 0.012), `the membrane reaches ${t}`).toBe(true);
    }
    // a scallop: the straight line between two tips is cut in toward the wrist, so no part of the membrane comes near its middle
    const wrist = at([0.7, 0.02]);
    for (let i = 0; i + 1 < WING_TIPS.length; i++) {
      const a = at(WING_TIPS[i]), b = at(WING_TIPS[i + 1]);
      const mid: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      const lim = Math.hypot(...sub(mid, wrist));
      let nearest = Infinity;
      for (let q = 0; q < R.skin.positions.length; q += 3) nearest = Math.min(nearest, Math.hypot(...sub([R.skin.positions[q], R.skin.positions[q + 1], R.skin.positions[q + 2]], mid)));
      expect(nearest, `scallop ${i}`).toBeGreaterThan(lim * 0.12);   // (uncut: under 0.02; the fan's inner ring along a finger is the nearest at about 0.15)
    }
    // the leading edge is the thickest bone and thick enough to read (not a hair)
    expect(BONE_R.root * k).toBeGreaterThan(0.035);
  });

  it('the bones face out (Babylon s winding agrees with their round normals), and the left wing is the right one mirrored', () => {
    for (let j = 0; j < R.bone.indices.length; j += 3) {
      const f = face(R.bone, j);
      const a = R.bone.indices[j], b = R.bone.indices[j + 1], c = R.bone.indices[j + 2];
      const nAvg: V3 = [0, 1, 2].map((ax) => R.bone.normals[a * 3 + ax] + R.bone.normals[b * 3 + ax] + R.bone.normals[c * 3 + ax]) as V3;
      if (Math.hypot(...f) > 1e-9) expect(dot(f, nAvg)).toBeGreaterThan(0);
    }
    expect(L.skin.positions.length).toBe(R.skin.positions.length);
    for (let i = 0; i < R.bone.positions.length; i += 3) {
      expect(L.bone.positions[i]).toBeCloseTo(-R.bone.positions[i], 9);
      expect(L.bone.positions[i + 1]).toBeCloseTo(R.bone.positions[i + 1], 9);
    }
    expect(L.area).toBeCloseTo(R.area, 9);
  });

  it('the finish s marks: Ember s veins and Sand s bands ride in the bones mesh, Court s lines are a part of their own; Sand is longer', () => {
    const ember = kaelorWingParts(1, span, span, root, k, 'veins'), sand = kaelorWingParts(1, span * 1.15, span, root, k, 'bands'), court = kaelorWingParts(1, span, span, root, k, 'lines');
    expect(ember.bone.positions.length).toBeGreaterThan(R.bone.positions.length);
    expect(sand.bone.positions.length).toBeGreaterThan(R.bone.positions.length);
    expect(ember.lines).toBeNull(); expect(sand.lines).toBeNull();
    expect(court.lines).not.toBeNull();
    expect(court.bone.positions.length).toBe(R.bone.positions.length);
    expect(sand.area).toBeGreaterThan(R.area * 1.1);
  });
});
