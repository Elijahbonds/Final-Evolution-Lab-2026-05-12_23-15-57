// kaelor-wings: each view's share of a wing's membrane (the share of its area facing that view), the right and left wing.
import { kaelorWingParts, wingAxes, type V3, type WingGeo } from '@/lib/sanctuary/kaelorWing';
const k = 1.02, span = 0.78 * k;
const R = kaelorWingParts(1, span, span, [-0.03 * k, -0.07 * k, -0.34 * k], k, null);
const L = kaelorWingParts(-1, span, span, [-0.03 * k, -0.07 * k, -0.34 * k], k, null);
const share = (g: WingGeo, area: number, v: V3): number => {
  const l = Math.hypot(...v); let s = 0;
  for (let j = 0; j < g.indices.length / 2; j += 3) {
    const P = (q: number): V3 => [g.positions[q * 3], g.positions[q * 3 + 1], g.positions[q * 3 + 2]];
    const a = P(g.indices[j]), b = P(g.indices[j + 1]), c = P(g.indices[j + 2]);
    const u: V3 = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], w: V3 = [c[0] - b[0], c[1] - b[1], c[2] - b[2]];
    const f: V3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    s += Math.abs(f[0] * v[0] + f[1] * v[1] + f[2] * v[2]) / l / 2;
  }
  return s / area;
};
console.log('n', wingAxes().n.map((x) => x.toFixed(2)), 'area', R.area.toFixed(3), 'verts skin/bone', R.skin.positions.length / 3, R.bone.positions.length / 3);
const views: Record<string, V3> = { front: [0, 0.15, 1], back: [0, 0.15, -1], side: [1, 0.15, 0], otherSide: [-1, 0.15, 0], tqFront: [0.7, 0.2, 0.7], tqBack: [0.7, 0.2, -0.7], tqFrontFar: [-0.7, 0.2, 0.7], tqBackFar: [-0.7, 0.2, -0.7], play: [0.5, 0.92, 0.5], top: [0, 1, 0] };
for (const [nm, v] of Object.entries(views)) console.log(nm.padEnd(11), 'R', share(R.skin, R.area, v).toFixed(2), 'L', share(L.skin, L.area, v).toFixed(2));
// the scallops: how far the membrane stays from the straight line's middle between two tips (share of the middle's distance to the wrist)
{
  const { d, c } = wingAxes();
  const at = (uv: readonly [number, number]): V3 => [0, 1, 2].map((i) => d[i] * uv[0] * span + c[i] * uv[1] * span) as V3;
  const tips = [[1.0, 0.2], [0.9, 0.56], [0.66, 0.8], [0.34, 0.88]] as const, w = at([0.7, 0.02]);
  for (let i = 0; i + 1 < tips.length; i++) {
    const a = at(tips[i]), b = at(tips[i + 1]), mid = [0, 1, 2].map((j) => (a[j] + b[j]) / 2);
    const lim = Math.hypot(mid[0] - w[0], mid[1] - w[1], mid[2] - w[2]);
    let near = Infinity;
    for (let q = 0; q < R.skin.positions.length; q += 3) near = Math.min(near, Math.hypot(R.skin.positions[q] - mid[0], R.skin.positions[q + 1] - mid[1], R.skin.positions[q + 2] - mid[2]));
    console.log('scallop', i, (near / lim).toFixed(2));
  }
}
