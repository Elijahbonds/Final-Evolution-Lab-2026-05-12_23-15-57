// console-1v1 / sheet — the audit's pictures (lane/console-1v1, 2026-12-03): four JPG sheets from the runs' own JSON and screenshots,
// each chart drawn as inline SVG on a white page and photographed by Chromium (a browser job: run it inside a gate-run.sh hold).
//   node scripts/probes/console-1v1/sheet.mjs <scratchDir> <outDir>
//   <scratchDir> holds: head/touch-flick.json, head/slide-by-gait.json, head/retreat-cone.txt, out/touch3/touch-deck.json + deck-390x844.jpg,
//   out/r2/ext-onevone-pro-s7-cam7.json (camRows), out/r4pic/shots/onevone-every-f*.jpg, out/r1 + out/r3 ext-*.json (feel-ext rows)
// Colours: the dataviz reference palette (blue #257de0, orange #f47230; text #191919 / #666666; a bar line in grey).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)); const APP = path.resolve(HERE, '../../..');
const require = createRequire(path.join(APP, 'package.json'));
const [SD, OUT] = process.argv.slice(2); fs.mkdirSync(OUT, { recursive: true });
const J = (f) => { try { return JSON.parse(fs.readFileSync(path.join(SD, f), 'utf8')); } catch { return null; } };
const img = (f) => (fs.existsSync(f) ? `data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}` : '');
const BLUE = '#257de0', ORANGE = '#f47230', INK = '#191919', INK2 = '#666666', GRID = '#e4e4e4';
const css = `body{margin:0;padding:18px 22px;background:#fff;font:15px/1.35 'DejaVu Sans',sans-serif;color:${INK}}h1{font-size:20px;margin:0 0 4px}p.s{margin:0 0 12px;color:${INK2}}
.row{display:flex;gap:18px;align-items:flex-start}figure{margin:0}figcaption{color:${INK2};font-size:13px;margin-top:6px;max-width:520px}.lg{display:flex;gap:14px;font-size:13px;color:${INK2};margin:4px 0}.sw{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:5px;vertical-align:-1px}`;
const legend = (items) => `<div class="lg">${items.map(([c, t]) => `<span><span class="sw" style="background:${c}"></span>${t}</span>`).join('')}</div>`;

/** Horizontal stacked bars (meant / wrong / none), 0..100 %. */
function stacked(rows, w = 520) {
  const bh = 22, gap = 12, left = 210, H = rows.length * (bh + gap) + 30, sc = (w - left - 20) / 100;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${H}">`;
  for (const t of [0, 25, 50, 75, 95]) s += `<line x1="${left + t * sc}" y1="0" x2="${left + t * sc}" y2="${H - 24}" stroke="${t === 95 ? '#999' : GRID}" stroke-dasharray="${t === 95 ? '4 3' : ''}"/><text x="${left + t * sc}" y="${H - 8}" font-size="11" fill="${INK2}" text-anchor="middle">${t}${t === 95 ? ' % bar' : ' %'}</text>`;
  rows.forEach((r, i) => {
    const y = i * (bh + gap); let x = left;
    s += `<text x="${left - 8}" y="${y + 15}" font-size="12.5" fill="${INK}" text-anchor="end">${r.label}</text>`;
    for (const [v, c] of [[r.meant, BLUE], [r.wrong, ORANGE], [r.none, '#c9c9c9']]) { if (v > 0) s += `<rect x="${x + 1}" y="${y}" width="${Math.max(0, v * sc - 2)}" height="${bh}" rx="3" fill="${c}"/>`; x += v * sc; }
    s += `<text x="${left + r.meant * sc - 6}" y="${y + 15}" font-size="12" fill="#fff" text-anchor="end">${r.meant > 12 ? Math.round(r.meant) + ' %' : ''}</text>`;
  });
  return s + '</svg>';
}
/** A line chart: series [{name, color, pts:[[x,y]...]}], one y-axis. */
function lines(series, { w = 520, h = 240, xl = '', yl = '', ymin = 0, ymax, xmax, bars = [] } = {}) {
  const L = 48, R = 14, T = 12, B = 34; const X = (x) => L + (x / xmax) * (w - L - R), Y = (y) => T + (1 - (y - ymin) / (ymax - ymin)) * (h - T - B);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">`;
  for (let k = 0; k <= 4; k++) { const v = ymin + (k / 4) * (ymax - ymin); s += `<line x1="${L}" x2="${w - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${GRID}"/><text x="${L - 6}" y="${Y(v) + 4}" font-size="11" fill="${INK2}" text-anchor="end">${+v.toFixed(1)}</text>`; }
  for (let k = 0; k <= 4; k++) { const v = (k / 4) * xmax; s += `<text x="${X(v)}" y="${h - B + 14}" font-size="11" fill="${INK2}" text-anchor="middle">${+v.toFixed(1)}</text>`; }
  for (const b of bars) s += `<line x1="${L}" x2="${w - R}" y1="${Y(b.y)}" y2="${Y(b.y)}" stroke="#999" stroke-dasharray="4 3"/><text x="${w - R}" y="${Y(b.y) - 4}" font-size="11" fill="${INK2}" text-anchor="end">${b.t}</text>`;
  for (const sr of series) s += `<polyline fill="none" stroke="${sr.color}" stroke-width="2" points="${sr.pts.map(([x, y]) => `${X(x).toFixed(1)},${Y(Math.max(ymin, Math.min(ymax, y))).toFixed(1)}`).join(' ')}"/>`;
  s += `<text x="${(L + w - R) / 2}" y="${h - 6}" font-size="12" fill="${INK2}" text-anchor="middle">${xl}</text><text x="12" y="${T + (h - T - B) / 2}" font-size="12" fill="${INK2}" text-anchor="middle" transform="rotate(-90 12 ${T + (h - T - B) / 2})">${yl}</text>`;
  return s + '</svg>';
}
/** Vertical bars with a bar line. */
function vbars(rows, { w = 520, h = 240, yl = '', bar = 3, barT = '' } = {}) {
  const L = 46, B = 54, T = 12; const ymax = Math.max(bar * 1.2, ...rows.map((r) => r.v)) * 1.08; const bw = (w - L - 10) / rows.length;
  const Y = (v) => T + (1 - v / ymax) * (h - T - B);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">`;
  for (let k = 0; k <= 4; k++) { const v = (k / 4) * ymax; s += `<line x1="${L}" x2="${w - 6}" y1="${Y(v)}" y2="${Y(v)}" stroke="${GRID}"/><text x="${L - 6}" y="${Y(v) + 4}" font-size="11" fill="${INK2}" text-anchor="end">${v.toFixed(0)}</text>`; }
  rows.forEach((r, i) => { const x = L + i * bw + 6; s += `<rect x="${x}" y="${Y(r.v)}" width="${bw - 12}" height="${Y(0) - Y(r.v)}" rx="4" fill="${r.v > bar ? ORANGE : BLUE}"/><text x="${x + (bw - 12) / 2}" y="${Y(r.v) - 4}" font-size="11.5" fill="${INK}" text-anchor="middle">${r.v.toFixed(1)}</text><text x="${x + (bw - 12) / 2}" y="${h - B + 16}" font-size="11" fill="${INK2}" text-anchor="middle">${r.label}</text><text x="${x + (bw - 12) / 2}" y="${h - B + 30}" font-size="10.5" fill="${INK2}" text-anchor="middle">${r.sub ?? ''}</text>`; });
  s += `<line x1="${L}" x2="${w - 6}" y1="${Y(bar)}" y2="${Y(bar)}" stroke="#555" stroke-dasharray="5 3"/><text x="${w - 8}" y="${Y(bar) - 4}" font-size="11" fill="${INK2}" text-anchor="end">${barT}</text>`;
  s += `<text x="12" y="${T + (h - T - B) / 2}" font-size="12" fill="${INK2}" text-anchor="middle" transform="rotate(-90 12 ${T + (h - T - B) / 2})">${yl}</text>`;
  return s + '</svg>';
}

const pages = [];
// ── A. touch: the dribble stick
{
  const tf = J('head/touch-flick.json'); const td = J('out/touch3/touch-deck.json') ?? J('out/touch2/touch-deck.json') ?? J('out/touch/touch-deck.json');
  const deckShot = ['touch3', 'touch2', 'touch'].map((d) => path.join(SD, 'out', d, 'deck-390x844.jpg')).find((f) => fs.existsSync(f));
  const pick = (kind, land, fl) => tf.flicks.find((r) => r.kind === kind && r.LAND === land && r.FLICK === fl);
  const rows = [6, 12, 18].flatMap((l) => [['fixed', `today: thumb lands ±${l / 6}mm`], ['float', `floating: ±${l / 6}mm`]].map(([k, t]) => { const r = pick(k, l, 45); return { label: t, meant: r.meantMove, wrong: r.wrongMove, none: r.noMove }; }));
  const up = td?.find((r) => r.view === '390x844');
  const ann = up ? up.controls.filter((c) => c.live && /SHOOT|BLOCK|CHARGE|TURBO|DRIBBLE|MOVE zone/.test(c.id)).map((c) => `<div style="position:absolute;left:${c.x * 0.62}px;top:${c.y * 0.62}px;width:${c.w * 0.62}px;height:${c.h * 0.62}px;border:2px solid ${c.id.startsWith('DRIBBLE') ? ORANGE : '#ffffffaa'};border-radius:${c.id.startsWith('MOVE') ? 8 : 999}px"></div>`).join('') : '';
  pages.push(['touch-dribble-stick', `<h1>Touch: on today's fixed dribble stick about 4 flicks in 10 miss</h1><p class="s">1v1, phone upright (390×844). Left: the real touch deck. The right thumb holds TURBO, SHOOT and the fixed DRIBBLE stick (orange). Right: a 7.4 mm thumb flick through the real stick reader, 8 directions × 1 000 flicks a row.</p>
  <div class="row"><figure style="position:relative;width:242px"><img src="${img(deckShot)}" style="width:242px;display:block">${ann}<figcaption>DRIBBLE: a fixed 15.8 mm circle. A thumb landing 40 px off its centre already sends 0.83, a push past half. TURBO → SHOOT 11 mm, TURBO → DRIBBLE 28 mm: one thumb.</figcaption></figure>
  <figure>${legend([[BLUE, 'the move meant'], [ORANGE, 'a different move'], ['#c9c9c9', 'no move']])}${stacked(rows, 600)}<figcaption>Today's fixed stick: 83 / 58 / 41 % of flicks throw the move meant when the thumb lands within ±1 / ±2 / ±3 mm (one standard deviation) of the centre. A floating dribble zone (centre under the thumb, like today's move stick): 93–94 % whatever the landing (the rest is the ±12° aim against 45° sectors). Bar ≥ 95 %. assumption: the thumb model (scripts/probes/console-1v1/touch-flick.mts).</figcaption></figure></div>`]);
}
// ── B. "right backs away"
{
  const txt = fs.readFileSync(path.join(SD, 'head/retreat-cone.txt'), 'utf8').split('\n').filter((l) => /m\/s/.test(l)).map((l) => { const m = l.match(/^\s*(\d+)°\s+(-?\d+)°\s+([\d.]+) m\/s/); return m ? { b: +m[1], v: +m[3] } : null; }).filter(Boolean);
  const cx = 220, cy = 175, R0 = 40, R1 = 150;
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="360"><rect x="${cx - 22}" y="${cy - 40}" width="44" height="80" rx="8" fill="none" stroke="${INK2}"/><text x="${cx}" y="${cy + 4}" font-size="11" fill="${INK2}" text-anchor="middle">screen</text>`;
  for (const { b, v } of txt) { const a0 = (b - 7.5 - 90) * Math.PI / 180, a1 = (b + 7.5 - 90) * Math.PI / 180; const r = R0 + (v / 6.4) * (R1 - R0); const c = v < 3.5 ? ORANGE : BLUE;
    svg += `<path d="M ${cx + R0 * Math.cos(a0)} ${cy + R0 * Math.sin(a0)} L ${cx + r * Math.cos(a0)} ${cy + r * Math.sin(a0)} A ${r} ${r} 0 0 1 ${cx + r * Math.cos(a1)} ${cy + r * Math.sin(a1)} L ${cx + R0 * Math.cos(a1)} ${cy + R0 * Math.sin(a1)} A ${R0} ${R0} 0 0 0 ${cx + R0 * Math.cos(a0)} ${cy + R0 * Math.sin(a0)} Z" fill="${c}" stroke="#fff" stroke-width="2"/>`; }
  svg += `<text x="${cx}" y="14" font-size="12" fill="${INK2}" text-anchor="middle">stick up</text><text x="${cx + R1 + 8}" y="${cy + 4}" font-size="12" fill="${INK2}">right</text><text x="${cx - R1 - 8}" y="${cy + 4}" font-size="12" fill="${INK2}" text-anchor="end">left</text><text x="${cx}" y="${cy + R1 + 22}" font-size="12" fill="${INK2}" text-anchor="middle">down</text></svg>`;
  const runOf = (file, test) => { const r = J(file); const t = r?.mf?.tests?.find((x) => x.name === test); if (!t) return null; const pts = []; for (let i = 1; i < t.rows.length; i++) { const a = t.rows[i - 1], b = t.rows[i]; pts.push([(i) / 60, Math.hypot(b[1] - a[1], b[2] - a[2]) * 60]); } return pts; };
  const right = runOf('out/r1/ext-onevone-pro-s7-port1.json', 'sprint'), left = runOf('out/r3/ext-onevone-pro-s7-port2.json', 'sprintL');
  const ser = [right && { name: 'right', color: ORANGE, pts: right }, left && { name: 'left', color: BLUE, pts: left }].filter(Boolean);
  pages.push(['stick-right-retreats', `<h1>"Right" backs away: from the check, a push right with TURBO retreats at 3 m/s; left sprints at 6.4</h1><p class="s">1v1, the high sideline view (swung 32°). The handler faces the rim at the check; the retreat rule holds his facing and caps him at 0.7 of a jog whenever the stick is more than 120° from that facing. On the swung view that cone covers screen-right.</p>
  <div class="row"><figure>${legend([[BLUE, 'turns and runs (6.39 m/s)'], [ORANGE, 'locked retreat (3.04 m/s, facing held)']])}${svg}<figcaption>Each wedge: a stick direction held with TURBO for 1 s from the check; its length is the speed. Headless, the real controller (scripts/probes/console-1v1/retreat-cone.mts).</figcaption></figure>
  <figure>${legend([[ORANGE, 'stick right + TURBO'], [BLUE, 'stick left + TURBO']])}${lines(ser, { w: 560, h: 260, xmax: 1.8, ymax: 7, xl: 'seconds (the stick let go at 1.0 s)', yl: 'speed, m/s' })}<figcaption>The same, in the real 1v1 on the rig (upright phone shape, seed 7): the right push never turns him and never sprints.</figcaption></figure></div>`]);
}
// ── C. the camera on an upright phone
{
  const cam = J('out/r2/ext-onevone-pro-s7-cam7.json'); const R = (cam?.camRows ?? []).slice(0, 70);
  const yaw0 = R.length ? Math.atan2(R[0][4], R[0][6]) : 0; let prev = yaw0, acc = 0; const yawPts = [], xPts = [];
  R.forEach((r, i) => { const y = Math.atan2(r[4], r[6]); let d = y - prev; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; acc += d; prev = y; yawPts.push([i, acc * 180 / Math.PI]); xPts.push([i, r[12]]); });
  const shotsDir = path.join(SD, 'out/r4pic/shots'); const all = fs.existsSync(shotsDir) ? fs.readdirSync(shotsDir).filter((f) => /every-f/.test(f)).sort() : [];
  const shots = (process.env.PIC_FRAMES ?? '00128,00428,00548,00248').split(',').map((n) => `onevone-every-f${n}.jpg`).filter((f) => all.includes(f));   // live play (f188 was a replay)
  pages.push(['camera-upright', `<h1>The camera on an upright phone: a small athlete, and a whip at the start</h1><p class="s">1v1 natural play on the rig (seed 7). The high view never turns in play (0 °/s) and does not shiver (a fixed point wobbles ≤ 1.3 px), but the athlete is 8–9 % of the screen's height (bar ≥ 12 %), and the game opens with a one-frame snap.</p>
  <div class="row">${shots.map((f) => `<figure><img src="${img(path.join(shotsDir, f))}" style="height:420px"><figcaption>frame ${f.match(/f0*(\d+)/)[1]}${f.includes('00248') ? ': the replay, for scale' : ': live play'}</figcaption></figure>`).join('')}</div>
  <div class="row" style="margin-top:12px"><figure>${legend([[BLUE, 'camera turn since frame 0 (°)']])}${lines([{ color: BLUE, pts: yawPts }], { w: 470, h: 220, xmax: 70, ymin: -10, ymax: 120, xl: 'game frame (1/60 s)', yl: 'degrees' })}<figcaption>The intro's hand-over: an eased turn, then 36° in ONE frame at frame 30 (2 164 °/s).</figcaption></figure>
  <figure>${legend([[ORANGE, 'the hero across the screen (−1 left edge … +1 right edge)']])}${lines([{ color: ORANGE, pts: xPts }], { w: 470, h: 220, xmax: 70, ymin: -1, ymax: 3.2, xl: 'game frame', yl: 'screen x', bars: [{ y: 1, t: 'right edge' }] })}<figcaption>…while the hero is off the right edge for 20 frames before the snap brings him to the centre.</figcaption></figure></div>`]);
}
// ── D. feet
{
  // head/slide-by-gait.json: [{label, sub, v}] — the slide p90 per gait, copied from move-feel/analyze.mjs's per-state table and slide-bench
  const rows = JSON.parse(fs.readFileSync(path.join(SD, 'head/slide-by-gait.json'), 'utf8'));
  pages.push(['feet-slide', `<h1>Feet: planted-foot slide per frame, by gait and by defensive slide</h1><p class="s">Hero, 1v1 release. Bar 3 cm a frame (the repo's M1). Forward running meets it; sideways, backwards and the defence do not (no side-step, plant or stepping-defence clips yet).</p>
  ${vbars(rows, { w: 1000, h: 300, yl: 'slide p90, cm a frame', bar: 3, barT: 'bar 3 cm' })}<p class="s">Source: the rig's locomotion tests in the real 1v1, by animation state (move-feel/feel-ext, upright phone shape, seed 7, the rival stood off); the defence bars are the stick thrown left and right on defence. One deterministic run each.</p>`]);
}

const { chromium } = require('playwright-core');
const exe = ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find((p) => fs.existsSync(p));
const b = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
const pg = await (await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })).newPage();
for (const [name, body] of pages) { await pg.setContent(`<!doctype html><meta charset="utf-8"><style>${css}</style>${body}`); await pg.waitForTimeout(150); const f = path.join(OUT, `${name}.jpg`); await pg.screenshot({ path: f, type: 'jpeg', quality: 84, fullPage: true }); console.log('wrote', f); }
await b.close();
