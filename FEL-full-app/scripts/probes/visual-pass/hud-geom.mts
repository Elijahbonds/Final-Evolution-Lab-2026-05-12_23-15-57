// VISUAL-PASS-3 (2026-12-26): a game's HUD against its touch controls, MEASURED in the page as well as pictured.
// The same rig as ./screens-static.mts --entry=games (the real loaders, GameShell, HUD and TouchOverlay; app/game-surface.css on the
// page), but each picture comes with a reading of where things are: every control a thumb uses (the deck's buttons, sticks, d-pad and
// tags; the shell's corner buttons; the capture menu) and every HUD piece the host draws (text and meters), and which pairs overlap.
// A round control is read as a circle, so a label in a button's square corner is not a hit.
//   npx tsx scripts/probes/visual-pass/hud-geom.mts <outDir> --only=tennis,football --sizes=phone,side,desk --waits=30,60
//        [--feel=ui.hudSafeZones:1,touch.tagsInside:1] [--tag=on] [--env=production] [--port=3631] [--tap='tap to start']
// Writes <outDir>/<site>/…, <outDir>/shots/<tag>-<size>-<scene>-<w>s.jpg and <outDir>/geom-<tag>.json.
// A reading is a pointer to a picture, never a finding by itself.
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRig } from '../../a11y/rig.mts';
import { SIZES, type SizeId } from './lib.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const OUT = path.resolve(process.argv[2] ?? '/tmp/visual-pass3');
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const PORT = Number(arg('port') ?? 3631);
const ONLY = (arg('only') ?? '').split(',').filter(Boolean);
const SZ = ((arg('sizes') ?? 'phone').split(',')) as SizeId[];
const WAITS = (arg('waits') ?? '30,60').split(',').filter(Boolean).map(Number);
const TAP = arg('tap') ?? 'tap to start';
const FEEL = arg('feel') ?? '';
const ENV = (arg('env') ?? 'development') as 'development' | 'production';
const TAG = arg('tag') ?? (FEEL ? 'on' : 'base');
const SITE = path.join(OUT, `site-games-${ENV}`);
const SHOTS = path.join(OUT, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

export const GEOM = `(() => {
  const vw = innerWidth, vh = innerHeight;
  const vis = (el) => { const s = getComputedStyle(el); if (s.visibility === 'hidden' || s.display === 'none') return false; let o = 1; for (let p = el; p; p = p.parentElement) o *= Number(getComputedStyle(p).opacity || 1); if (o < 0.08) return false; const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw; };
  const R = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; };
  const round = (el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return parseFloat(s.borderTopLeftRadius) >= Math.min(r.width, r.height) / 2 - 1 && Math.abs(r.width - r.height) < 3; };
  const txt = (el) => (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || '').trim().replace(/\\s+/g, ' ').slice(0, 40);
  const canvas = document.querySelector('canvas');
  const host = canvas ? canvas.parentElement : null;
  const deck = document.querySelector('[data-touch-deck]');
  const controls = [], hud = [], tags = [];
  if (deck) {
    for (const el of deck.querySelectorAll('button, [class*="rounded-full"], [class*="touch-none"]')) {
      if (!vis(el)) continue; const s = getComputedStyle(el); const r = el.getBoundingClientRect();
      if (s.pointerEvents === 'none' && el.tagName !== 'BUTTON') { if (!/dashed/.test(el.className) ) continue; }
      if (r.width < 30 || r.height < 30) continue;
      if ([...controls].some((c) => c.el.contains(el) && c.el !== el && c.round)) continue;   // a stick's knob inside its base
      controls.push({ el, kind: 'deck', label: txt(el) || (/dashed/.test(el.className) ? '(empty socket)' : '(pad)'), round: round(el), ...R(el) });
    }
    const w = document.createTreeWalker(deck, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) { const t = (n.nodeValue || '').trim(); const el = n.parentElement; if (!t || !el || !vis(el)) continue; if (el.closest('button') || controls.some((c) => c.el.contains(el))) continue; tags.push({ el, text: t.slice(0, 40), ...R(el) }); }
  }
  for (const sel of ['[data-fel-corner] button, [data-fel-corner] a', '[data-capture-ui] button']) for (const el of document.querySelectorAll(sel)) { if (vis(el)) controls.push({ el, kind: 'shell', label: txt(el) || '(shell)', round: false, ...R(el) }); }
  if (host) {
    const seen = new Set();
    const w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const t = (n.nodeValue || '').trim(); const el = n.parentElement; if (!t || !el || seen.has(el) || !vis(el)) continue; seen.add(el);
      if (deck && deck.contains(el)) continue; if (el.closest('[data-fel-fullbleed], [data-end-screen], [data-capture-ui], [data-fel-corner], style, script')) continue;
      const rg = document.createRange(); rg.selectNodeContents(el); const rr = rg.getBoundingClientRect(); if (rr.width < 2 || rr.height < 2) continue;
      hud.push({ el, text: t.slice(0, 50), x: Math.round(rr.left), y: Math.round(rr.top), w: Math.round(rr.width), h: Math.round(rr.height) });
    }
    for (const el of host.querySelectorAll('[role="meter"], [role="progressbar"], [data-hud-meter], [data-testid*="meter"], [data-testid*="gauge"], [data-timing-bar]')) { if (!vis(el) || (deck && deck.contains(el))) continue; hud.push({ el, text: '<' + (el.getAttribute('data-testid') || el.getAttribute('role') || 'meter') + '>', ...R(el) }); }
  }
  const hit = (a, c) => {
    if (c.round) { const cx = c.x + c.w / 2, cy = c.y + c.h / 2, r = c.w / 2; const nx = Math.max(a.x, Math.min(cx, a.x + a.w)), ny = Math.max(a.y, Math.min(cy, a.y + a.h)); const d = Math.hypot(nx - cx, ny - cy); return d < r - 1 ? Math.round(r - d) : 0; }
    const ox = Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x), oy = Math.min(a.y + a.h, c.y + c.h) - Math.max(a.y, c.y); return ox > 2 && oy > 2 ? Math.round(Math.min(ox, oy)) : 0;
  };
  const overlaps = [];
  for (const p of hud) for (const c of controls) { const d = hit(p, c); if (d) overlaps.push({ what: 'hud-under-control', hud: p.text, control: c.label, kind: c.kind, by: d, at: [p.x, p.y, p.w, p.h] }); }
  for (const t of tags) for (const c of controls) { if (c.kind !== 'deck' || c.el.contains(t.el)) continue; const own = t.el.parentElement && t.el.parentElement.contains(c.el); const d = hit(t, c); if (d && !own) overlaps.push({ what: 'tag-on-control', hud: t.text, control: c.label, kind: c.kind, by: d, at: [t.x, t.y, t.w, t.h] }); }
  // a tag against its OWN button: how far its text reaches into the button's rim (a tag that touches the rim reads as part of it)
  const tagRim = [];
  for (const t of tags) { const own = controls.find((c) => c.kind === 'deck' && t.el.parentElement && t.el.parentElement.contains(c.el) && c.el !== t.el); if (own) { const d = hit(t, own); tagRim.push({ tag: t.text, button: own.label, into: d }); } }
  const strip = (a) => a.map(({ el, ...r }) => r);
  const stage = host ? R(host) : null;
  return { vw, vh, stage, canvas: canvas ? R(canvas) : null, backing: canvas ? [canvas.width, canvas.height] : null, deck: deck ? R(deck) : null, controls: strip(controls), hud: strip(hud), tags: strip(tags), overlaps, tagRim, console: !!document.querySelector('[data-fel-console]') };
})()`;

if (!fs.existsSync(path.join(SITE, 'pages.js')) || process.env.REBUILD === '1') {
  await buildRig(SITE, { entry: path.join(HERE, 'games-entry.tsx'), fontBase: '/__fonts', external: ['@mediapipe/tasks-vision'], nodeEnv: ENV });
  fs.mkdirSync(path.join(SITE, '__fonts'), { recursive: true });
  for (const f of fs.readdirSync(path.join(APP, 'app/fonts'))) fs.copyFileSync(path.join(APP, 'app/fonts', f), path.join(SITE, '__fonts', f));
}
// app/game-surface.css is re-read on every run (not only at build), so a CSS change is pictured without a 40 MB rebuild
{ const html = path.join(SITE, 'index.html'); const h = fs.readFileSync(html, 'utf8').replace(/<style data-vp-game-surface>[\s\S]*?<\/style>/, ''); fs.writeFileSync(html, h.replace('</head>', () => `<style data-vp-game-surface>${fs.readFileSync(path.join(APP, 'app/game-surface.css'), 'utf8')}</style></head>`)); }

const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
const stop = () => { try { server.kill(); } catch { /* gone */ } };
process.on('exit', stop);
const base = `http://127.0.0.1:${PORT}/index.html`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(base)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const outFile = path.join(OUT, `geom-${TAG}.json`);
const results: Record<string, unknown>[] = fs.existsSync(outFile) && process.env.APPEND === '1' ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : [];
for (const size of SZ) {
  const ctx = await browser.newContext(SIZES[size]);
  for (const scene of ONLY) {
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    try {
      await page.goto(`${base}#${scene}${FEEL ? `?feel=${FEEL}` : ''}`, { waitUntil: 'load', timeout: 90000 });
      await page.waitForFunction(() => !!document.body.dataset.a11yReady || !!document.body.dataset.a11yError, null, { timeout: 90000 });
      const err = await page.evaluate(() => document.body.dataset.a11yError ?? null);
      if (err) { results.push({ size, scene, error: String(err).slice(0, 300) }); console.log(size, scene, 'ERROR', String(err).slice(0, 140)); await page.close(); continue; }
      let prev = 0;
      for (const [wi, w] of WAITS.entries()) {
        if (wi === 1 && TAP) { const b = page.getByText(new RegExp(TAP, 'i')).first(); await (SIZES[size].hasTouch ? b.tap({ timeout: 25000, force: true }) : b.click({ timeout: 25000, force: true })).catch((e) => console.log('  tap failed', String(e).slice(0, 80))); }
        await page.waitForTimeout((w - prev) * 1000); prev = w;
        const file = path.join(SHOTS, `${TAG}-${size}-${scene}-${w}s.jpg`);
        await page.screenshot({ path: file, type: 'jpeg', quality: 86, timeout: 240000 });
        const geom = await page.evaluate(GEOM) as { overlaps: { what: string; hud: string; control: string; by: number }[] };
        results.push({ size, scene, at: w, tag: TAG, errors: errors.slice(0, 3), geom });
        console.log(size, scene, `${w}s`, `overlaps=${geom.overlaps.length}`, geom.overlaps.slice(0, 6).map((o) => `${o.hud.slice(0, 18)}|${o.control.slice(0, 10)}:${o.by}`).join('  '));
      }
    } catch (e) { results.push({ size, scene, error: String(e).slice(0, 200) }); console.log(size, scene, 'FAILED', String(e).slice(0, 160)); }
    await page.close().catch(() => {});
    fs.writeFileSync(outFile, JSON.stringify(results, null, 1));
  }
  await ctx.close();
}
await browser.close();
stop();
console.log('done');
