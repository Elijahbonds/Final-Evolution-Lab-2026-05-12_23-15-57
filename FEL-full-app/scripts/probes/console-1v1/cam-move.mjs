// console-1v1 / cam-move — the camera as a phone player feels it, from move-feel/feel-ext.mjs runs (lane/console-1v1, 2026-12-03).
// move-feel's analyze.mjs reads the camera's TURN (yaw rate) — the 1v1 camera has been the high sideline view since 2026-11-21
// (hoops.oneVOneCam 1), which never turns and only SLIDES, so its feel is in the translation. Per test, over every drawn frame:
//   · yaw p99 / max (°/s) — should be ~0 on the high view (the control: the follow camera turns, the high one does not);
//   · the eye's slide: speed p50 / max (m/s), acceleration p99 (m/s²), jerk p99 (m/s³), from the eye's position each frame;
//   · SHIVER: frames where the eye's acceleration flips sign along its own motion with |a| over 0.5 m/s² on both sides, per second
//     (a steady run should give none);
//   · the hero on screen: hips NDC x / y min-max (upright phone: the deck covers the bottom of the screen; −1 is the bottom edge).
//   node scripts/probes/console-1v1/cam-move.mjs <run.json> [...]        --selftest: a synthetic eye with known answers
import fs from 'node:fs';
const C = { f: 0, x: 1, z: 2, cx: 10, cy: 11, cz: 12, fx: 13, fz: 15, ndx: 17, ndy: 18 };
const pct = (a, p) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };
const r2 = (v) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 100) / 100);
const wrap = (a) => { while (a > 180) a -= 360; while (a < -180) a += 360; return a; };
export function camMove(rows) {
  const n = rows.length; if (n < 5) return null;
  const P = rows.map((r) => [r[C.cx], r[C.cy], r[C.cz]]);
  const v = []; for (let i = 1; i < n; i++) v.push(P[i].map((p, k) => (p - P[i - 1][k]) * 60));
  const a = []; for (let i = 1; i < v.length; i++) a.push(v[i].map((p, k) => (p - v[i - 1][k]) * 60));
  const j = []; for (let i = 1; i < a.length; i++) j.push(a[i].map((p, k) => (p - a[i - 1][k]) * 60));
  const L = (x) => Math.hypot(...x);
  let shiver = 0;
  for (let i = 1; i < a.length; i++) { const dir = v[i]; const m = L(dir) || 1; const along = (q) => (q[0] * dir[0] + q[1] * dir[1] + q[2] * dir[2]) / m; const p0 = along(a[i - 1]), p1 = along(a[i]); if (Math.abs(p0) > 0.5 && Math.abs(p1) > 0.5 && Math.sign(p0) !== Math.sign(p1)) shiver++; }
  const yaw = []; for (let i = 1; i < n; i++) yaw.push(Math.abs(wrap((Math.atan2(rows[i][C.fx], rows[i][C.fz]) - Math.atan2(rows[i - 1][C.fx], rows[i - 1][C.fz])) * 180 / Math.PI)) * 60);
  const ndx = rows.map((r) => r[C.ndx]), ndy = rows.map((r) => r[C.ndy]);
  return { frames: n, yawP99: r2(pct(yaw, 0.99)), yawMax: r2(Math.max(...yaw)), speedP50: r2(pct(v.map(L), 0.5)), speedMax: r2(Math.max(...v.map(L))),
    accelP99: r2(pct(a.map(L), 0.99)), jerkP99: r2(pct(j.map(L), 0.99)), shiverPerSec: r2(shiver / (n / 60)),
    heroNdcX: [r2(Math.min(...ndx)), r2(Math.max(...ndx))], heroNdcY: [r2(Math.min(...ndy)), r2(Math.max(...ndy))] };
}
if (process.argv.includes('--selftest')) {
  // an eye sliding at a steady 2 m/s (no shiver, accel 0), then one that zig-zags its acceleration every frame (shiver every frame)
  const row = (f, cx) => { const r = new Array(22).fill(0); r[0] = f; r[10] = cx; r[13] = 0; r[15] = 1; return r; };
  const steady = Array.from({ length: 120 }, (_, i) => row(i, i * 2 / 60));
  const zig = Array.from({ length: 120 }, (_, i) => row(i, i * 2 / 60 + (i % 2 ? 0.01 : 0)));
  const s = camMove(steady), z = camMove(zig);
  const ok = s.shiverPerSec === 0 && Math.abs(s.speedP50 - 2) < 0.01 && s.yawMax === 0 && z.shiverPerSec > 50;
  console.log(ok ? 'SELFTEST OK' : 'SELFTEST FAILED', JSON.stringify({ steady: s, zig: { shiver: z.shiverPerSec } })); process.exit(ok ? 0 : 1);
}
for (const f of process.argv.slice(2)) {
  const r = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const t of r.mf?.tests ?? []) console.log(f.split('/').pop(), t.name.padEnd(10), JSON.stringify(camMove(t.rows)), 'pops', t.pops, 'severe', t.severe, 'slideP90', t.slideP90Cm);
}
