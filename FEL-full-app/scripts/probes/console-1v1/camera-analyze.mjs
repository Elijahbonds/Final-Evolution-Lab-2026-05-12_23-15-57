// console-1v1 / camera-analyze — reads camera-ext.mjs runs: the camera and the framing a phone player sees in natural 1v1 play.
//   node scripts/probes/console-1v1/camera-analyze.mjs <run.json> [...]     --selftest: synthetic rows with known answers
// Live frames only (no replay). Reports: eye yaw p99 / max (°/s), the eye's slide speed p50 / max, accel p99 (m/s²), jerk p99 (m/s³),
// shiver (acceleration sign flips along the motion over 0.5 m/s² both sides, per s), cuts (eye > 1.5 m in a frame, per minute);
// framing: the share of frames with the hero (head and feet), the rival (hips) and the rim on screen, and with all three; the hero's
// drawn height (head to lower foot) as a share of the screen height (p10 / p50 / p90); the share of frames the hero's feet are in the
// bottom DECK share of the screen (upright: the touch deck's band; assumption 0.30 — the deck's buttons reach ~30 % up an 844 px phone).
import fs from 'node:fs';
const pct = (a, p) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };
const r2 = (v) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 100) / 100);
const wrap = (a) => { while (a > 180) a -= 360; while (a < -180) a += 360; return a; };
const on = (x, y) => Math.abs(x) <= 1 && Math.abs(y) <= 1;
export function analyse(rows, deck = 0.30, W = 390, H = 844) {
  const L = rows.filter((r) => r[8] === 0); const n = L.length; if (n < 10) return null;
  const P = L.map((r) => [r[1], r[2], r[3]]);
  const yaw = [], spd = [], acc = [], jerk = []; let cuts = 0, shiver = 0; let pv = null, pa = null;
  for (let i = 1; i < n; i++) {
    if (L[i][0] !== L[i - 1][0] + 1) { pv = null; pa = null; continue; }   // a replay gap: restart the derivatives
    const d = P[i].map((p, k) => p - P[i - 1][k]); const step = Math.hypot(...d);
    if (step > 1.5) { cuts++; pv = null; pa = null; continue; }
    yaw.push(Math.abs(wrap((Math.atan2(L[i][4], L[i][6]) - Math.atan2(L[i - 1][4], L[i - 1][6])) * 180 / Math.PI)) * 60);
    const v = d.map((x) => x * 60); spd.push(Math.hypot(...v));
    if (pv) { const a = v.map((x, k) => (x - pv[k]) * 60); acc.push(Math.hypot(...a));
      if (pa) { jerk.push(Math.hypot(...a.map((x, k) => (x - pa[k]) * 60))); const m = Math.hypot(...v) || 1; const al = (q) => (q[0] * v[0] + q[1] * v[1] + q[2] * v[2]) / m; const p0 = al(pa), p1 = al(a); if (Math.abs(p0) > 0.5 && Math.abs(p1) > 0.5 && Math.sign(p0) !== Math.sign(p1)) shiver++; }
      pa = a; }
    pv = v;
  }
  let jolts = 0; for (let i = 1; i < n; i++) { if (L[i][0] !== L[i - 1][0] + 1) continue; const st = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]); if (st > 0.3 && st <= 1.5) jolts++; }
  const wob = (ix, iy) => { const out = []; for (let i = 2; i < n - 2; i++) { if (L[i + 2][0] - L[i - 2][0] !== 4) continue; let cut = false; for (let k = -2; k < 2; k++) if (Math.hypot(P[i + k + 1][0] - P[i + k][0], P[i + k + 1][1] - P[i + k][1], P[i + k + 1][2] - P[i + k][2]) > 0.3) cut = true; if (cut) continue;
    let mx = 0, my = 0; for (let k = -2; k <= 2; k++) { mx += L[i + k][ix]; my += L[i + k][iy]; } mx /= 5; my /= 5; const d = Math.hypot((L[i][ix] - mx) * W / 2, (L[i][iy] - my) * H / 2); if (Number.isFinite(d)) out.push(d); } return out; };
  const rimW = wob(17, 18), heroW = wob(12, 13);
  let heroOn = 0, foeOn = 0, rimOn = 0, all = 0, feetInDeck = 0; const hgt = [];
  for (const r of L) {
    const h = on(r[9], r[10]) && on(r[12], r[11]), f = on(r[14], r[15]), m = on(r[17], r[18]);
    heroOn += h; foeOn += f; rimOn += m; all += h && f && m;
    if (Number.isFinite(r[10]) && Number.isFinite(r[11])) hgt.push((r[10] - r[11]) / 2);
    if (r[11] < -1 + 2 * deck) feetInDeck++;
  }
  const s = (k) => r2(100 * k / n);
  return { liveFrames: n, yawP99: r2(pct(yaw, 0.99)), yawMax: r2(Math.max(0, ...yaw)), slideP50: r2(pct(spd, 0.5)), slideMax: r2(Math.max(0, ...spd)), accelP99: r2(pct(acc, 0.99)), jerkP99: r2(pct(jerk, 0.99)),
    cutsPerMin: r2(cuts / (n / 3600)), joltsPerMin: r2(jolts / (n / 3600)),
    rimWobbleP99Px: r2(pct(rimW, 0.99)), rimWobbleOver1PxPct: r2(100 * rimW.filter((d) => d > 1).length / Math.max(1, rimW.length)), heroWobbleP99Px: r2(pct(heroW, 0.99)), heroOnPct: s(heroOn), rivalOnPct: s(foeOn), rimOnPct: s(rimOn), allThreePct: s(all),
    heroHeightShare: [r2(pct(hgt, 0.1)), r2(pct(hgt, 0.5)), r2(pct(hgt, 0.9))], heroFeetInDeckPct: s(feetInDeck) };
}
if (process.argv.includes('--selftest')) {
  const row = (f, x) => [f, x, 8, -10, 0, -0.5, 0.86, 0.8, 0, 0, 0.2, -0.2, 0, 0, 0.3, 0, 0.3, -0.4, 0.5];
  const a = analyse(Array.from({ length: 200 }, (_, i) => row(i, i / 60)));
  const ok = a && a.heroOnPct === 100 && a.allThreePct === 100 && Math.abs(a.slideP50 - 1) < 0.01 && a.rimWobbleP99Px === 0 && a.cutsPerMin === 0 && a.joltsPerMin === 0 && a.heroHeightShare[1] === 0.2 && a.heroFeetInDeckPct === 0;
  console.log(ok ? 'SELFTEST OK' : 'SELFTEST FAILED', JSON.stringify(a)); process.exit(ok ? 0 : 1);
}
for (const f of process.argv.slice(2)) { const r = JSON.parse(fs.readFileSync(f, 'utf8')); const [w, h] = String(r.view).split('x').map(Number); const up = h > w; console.log(f.split('/').pop(), r.view, JSON.stringify(analyse(r.camRows || [], 0.30, up ? 390 : 844, up ? 844 : 390))); }
