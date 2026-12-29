// QUALITY-P3 (2026-12-26): every mode's in-game STATES, pictured and read — the start card, the first seconds (countdown / tip-off),
// play with its HUD, and the pause — at three sizes, on the visual-pass rig (the real loaders, GameShell, HUD and TouchOverlay; every
// stylesheet app/layout.tsx loads, app/game-surface.css included, re-read on each run).
//   npx tsx scripts/probes/quality-p3/states.mts <outDir> --only=onevone,dunk --sizes=phone,side,desk [--play=28] [--tag=before]
//        [--feel=ui.inGameKit:1] [--port=3641] [--states=card,early,play,pause]
// Writes <outDir>/shots/<tag>-<size>-<scene>-<state>.jpg and <outDir>/read-<tag>.json (per picture: every HUD text's face, size,
// colour and box; every button's box; the frame). A reading points at a picture; it is never a finding by itself.
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRig } from '../../a11y/rig.mts';
import { SIZES, type SizeId } from '../visual-pass/lib.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const OUT = path.resolve(process.argv[2] ?? '/tmp/quality-p3');
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const PORT = Number(arg('port') ?? 3641);
const ONLY = (arg('only') ?? '').split(',').filter(Boolean);   // a fixture scene may carry its own query: kit?show=pause&mode=dunk
const SZ = ((arg('sizes') ?? 'phone,side,desk').split(',')) as SizeId[];
const PLAY = Number(arg('play') ?? 28);
const FEEL = arg('feel') ?? '';
const TAG = arg('tag') ?? 'before';
const STATES = (arg('states') ?? 'card,early,play,pause').split(',');
const STATIC = process.argv.includes('--static');   // a fixture scene: one picture, no tap
const SITE = path.join(OUT, `site-${arg('site') ?? TAG}`);
const SHOTS = path.join(OUT, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const READ = `(() => {
  const vw = innerWidth, vh = innerHeight;
  const vis = (el) => { const s = getComputedStyle(el); if (s.visibility === 'hidden' || s.display === 'none') return false; let o = 1; for (let p = el; p; p = p.parentElement) o *= Number(getComputedStyle(p).opacity || 1); if (o < 0.08) return false; const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw; };
  const R = (r) => [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
  const canvas = document.querySelector('canvas'); const host = canvas ? canvas.parentElement : document.body;
  const zoomOf = (el) => { let z = 1; for (let p = el; p; p = p.parentElement) { const v = parseFloat(getComputedStyle(p).zoom || '1'); if (v && v !== 1) z *= v; } return z; };
  const where = (el) => el.closest('[data-touch-deck]') ? 'deck' : el.closest('[data-end-screen]') ? 'end' : el.closest('[data-pause-sheet]') ? 'pause' : el.closest('[data-fel-fullbleed]') ? 'card' : el.closest('[data-hud-frame]') ? 'hud' : el.closest('[data-fel-corner]') ? 'corner' : el.closest('[data-capture-ui]') ? 'capture' : el.closest('button.inset-0') ? 'pause' : 'other';
  const texts = []; const seen = new Set();
  const w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { const t = (n.nodeValue || '').trim(); const el = n.parentElement; if (!t || !el || seen.has(el) || !vis(el)) continue; seen.add(el);
    const s = getComputedStyle(el); const rg = document.createRange(); rg.selectNodeContents(el); const rr = rg.getBoundingClientRect(); if (rr.width < 2) continue;
    texts.push({ in: where(el), text: t.slice(0, 44), px: Math.round(parseFloat(s.fontSize) * zoomOf(el) * 10) / 10, face: s.fontFamily.split(',')[0].replace(/["']/g, '').replace(/^__/, '').split('_')[0], weight: s.fontWeight, color: s.color, plate: !!el.closest('[data-hud-plate]'), box: R(rr) }); }
  const buttons = [];
  for (const el of document.querySelectorAll('button, a[href], [role=button]')) { if (!vis(el)) continue; const r = el.getBoundingClientRect(); if (r.width > vw * 0.9 && r.height > vh * 0.9) continue; const s = getComputedStyle(el);
    buttons.push({ in: where(el), label: (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || '').trim().replace(/\\s+/g, ' ').slice(0, 30), box: R(r), radius: s.borderTopLeftRadius, bg: s.backgroundColor, color: s.color, face: s.fontFamily.split(',')[0].replace(/["']/g, '').replace(/^__/, '').split('_')[0] }); }
  const frame = document.querySelector('[data-hud-frame]'); const deck = document.querySelector('[data-touch-deck]');
  const top = frame ? [...frame.children].find((c) => /top-0|top-3|top-4/.test(c.className || '') && vis(c)) : null;
  return { vw, vh, console: !!document.querySelector('[data-fel-console]'), stage: host ? R(host.getBoundingClientRect()) : null, frame: frame ? R(frame.getBoundingClientRect()) : null, topBar: top ? { cls: top.className, box: R(top.getBoundingClientRect()) } : null, deck: deck ? R(deck.getBoundingClientRect()) : null, phase: document.querySelector('[data-splash-phase]')?.getAttribute('data-splash-phase') ?? null, texts, buttons };
})()`;

if (!fs.existsSync(path.join(SITE, 'pages.js')) || process.env.REBUILD === '1') {
  await buildRig(SITE, { entry: path.join(HERE, 'entry.tsx'), fontBase: '/__fonts', external: ['@mediapipe/tasks-vision'], nodeEnv: 'production' });
  fs.mkdirSync(path.join(SITE, '__fonts'), { recursive: true });
  for (const f of fs.readdirSync(path.join(APP, 'app/fonts'))) fs.copyFileSync(path.join(APP, 'app/fonts', f), path.join(SITE, '__fonts', f));
  console.log('built', (fs.statSync(path.join(SITE, 'pages.js')).size / 1e6).toFixed(1), 'MB');
}
// KEEP_CSS=1: a frozen 'before' site keeps the stylesheet it was built with
if (process.env.KEEP_CSS !== '1') { const html = path.join(SITE, 'index.html'); const h = fs.readFileSync(html, 'utf8').replace(/<style data-vp-game-surface>[\s\S]*?<\/style>/, ''); fs.writeFileSync(html, h.replace('</head>', () => `<style data-vp-game-surface>${fs.readFileSync(path.join(APP, 'app/game-surface.css'), 'utf8')}</style></head>`)); }
if (process.argv.includes('--build-only')) process.exit(0);

const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
const stop = () => { try { server.kill(); } catch { /* gone */ } };
process.on('exit', stop);
const base = `http://127.0.0.1:${PORT}/index.html`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(base)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

const launch = () => chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let browser = await launch();
/** A scene that hangs (software GL at 1440 x 900 on a loaded box can stop answering) must not stop the queue: after this long the
 *  browser is dropped and a new one started. */
const SCENE_MS = Number(arg('scene-ms') ?? 300000);
/** How long a start card may take to show (the Dunk at 1440 x 900 on software GL needs minutes). */
const START_MS = Number(arg('start-ms') ?? 150000);
const outFile = path.join(OUT, `read-${TAG}.json`);
const results: Record<string, unknown>[] = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : [];
const keep = (size: string, scene: string, state: string, read: unknown, errors: string[]) => {
  const i = results.findIndex((r) => r.size === size && r.scene === scene && r.state === state); const row = { size, scene, state, errors: errors.slice(0, 3), read };
  if (i >= 0) results[i] = row; else results.push(row); fs.writeFileSync(outFile, JSON.stringify(results));
};
for (const size of SZ) {
  let ctx = await browser.newContext(SIZES[size]);
  for (const scene of ONLY) {
   let timer: NodeJS.Timeout | undefined;
   const hung = await Promise.race([(async () => {
    const page = await ctx.newPage();
    // leak accounting for Restart: every AudioContext and WebGL context the page makes, and how many are still alive
    await page.addInitScript(() => {
      const w = window as any; w.__AC = []; w.__GL = [];
      for (const name of ['AudioContext', 'webkitAudioContext']) {
        const Orig = w[name]; if (!Orig) continue;
        w[name] = class extends Orig { constructor(...a: any[]) { super(...a); w.__AC.push(this); } };
      }
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: any[]) {
        const c = (get as any).call(this, type, ...rest);
        if (c && /webgl/.test(type) && !w.__GL.some((g: any) => g.ctx === c)) w.__GL.push({ ctx: c, canvas: this });
        return c;
      } as any;
    });
    const live = () => page.evaluate(() => { const w = window as any; return {
      canvases: document.querySelectorAll('canvas').length,
      glMade: w.__GL.length, glLive: w.__GL.filter((g: any) => !g.ctx.isContextLost() && g.canvas.isConnected).length,
      audioMade: w.__AC.length, audioOpen: w.__AC.filter((a: any) => a.state !== 'closed').length, audioRunning: w.__AC.filter((a: any) => a.state === 'running').length,
      media: [...document.querySelectorAll('audio,video')].filter((m: any) => !m.paused).length,
      phase: document.querySelector('[data-splash-phase]')?.getAttribute('data-splash-phase') ?? null,
      sheet: document.querySelectorAll('[data-hud-sheet]').length, pushed: w.__PUSHED ?? [],
    }; });
    const tapAt = async (sel: string): Promise<boolean> => {
      const bb = await page.locator(sel).first().boundingBox({ timeout: 5000 }).catch(() => null); if (!bb) return false;
      const x = bb.x + bb.width / 2, y = bb.y + bb.height / 2;
      if (SIZES[size].hasTouch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
      return true;
    };
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    const shot = async (state: string) => {
      await page.screenshot({ path: path.join(SHOTS, `${TAG}-${size}-${scene.replace(/[?&=]/g, '_')}-${state}.jpg`), type: 'jpeg', quality: 86, timeout: 240000 });
      keep(size, scene, state, await page.evaluate(READ), errors);
    };
    const t0 = Date.now();
    try {
      await page.goto(`${base}#${scene}${FEEL ? `${scene.includes('?') ? '&' : '?'}feel=${FEEL}` : ''}`, { waitUntil: 'load', timeout: 90000 });
      await page.waitForFunction(() => !!document.body.dataset.a11yReady || !!document.body.dataset.a11yError, null, { timeout: 90000 });
      const err = await page.evaluate(() => document.body.dataset.a11yError ?? null);
      if (err) { keep(size, scene, 'error', String(err).slice(0, 300), errors); console.log(size, scene, 'ERROR', String(err).slice(0, 140)); await page.close(); return false; }
      if (STATIC) { await page.waitForTimeout(2500); await shot('still'); console.log(size, scene, 'still'); await page.close(); return false; }
      const start = page.getByText(/tap to start/i).first();
      await start.waitFor({ state: 'visible', timeout: START_MS }).catch(() => console.log('  no start button', size, scene));
      await page.waitForTimeout(800);
      if (STATES.includes('card')) await shot('card');
      // a press at the button's centre (the card starts on pointer DOWN and unmounts the button, so a locator click waits for a button that is gone)
      { const bb = await start.boundingBox({ timeout: 240000 }); if (bb) { const x = bb.x + bb.width / 2, y = bb.y + bb.height / 2; if (SIZES[size].hasTouch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); } }
      if (STATES.includes('count')) {
        // the countdown, if the mode has one: shot the moment a number is up
        const seen = await page.waitForSelector('[data-hud-countdown], .fel-count', { state: 'visible', timeout: 12000 }).then(() => true).catch(() => false);
        if (seen) await shot('count'); else { keep(size, scene, 'count', 'no countdown shown within 12 s of the start', errors); console.log('  no countdown', size, scene); }
      }
      await page.waitForTimeout(1500);
      if (STATES.includes('early')) await shot('early');
      await page.waitForTimeout(PLAY * 1000);
      if (STATES.includes('play')) await shot('play');
      if (STATES.includes('pause')) {
        await page.keyboard.press('Escape'); await page.waitForTimeout(1800); await shot('pause');
        // the kit's sheet: does Resume resume? (the sheet goes, the HUD's pause button is back)
        const resume = page.locator('[data-pause-action="resume"]').first();
        if (await resume.count()) {
          const bb = await resume.boundingBox();
          if (bb) { if (SIZES[size].hasTouch) await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); else await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); }
          await page.waitForTimeout(1500);
          const gone = (await page.locator('[data-hud-sheet]').count()) === 0;
          keep(size, scene, 'resume', { resumed: gone }, errors); console.log('  resume', size, scene, gone ? 'ok' : 'STILL PAUSED');
        }
      }
      if (STATES.includes('actions')) {
        // RESTART twice (a leak grows with each), then QUIT. Counts before, after one and after two restarts.
        const before = await live();
        const rounds: unknown[] = [];
        for (let n = 1; n <= 2; n++) {
          await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
          const tapped = await tapAt('[data-pause-action="restart"]');
          await page.waitForTimeout(3000);
          if (n === 1) await shot('restart');
          // a restart comes back through LOADING to the start card (most modes) or straight into play: wait for either, start if asked
          const phaseNow = () => page.evaluate(() => document.querySelector('[data-splash-phase]')?.getAttribute('data-splash-phase') ?? null);
          for (let t = 0; t < 90; t++) { const p = await phaseNow(); if (!p || p === 'playing' || p === 'ready') break; await page.waitForTimeout(2000); }
          const again = page.getByText(/tap to start/i).first();
          if (await again.isVisible().catch(() => false)) { const bb = await again.boundingBox(); if (bb) { if (SIZES[size].hasTouch) await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); else await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); } }
          for (let t = 0; t < 30; t++) { const p = await phaseNow(); if (!p || p === 'playing') break; await page.waitForTimeout(2000); }
          await page.waitForTimeout(6000);
          rounds.push({ n, tapped, ...(await live()) });
        }
        await shot('afterrestart');
        await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
        const q = await tapAt('[data-pause-action="quit"]'); await page.waitForTimeout(800);
        const after = await live();
        keep(size, scene, 'actions', { before, rounds, quitTapped: q, pushed: after.pushed }, errors);
        console.log('  actions', size, scene, JSON.stringify({ before, rounds, pushed: after.pushed }));
      }
      console.log(size, scene, 'ok', Math.round((Date.now() - t0) / 1000) + 's', errors.length ? `errors=${errors.length}` : '');
    } catch (e) { keep(size, scene, 'failed', String(e).slice(0, 200), errors); console.log(size, scene, 'FAILED', String(e).slice(0, 160)); }
    await page.close().catch(() => {});
    return false;
   })(), new Promise<boolean>((res) => { timer = setTimeout(() => res(true), SCENE_MS); })]);
   clearTimeout(timer);
   if (hung) {
     keep(size, scene, 'failed', `no answer in ${SCENE_MS / 1000} s`, []); console.log(size, scene, 'HUNG: new browser');
     try { browser.process()?.kill('SIGKILL'); } catch { /* gone */ }
     browser = await launch(); ctx = await browser.newContext(SIZES[size]);
   }
  }
  await ctx.close().catch(() => {});
}
await browser.close().catch(() => {});
stop();
console.log('done');
// a browser that hung mid-scene was replaced, not closed (its close never returns): leave rather than wait on it
process.exit(0);
