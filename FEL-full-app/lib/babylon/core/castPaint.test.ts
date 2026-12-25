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

interface Skin { P: Float32Array; c: Classified; chart: BodyChart }
async function skinOf(url: string): Promise<Skin> {
  const s = new Scene(new NullEngine()); const g = await SceneLoader.ImportMeshAsync('', 'data:model/gltf-binary;base64,' + readFileSync('public' + url).toString('base64'), '', s, undefined, '.glb');
  const parts = g.meshes.filter((m) => /^Body(_face|_under)?$/.test(m.name) && m.getTotalVertices() > 0) as Mesh[]; const all = parts.map((m) => restSkin(m)!);
  const cat = (k: 'P' | 'J' | 'W'): Float32Array => Float32Array.from(all.flatMap((a) => Array.from(a[k] as ArrayLike<number>)));
  const one: SkinInput = { P: cat('P'), J: cat('J'), W: cat('W'), bones: all[0].bones }; const chart = buildBodyChart(restJoints(parts[0].skeleton as Skeleton), one)!; expect(chart, url).toBeTruthy();
  return { P: one.P as Float32Array, c: classify(chart, one), chart };
}
const MARKS: [string, string, number, number][] = [   // part, atom, degrees round from its front, share of the way along the atom; each where every body has skin points (no body has any at 0 on a forearm: its bones run along the front)
  ['chest', 'torsoFront', 0, .7], ['belly', 'torsoFront', 20, .25], ['back', 'torsoBack', 180, .6], ['neck', 'neck', 60, .5], ['left upper arm', 'upperArmL', 60, .5], ['right upper arm', 'upperArmR', -60, .5],
  ['left forearm', 'forearmL', 150, .5], ['right forearm', 'forearmR', 90, .5], ['left thigh', 'thighL', 30, .5], ['right calf', 'shinR', 150, .6], ['cheek', 'face', 45, .45],
];
const spans = (s: Skin, atom: number): [number, number] => { const g = ATOM_GROUP[atom]; let lo = 9, hi = -9; for (let v = 0; v < s.c.n; v++) if (s.c.atomW[v * ATOM_COUNT + atom] > .9) { const t = s.c.t[v * GROUP_COUNT + g]; lo = Math.min(lo, t); hi = Math.max(hi, t); } return [lo, hi]; };
/** Where a mark at this angle and this many metres along sits, and which part it says it is on. */
function find(s: Skin, g: number, ang: number, t: number): { p: number[]; atom: string } {
  const near: [number, number][] = [];   // the six skin points nearest the mark, the nearer the heavier: a phone's points are up to 6 cm apart
  for (let v = 0; v < s.c.n; v++) { let own = 0; for (let a = 0; a < ATOM_COUNT; a++) if (ATOM_GROUP[a] === g) own += s.c.atomW[v * ATOM_COUNT + a]; if (own < .6) continue; let d = s.c.ang[v * GROUP_COUNT + g] - ang; d = Math.atan2(Math.sin(d), Math.cos(d)) * .06; near.push([Math.hypot(d, s.c.t[v * GROUP_COUNT + g] - t), v]); }
  near.sort((x, y) => x[0] - y[0]); const six = near.slice(0, 6), k = six.map(([e]) => 1 / (e + .002) ** 2), sum = k.reduce((x, y) => x + y, 0), at = six[0][1];
  const w = Array.from(s.c.atomW.slice(at * ATOM_COUNT, (at + 1) * ATOM_COUNT)); return { p: [0, 1, 2].map((j) => six.reduce((q, [, v], i) => q + (s.P[v * 3 + j] * k[i]) / sum, 0)), atom: ATOMS[w.indexOf(Math.max(...w))] };
}
describe('paint saved on today’s body', () => {
  it('lands on the same place of him and of her, desktop and phone', async () => {
    const kit = await skinOf(KIT_BODY_URL.male);
    for (const u of [HERO_ONE_URL, HERO_ONE_MOBILE_URL, CAST_ONE_URL, CAST_ONE_MOBILE_URL]) {
      const me = await skinOf(u); let worst = 0, sum = 0;
      for (const [name, atom, deg, share] of MARKS) {
        const a = ATOMS.indexOf(atom as typeof ATOMS[number]), g = ATOM_GROUP[a], [lo, hi] = spans(kit, a), t = lo + (hi - lo) * share, x = find(kit, g, (deg * Math.PI) / 180, t), y = find(me, g, (deg * Math.PI) / 180, t);
        const d = Math.hypot(...x.p.map((v, i) => v - y.p[i])) * 100; worst = Math.max(worst, d); sum += d; expect(y.atom, `${u} ${name} (${GROUPS[g]})`).toBe(x.atom);
      }
      if (process.env.DBG) console.info(u, 'marks moved: mean', (sum / MARKS.length).toFixed(1), 'cm, most', worst.toFixed(1), 'cm');
      expect(worst, u).toBeLessThan(4);   // the bodies themselves differ by up to 3 cm, and the skin points this reads are up to 6 cm apart on a phone
    }
  }, 120_000);
});
