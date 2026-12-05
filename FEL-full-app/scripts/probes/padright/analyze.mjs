// padright / analyze — right-runs-right.mjs's runs as a table (lane/padright, 2026-12-05). Per test, over the first WIN frames (default 30
// = 0.5 s) after the input:
//   screen°   the direction the body travelled ON SCREEN: the root's displacement read against the camera's flat forward (screen-up = 0°,
//             screen-right = 90°, screen-down = 180°, screen-left = 270°). The 1v1 high view only slides, so its flat forward is the screen's
//             up on the court.
//   avg m/s   the distance covered in the window / its length;  end m/s  the speed over the window's last 6 frames
//   turned°   how far the body's facing turned (the backpedal holds it: ~0°; a run turns onto the stick)
//   lat f     frames from the frame the input was sent to the first drawn frame the root moved more than 1 mm (the input latency)
//   node scripts/probes/padright/analyze.mjs <run.json> [...]      JSON=1: one JSON line per run     --selftest
import fs from 'node:fs';
const WIN = Number(process.env.WIN ?? 30);
const wrap = (a) => { while (a > 180) a -= 360; while (a < -180) a += 360; return a; };
const r2 = (v) => Math.round(v * 100) / 100;
export function measure(t, win = WIN) {
  const rows = t.rows; const i0 = rows.findIndex((r) => r[0] > t.f0) - 1; if (i0 < 0) return null;
  const base = rows[i0]; const w = rows.slice(i0, i0 + win + 1); const end = w[w.length - 1];
  const dx = end[1] - base[1], dz = end[2] - base[2];
  const fl = Math.hypot(base[4], base[5]) || 1, Fx = base[4] / fl, Fz = base[5] / fl, Rx = Fz, Rz = -Fx;
  const up = dx * Fx + dz * Fz, right = dx * Rx + dz * Rz;
  let screen = Math.atan2(right, up) * 180 / Math.PI; if (screen < 0) screen += 360;
  const secs = (w.length - 1) / 60;
  const e6 = w[Math.max(0, w.length - 7)]; const endV = Math.hypot(end[1] - e6[1], end[2] - e6[2]) / ((w.length - 1 - Math.max(0, w.length - 7)) / 60);
  const turned = wrap((end[3] - base[3]) * 180 / Math.PI);
  const mv = rows.slice(i0 + 1).find((r) => Math.hypot(r[1] - base[1], r[2] - base[2]) > 0.001);
  return { device: t.device, test: t.test, screenDeg: Math.round(screen), avgMps: r2(Math.hypot(dx, dz) / secs), endMps: r2(endV), turnedDeg: Math.round(turned), latFrames: mv ? mv[0] - t.f0 : null, padActive: t.bus?.gamepadActive };
}
if (process.argv.includes('--selftest')) {
  // a body moving 3 m/s along +X with the camera looking +Z (screen-right = +X): 90°, 3 m/s, latency 1
  const rows = Array.from({ length: 40 }, (_, i) => [100 + i, i <= 1 ? 0 : (i - 1) * 3 / 60, 0, 0, 0, 1]);
  const m = measure({ device: 'x', test: 'y', f0: 100, rows, bus: {} });
  const ok = m.screenDeg === 90 && Math.abs(m.avgMps - 3) < 0.11 && m.latFrames === 2 && m.turnedDeg === 0;
  console.log(ok ? 'SELFTEST OK' : 'SELFTEST FAILED', JSON.stringify(m)); process.exit(ok ? 0 : 1);
}
for (const f of process.argv.slice(2)) {
  const r = JSON.parse(fs.readFileSync(f, 'utf8'));
  const out = (r.rr?.tests ?? []).map((t) => measure(t));
  if (process.env.JSON === '1') { console.log(JSON.stringify({ file: f.split('/').pop(), view: r.view, feel: r.feel, out })); continue; }
  console.log(`${f.split('/').pop()}  view ${r.view}  feel ${JSON.stringify(r.feel)}`);
  for (const m of out) if (m) console.log(`  ${m.device.padEnd(6)} ${m.test.padEnd(7)} screen ${String(m.screenDeg).padStart(4)}°  avg ${m.avgMps.toFixed(2)} m/s  end ${m.endMps.toFixed(2)} m/s  turned ${String(m.turnedDeg).padStart(4)}°  latency ${m.latFrames} f  pad ${m.padActive}`);
}
