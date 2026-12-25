// lane/cast-one: a tattoo or paint saved on today's body lands on the same place of a finished one. Paint is stored in metres round and along the
// parts of the body (creator/paint/bodyChart.ts), read off the bones, never on the skin's picture chart: so the finished bodies' new picture chart
// (scripts/avatar/hero-one/chart.py) loses nothing. What the painter must do: give the chart ALL of a finished body's skin parts, not only `Body`.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NullEngine, Scene, SceneLoader } from '@babylonjs/core';
import type { Mesh, Skeleton } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { ATOMS, ATOM_COUNT, ATOM_GROUP, buildBodyChart, classify, GROUP_COUNT, GROUPS } from '../creator/paint/bodyChart';
import type { BodyChart, Classified, SkinInput } from '../creator/paint/bodyChart';
import { restJoints, restSkin } from '../creator/paint/surfaceMap';
import { KIT_BODY_URL } from './heroBody';
import { HERO_ONE_MOBILE_URL, HERO_ONE_URL } from './heroOne';
import { CAST_ONE_MOBILE_URL, CAST_ONE_URL } from './castOne';

interface Skin { P: Float32Array; c: Classified; chart: BodyChart; F: number[] }
async function skinOf(url: string): Promise<Skin> {
  const s = new Scene(new NullEngine()); const g = await SceneLoader.ImportMeshAsync('', 'data:model/gltf-binary;base64,' + readFileSync('public' + url).toString('base64'), '', s, undefined, '.glb');
  const parts = g.meshes.filter((m) => /^Body(_face|_under)?$/.test(m.name) && m.getTotalVertices() > 0) as Mesh[]; const all = parts.map((m) => restSkin(m)!);
  const cat = (k: 'P' | 'J' | 'W'): Float32Array => Float32Array.from(all.flatMap((a) => Array.from(a[k] as ArrayLike<number>)));
  const one: SkinInput = { P: cat('P'), J: cat('J'), W: cat('W'), bones: all[0].bones }; const chart = buildBodyChart(restJoints(parts[0].skeleton as Skeleton), one)!; expect(chart, url).toBeTruthy();
  let o = 0; const F: number[] = []; parts.forEach((m, k) => { for (const i of m.getIndices()!) F.push(i + o); o += (all[k].P as ArrayLike<number>).length / 3; });
  return { P: one.P as Float32Array, c: classify(chart, one), chart, F };
}
const MARKS: [string, string, number, number][] = [   // part, atom, degrees round from its front, share of the way along the atom; the forearms' on their backs: the chart's arm axis is one straight line from shoulder to wrist, which runs 5 mm under the front of the kit's forearm and up to 7 mm OUTSIDE the front of a slimmer one, so there the front half of the angles has no skin (docs/CAST-ONE.md, "What the painter must fix"))
  ['chest', 'torsoFront', 0, .7], ['belly', 'torsoFront', 20, .25], ['back', 'torsoBack', 180, .6], ['neck', 'neck', 60, .5], ['left upper arm', 'upperArmL', 60, .5], ['right upper arm', 'upperArmR', -60, .5],
  ['left forearm', 'forearmL', 150, .5], ['right forearm', 'forearmR', -150, .5], ['left thigh', 'thighL', 30, .5], ['right calf', 'shinR', 150, .6], ['cheek', 'face', 45, .45],
];
const spans = (s: Skin, atom: number): [number, number] => { const g = ATOM_GROUP[atom]; let lo = 9, hi = -9; for (let v = 0; v < s.c.n; v++) if (s.c.atomW[v * ATOM_COUNT + atom] > .9) { const t = s.c.t[v * GROUP_COUNT + g]; lo = Math.min(lo, t); hi = Math.max(hi, t); } return [lo, hi]; };
/** Where a mark at this angle and this many metres along sits ON the surface: straight out from the part's axis (chartCoords is that geometry),
 *  exact, whatever the mesh's grain; and which part it says it is on. The outermost skin that is the part's own. */
function find(s: Skin, g: number, ang: number, t: number): { p: number[]; atom: string } | null {
  const G = s.chart.groups[g], o = [0, 1, 2].map((i) => G.o[i] + G.a[i] * t), d = [0, 1, 2].map((i) => G.f[i] * Math.cos(ang) + G.r[i] * Math.sin(ang)); let best: { r: number; p: number[]; w: number[] } | null = null;
  const X = (a: number[], b: number[]): number[] => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], D = (a: number[], b: number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (let i = 0; i < s.F.length; i += 3) {
    const f = [s.F[i], s.F[i + 1], s.F[i + 2]], [A, B, C] = f.map((v) => [0, 1, 2].map((k) => s.P[v * 3 + k])), e1 = B.map((q, k) => q - A[k]), e2 = C.map((q, k) => q - A[k]), h = X(d, e2), q = D(e1, h); if (Math.abs(q) < 1e-14) continue;
    const T = o.map((v, k) => v - A[k]), u = D(T, h) / q, Q = X(T, e1), v = D(d, Q) / q, r = D(e2, Q) / q; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6 || r <= 0) continue;
    const k3 = [1 - u - v, u, v], w = ATOMS.map((_, a) => f.reduce((n, x, k) => n + s.c.atomW[x * ATOM_COUNT + a] * k3[k], 0)), own = w.reduce((n, x, a) => n + (ATOM_GROUP[a] === g ? x : 0), 0);
    if (own >= .5 && (!best || r > best.r)) best = { r, p: o.map((x, k) => x + d[k] * r), w };
  }
  return best && { p: best.p, atom: ATOMS[best.w.indexOf(Math.max(...best.w))] };
}
describe('paint saved on today’s body', () => {
  it('lands on the same place of him and of her, desktop and phone', async () => {
    const kit = await skinOf(KIT_BODY_URL.male);
    for (const u of [HERO_ONE_URL, HERO_ONE_MOBILE_URL, CAST_ONE_URL, CAST_ONE_MOBILE_URL]) {
      const me = await skinOf(u); let worst = 0, sum = 0; const said: string[] = [];
      for (const [name, atom, deg, share] of MARKS) {
        const a = ATOMS.indexOf(atom as typeof ATOMS[number]), g = ATOM_GROUP[a], [lo, hi] = spans(kit, a), t = lo + (hi - lo) * share, x = find(kit, g, (deg * Math.PI) / 180, t)!, y = find(me, g, (deg * Math.PI) / 180, t)!; expect(!!x && !!y, `${u}: no skin where the ${name} mark goes`).toBe(true);
        const d = Math.hypot(...x.p.map((v, i) => v - y.p[i])) * 100; worst = Math.max(worst, d); sum += d; said.push(`${name} ${d.toFixed(1)}`); expect(y.atom, `${u} ${name} (${GROUPS[g]})`).toBe(x.atom);
      }
      if (process.env.DBG) console.info(u, 'marks moved: mean', (sum / MARKS.length).toFixed(1), 'cm, most', worst.toFixed(1), 'cm', said.join(', '));
      expect(worst, u).toBeLessThan(3);   // the bodies themselves differ by up to 3 cm
    }
  }, 120_000);
});
