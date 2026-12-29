// workout-moves lane: how much of each loop a wrist spends inside the hips (an egg 14 cm out to the sides, 11 cm up and down, 10 cm front to back,
// round the hip joints' middle).   npx tsx scripts/probes/workout-moves/hips.ts <out.json> [part/parts]
import fs from 'node:fs';
import { FORM_BONES } from '../../../lib/babylon/anim/authored/clipForm';
import { CLIP_NAMES } from '../library-audit/rig';
import { loadFormRig } from '../library-audit/form-rig';
(async () => {
  const [out, part = '1/1'] = process.argv.slice(2), [i, n] = part.split('/').map(Number), r = await loadFormRig('female'), B = FORM_BONES.length, all: Record<string, number> = {};
  type V = number[]; const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a: V, b: V) => a.map((v, k) => v - b[k]), unit = (a: V) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, cross = (a: V, b: V) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (const c of CLIP_NAMES.filter((_, k) => k % n === i - 1)) {
    const g = r.rig.build(c); if (!g) continue; const o = r.loop(g); g.dispose(); let inside = 0;
    for (let f = 0; f < o.n; f++) {
      const at = (b: string) => { const k = (f * B + (FORM_BONES as readonly string[]).indexOf(b)) * 3; return [o.p[k], o.p[k + 1], o.p[k + 2]]; }, L = at('LeftUpLeg'), R = at('RightUpLeg'), m = L.map((v, k) => (v + R[k]) / 2), x = unit(sub(R, L)), u0 = sub(at('Spine'), m), u = unit(u0.map((v, k) => v - x[k] * dot(u0, x))), z = cross(x, u);
      if (['LeftHand', 'RightHand'].some((h) => { const d = sub(at(h), m); return (dot(d, x) / 0.14) ** 2 + (dot(d, u) / 0.11) ** 2 + (dot(d, z) / 0.1) ** 2 < 1; })) inside++;
    }
    all[c] = inside / o.n;
  }
  fs.writeFileSync(out, JSON.stringify(all)); process.exit(0);
})();
