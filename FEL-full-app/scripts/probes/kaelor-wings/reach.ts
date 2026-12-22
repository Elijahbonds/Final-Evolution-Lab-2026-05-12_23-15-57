import * as W from '@/lib/sanctuary/kaelorWing';
const k = 1.02;
const dirs: [number, number, number][] = [[0.7, 0.62, -0.3], [0.7, 0.62, -0.22], [0.66, 0.66, -0.2], [0.72, 0.62, -0.15]];
for (const dir of dirs) {
  (W.WING_SPAN_DIR as number[]).splice(0, 3, ...dir);
  const ax = W.wingAxes();
  const out: string[] = [`dir ${dir} n ${ax.n.map((x) => x.toFixed(2))}`];
  for (const [shape, sh, span, root] of [['quad', [0.18 * k, 0.64 * k, -0.02 * k], 0.8, [-0.03, -0.07, -0.34]], ['strider', [0.2 * k, 0.94 * k, 0], 0.76, [-0.03, -0.1, -0.2]], ['round', [0.18 * k, 0.5 * k, -0.02 * k], 0.72, [-0.03, -0.08, -0.26]]] as const) {
    for (const f of [1, 1.15]) {
      const p = W.kaelorWingParts(1, span * k * f, span * k, root.map((x) => x * k) as W.V3, k, null);
      let r = 0, top = 0;
      for (let i = 0; i < p.skin.positions.length; i += 3) { r = Math.max(r, Math.hypot(p.skin.positions[i] + sh[0], p.skin.positions[i + 2] + sh[2])); top = Math.max(top, p.skin.positions[i + 1] + sh[1]); }
      out.push(`${shape}${f > 1 ? '-sand' : ''} r ${r.toFixed(3)} top ${top.toFixed(2)} area ${p.area.toFixed(3)}`);
    }
  }
  console.log(out.join('\n  '));
}
