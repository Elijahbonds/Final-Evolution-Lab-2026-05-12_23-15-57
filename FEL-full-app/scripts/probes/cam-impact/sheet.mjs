// cam-impact / sheet — the lane's pictures (lane/cam-impact, 2026-12-04): JPG sheets from the rig's own screenshots and JSON, laid out
// as HTML (charts as inline SVG) and photographed by Chromium — a browser job: run it inside a gate-run.sh hold.
//   node scripts/probes/cam-impact/sheet.mjs <outDir> <picsDir>
//   <outDir>/a2: shots-pic0 / shots-pic1 (the upright camera, preset 0 / 1, 390x844), shots-kick0 / shots-kick2 (the kickoff, 0 / 2),
//                ext-*-pic0/pic1/kick0/kick2.json (camRows)
//   <outDir>/a9, a8, a3: ext-*-post11 / post7.json (posterRows, attempts) and shots/strip-onevone-poster-<i>/NN.jpg (a poster first)
// Writes upright-before-after.jpg (+ the raw 390x844 pair), kickoff-before-after.jpg, poster-slowmo-strip.jpg. Palette: blue #257de0,
// orange #f47230, ink #191919 / #666666.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { kickoff } from './kickoff.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)); const APP = path.resolve(HERE, '../../..');
const require = createRequire(path.join(APP, 'package.json'));
const { chromium } = require('playwright-core');
const [OUTD, PICS] = process.argv.slice(2); fs.mkdirSync(PICS, { recursive: true });
const img = (f) => (f && fs.existsSync(f) ? `data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}` : '');
const J = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const find = (dir, re) => { try { return fs.readdirSync(dir).filter((n) => re.test(n)).map((n) => path.join(dir, n)).sort(); } catch { return []; } };
const BLUE = '#257de0', ORANGE = '#f47230', INK = '#191919', INK2 = '#666666', GRID = '#e4e4e4';
const css = `body{margin:0;padding:18px 22px;background:#fff;font:15px/1.35 'DejaVu Sans',sans-serif;color:${INK}}h1{font-size:20px;margin:0 0 4px}p.s{margin:0 0 12px;color:${INK2};max-width:1180px}
.row{display:flex;gap:10px;align-items:flex-start;flex-wrap:wrap}figure{margin:0}figcaption{color:${INK2};font-size:12.5px;margin-top:4px}img{display:block;border-radius:4px}
.lab{font-size:13px;color:${INK2};margin:10px 0 4px}`;
function lines(series, { w = 560, h = 200, xl = '', yl = '', ymin = 0, ymax = 1, xmax = 1, bars = [] } = {}) {
  const L = 48, R = 14, T = 12, B = 34; const X = (x) => L + (x / xmax) * (w - L - R), Y = (y) => T + (1 - (y - ymin) / (ymax - ymin)) * (h - T - B);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">`;
  for (let k = 0; k <= 4; k++) { const v = ymin + (k / 4) * (ymax - ymin); s += `<line x1="${L}" x2="${w - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${GRID}"/><text x="${L - 6}" y="${Y(v) + 4}" font-size="11" fill="${INK2}" text-anchor="end">${+v.toFixed(2)}</text>`; }
  for (let k = 0; k <= 4; k++) { const v = (k / 4) * xmax; s += `<text x="${X(v)}" y="${h - B + 14}" font-size="11" fill="${INK2}" text-anchor="middle">${+v.toFixed(0)}</text>`; }
  for (const b of bars) s += `<line x1="${L}" x2="${w - R}" y1="${Y(b.y)}" y2="${Y(b.y)}" stroke="#999" stroke-dasharray="4 3"/><text x="${w - R}" y="${Y(b.y) - 4}" font-size="11" fill="${INK2}" text-anchor="end">${b.t}</text>`;
  for (const se of series) s += `<polyline fill="none" stroke="${se.color}" stroke-width="2" points="${se.pts.map(([x, y]) => `${X(x).toFixed(1)},${Y(Math.max(ymin, Math.min(ymax, y))).toFixed(1)}`).join(' ')}"/>`;
  s += `<text x="${(L + w - R) / 2}" y="${h - 4}" font-size="12" fill="${INK2}" text-anchor="middle">${xl}</text><text x="12" y="${T + (h - T - B) / 2}" font-size="12" fill="${INK2}" transform="rotate(-90 12 ${T + (h - T - B) / 2})" text-anchor="middle">${yl}</text>`;
  return s + '</svg>';
}
const legend = (items) => `<div style="display:flex;gap:14px;font-size:13px;color:${INK2};margin:4px 0">${items.map(([c, t]) => `<span><span style="display:inline-block;width:12px;height:12px;border-radius:2px;background:${c};vertical-align:-1px;margin-right:5px"></span>${t}</span>`).join('')}</div>`;
// (a frame whose eye jumps more than 3 m is a CUT — kickoff.mjs's rule — and is drawn as 0 turn: a cut is editing, not a turn)
const turnSeries = (rows, n = 60) => { const L = rows.filter((r) => r[8] === 0).slice(0, n); const out = []; for (let i = 1; i < L.length; i++) { const a = [L[i - 1][4], L[i - 1][5], L[i - 1][6]], b = [L[i][4], L[i][5], L[i][6]]; const cut = Math.hypot(L[i][1] - L[i - 1][1], L[i][2] - L[i - 1][2], L[i][3] - L[i - 1][3]) > 3; const d = Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / ((Math.hypot(...a) * Math.hypot(...b)) || 1))); out.push([i, cut ? 0 : Math.acos(d) * 180 / Math.PI * 60]); } return out; };
const heroX = (rows, n = 60) => rows.filter((r) => r[8] === 0).slice(0, n).map((r, i) => [i, r[12]]);
const heightShare = (rows) => { const h = rows.filter((r) => r[8] === 0).map((r) => (r[10] - r[11]) / 2).filter(Number.isFinite).sort((a, b) => a - b); return h.length ? Math.round(1000 * h[Math.floor(h.length / 2)]) / 10 : null; };

const pages = [];
// 1. the upright camera before / after
{
  const A = path.join(OUTD, 'a2'); const b = find(path.join(A, 'shots-pic0'), /\.jpg$/), a = find(path.join(A, 'shots-pic1'), /\.jpg$/);
  const r0 = J(find(A, /pic0\.json$/)[0]), r1 = J(find(A, /pic1\.json$/)[0]);
  const N = Math.min(b.length, a.length, 6);
  if (N) {
    const fr = (f) => (f.match(/f(\d+)\.jpg$/) || [])[1];
    // live frames only for the raw pair (a replay or the dead-ball beat is drawn letterboxed): the camRows' cinematic flag at that frame
    const live = (r, f) => { const row = (r?.camRows || []).find((x) => x[0] >= Number(f)); return !row || row[8] === 0; };
    const liveIdx = Array.from({ length: N }, (_, i) => i).filter((i) => live(r0, fr(b[i])) && live(r1, fr(a[i])));
    const pick = liveIdx.length ? liveIdx[Math.min(liveIdx.length - 1, 2)] : 0;   // (the third live pair: past the first check-up's letterbox)
    fs.copyFileSync(b[pick], path.join(PICS, 'upright-before-390x844.jpg')); fs.copyFileSync(a[pick], path.join(PICS, 'upright-after-390x844.jpg'));
    const cells = Array.from({ length: N }, (_, i) => `<div><div class="lab">game frame ${+fr(b[i])}${live(r0, fr(b[i])) ? '' : ' (replay / dead ball)'}</div><div class="row"><figure><img src="${img(b[i])}" width="180"><figcaption>before (preset 0)</figcaption></figure><figure><img src="${img(a[i])}" width="180"><figcaption>after (preset 1)</figcaption></figure></div></div>`).join('');
    pages.push({ name: 'upright-before-after.jpg', w: 1240, html: `<h1>The 1v1 camera on an upright phone (390 × 844): before and after the upright preset</h1>
<p class="s">The same seed and the same game frames (the rig's deterministic clock), drawn at 390 × 844. <b>Before</b>: the high view as it ships. <b>After</b>: <code>hoops.highCamUprightPreset</code> 1 — the eye 8.5 m back (11.2), 4.2 m up (6.8), swung 12° (32°), the players kept above the bottom 0.28 of the screen (0.34), so the rim, the rival and you stack up the narrow screen. Median drawn height of the hero over these runs: ${heightShare(r0?.camRows || []) ?? '–'} % → ${heightShare(r1?.camRows || []) ?? '–'} % of the screen. The switch ships OFF so the owner can try both on the feel panel.</p>
<div class="row" style="gap:22px">${cells}</div>` });
  }
}
// 2. the kickoff before / after
{
  const A = path.join(OUTD, 'a2'); const b = find(path.join(A, 'shots-kick0'), /\.jpg$/), a = find(path.join(A, 'shots-kick2'), /\.jpg$/);
  const r0 = J(find(A, /kick0\.json$/)[0]), r2 = J(find(A, /kick2\.json$/)[0]);
  if (b.length && a.length && r0 && r2) {
    const k0 = kickoff(r0.camRows || [], 36), k2 = kickoff(r2.camRows || [], 36);
    const strip = (fs_) => fs_.slice(0, 12).map((f) => `<figure><img src="${img(f)}" width="86"><figcaption>f${+(f.match(/f(\d+)\.jpg$/) || [])[1]}</figcaption></figure>`).join('');
    const t0 = turnSeries(r0.camRows, 40), t2 = turnSeries(r2.camRows, 40);
    const x0 = heroX(r0.camRows, 40), x2 = heroX(r2.camRows, 40);
    pages.push({ name: 'kickoff-before-after.jpg', w: 1240, html: `<h1>The 1v1 kickoff: the press that skips the intro, before and after</h1>
<p class="s"><b>Before</b> (<code>hoops.kickoffCamClean</code> 0): the hand-over eased toward a stale look (Babylon's getTarget() is the last rendered frame's), the hero left the screen and the view snapped at the end — ${k0.turnMaxDegS} °/s at its worst, ${k0.snaps} one-frame snap, hero off screen ${k0.heroOffFrames} frames. <b>After</b> (2, ships): the press cuts to the high view while the letterbox opens — ${k2.snaps} snaps, the hero off screen ${k2.heroOffFrames} frames, and from the cut on the view does not turn (worst turn ${k2.turnMaxDegS} °/s on the cut frame itself, a cut).</p>
<div class="lab">before — a picture every 3 game frames</div><div class="row">${strip(b)}</div>
<div class="lab">after</div><div class="row">${strip(a)}</div>
<div class="row" style="margin-top:12px;gap:30px"><div>${legend([[ORANGE, 'before'], [BLUE, 'after']])}${lines([{ color: ORANGE, pts: t0 }, { color: BLUE, pts: t2 }], { xl: 'live frame (1/60 s)', yl: 'camera turn (°/s; a cut drawn as 0)', ymax: 2200, xmax: 40, bars: [{ y: 120, t: 'bar 120 °/s' }] })}</div>
<div>${legend([[ORANGE, 'before'], [BLUE, 'after']])}${lines([{ color: ORANGE, pts: x0 }, { color: BLUE, pts: x2 }], { xl: 'live frame', yl: 'hero across the screen', ymin: -1.5, ymax: 3.2, xmax: 40, bars: [{ y: 1, t: 'right edge' }, { y: -1, t: 'left edge' }] })}</div></div>` });
  }
}
// 3. the slow-mo poster
{
  // the runs: a8 (seed 11) and a3 (seed 7); a POSTER's slow beat first, else any big play's (a rim block)
  const runs = [['a9', /post11\.json$/], ['a8', /post11\.json$/], ['a3', /post7\.json$/]].map(([d, re]) => ({ A: path.join(OUTD, d), r: J(find(path.join(OUTD, d), re)[0]) })).filter((x) => x.r && x.r.attempts);
  const pickRun = (re) => { for (const x of runs) { const t = x.r.attempts.find((a) => (a.lines || []).some((l) => re.test(l[1]))); if (t) return { ...x, att: t }; } return null; };
  const got = pickRun(/BIGPLAY\] poster/) || pickRun(/BIGPLAY/) || (runs[0] ? { ...runs[0], att: runs[0].r.attempts[0] } : null);
  if (got) {
    const { A, r, att } = got;
    const dir = path.join(A, 'shots', `strip-onevone-poster-${att.i}`); const fr = find(dir, /\.jpg$/);
    const rows = r.posterRows || []; const byF = new Map(rows.map((x) => [x[0], x]));
    const every = Number(process.env.POSTER_STRIP_EVERY ?? 2);
    const big = (att.lines || []).find((l) => /BIGPLAY/.test(l[1]));
    const win = rows.filter((x) => x[0] >= att.fTap - 4 && x[0] <= att.fTap + fr.length * every + 4);
    const speed = []; for (let i = 1; i < win.length; i++) speed.push([win[i][0] - att.fTap, Math.hypot(win[i][3] - win[i - 1][3], win[i][5] - win[i - 1][5]) * 60]);
    const scale = win.map((x) => [x[0] - att.fTap, x[1]]); const anim = win.map((x) => [x[0] - att.fTap, x[2]]);
    const cells = fr.map((f, i) => { const g = att.fTap + 1 + i * every; const row = byF.get(g) || byF.get(g + 1); const k = row ? row[1] : 1, an = row ? row[2] : 1; const slow = an > 0.01 && an < 0.99; return `<figure><img src="${img(f)}" width="118" style="outline:${slow ? `3px solid ${BLUE}` : 'none'}"><figcaption>+${i * every} f · ${slow ? `${an}× slow` : k === 0 ? 'hit-stop' : k < 1 ? 'hit-stop ease' : '1×'}</figcaption></figure>`; }).join('');
    const xmax = Math.max(10, fr.length * every);
    pages.push({ name: 'poster-slowmo-strip.jpg', w: 1240, html: `<h1>A big play in slow motion: ${big && /poster/.test(big[1]) ? 'a poster' : 'a dunk swatted at the rim'} (1v1 rig, seed ${r.seed}, drawn at 260 × 562)</h1>
<p class="s">The mode's probe seam sets a poster up (my ball, a run-up, the rival on his feet between me and the ring); the stick drives at the rim with TURBO held and SHOOT is tapped. A picture every ${every} game frames from the tap; outlined in blue = the big play's slow beat (<code>hoops.bigPlaySlowMo</code> 1: ${big ? big[1].replace(/^\[1V1-BIGPLAY\] /, '') : 'see the log'}). In the beat the bodies, the ball and the clips move at 0.4×, so the same 2 game frames cover less of the flight; the next press would end it at once.</p>
<div class="row">${cells}</div>
<div class="row" style="margin-top:12px;gap:30px"><div>${legend([[BLUE, 'the game clock (harness timeScale)'], [ORANGE, 'the clips (animation clock)']])}${lines([{ color: BLUE, pts: scale }, { color: ORANGE, pts: anim }], { xl: 'game frames after the tap', yl: 'clock share', ymin: 0, ymax: 1.05, xmax })}</div>
<div>${legend([[BLUE, 'hero speed over the floor (m/s, per drawn frame)']])}${lines([{ color: BLUE, pts: speed }], { xl: 'game frames after the tap', yl: 'm/s', ymin: 0, ymax: Math.max(4, ...speed.map((p) => p[1])) * 1.1, xmax })}</div></div>` });
  }
}
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_EXE ?? ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find((p) => fs.existsSync(p)), args: ['--no-sandbox'] });
try {
  for (const pg of pages) {
    const p = await b.newPage({ viewport: { width: pg.w, height: 400 } });
    await p.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${pg.html}</body></html>`);
    await p.screenshot({ path: path.join(PICS, pg.name), type: 'jpeg', quality: 82, fullPage: true });
    await p.close(); console.log('wrote', pg.name);
  }
} finally { await b.close(); }
