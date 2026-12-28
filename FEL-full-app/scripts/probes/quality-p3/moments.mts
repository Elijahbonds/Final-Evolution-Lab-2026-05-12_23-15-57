// QUALITY-P3, moment text (owner 2026-12-28): a mode's big line, pictured IN THE REAL GAME at 390 x 844. For each scene: start it,
// play a few seconds, hold the frame (stop the render loop, so the mode cannot clear or replace the line), then put each line on
// the mode's own HUD through the game's dev handle (__FEL_DEV__.hud, published on this loopback rig by `?hooks=1`) and shoot it.
// So the court, the HUD around the line and the host's own slot are real; the LINE is placed, not earned (said on every sheet).
// A reading (the drawn colour, whether it has a plate, its box) is written beside each picture.
//   npx tsx scripts/probes/quality-p3/moments.mts <outDir> --site=<tag> --tag=<tag> --only=onevone,dunk [--port=3651] [--play=6]
// The site is one states.mts built (`states.mts <outDir> --tag=<tag> --build-only`).
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const OUT = path.resolve(process.argv[2] ?? '/tmp/quality-p3');
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const TAG = arg('tag') ?? 'after';
const SITE = path.join(OUT, `site-${arg('site') ?? TAG}`);
const PORT = Number(arg('port') ?? 3651);
const PLAY = Number(arg('play') ?? 12);
const SHOTS = path.join(OUT, 'moments'); fs.mkdirSync(SHOTS, { recursive: true });

/** scene → the HUD key and the lines to place: SAMPLE lines, one or two per kind. Most are lines the mode says (lib/babylon/modes);
 *  some are another mode's line of the same shape, placed to show the colour (a sheet shows the rule's colour, not that mode's script). */
export const MOMENTS: Record<string, { key?: string; lines: string[] }> = {
  onevone: { lines: ['POSTERIZED — AND ONE!', 'SWISH +3', 'GREEN!'] },
  threevthree: { lines: ['ALLEY-OOP!', 'SWISH +3', 'GREEN!'] },
  threepoint: { lines: ['MISS', 'MONEY BALL +2', 'SWISH — PERFECT!'] },
  dunk: { lines: ['WINDMILL DUNK!', 'FIFTY! · OVERDRIVE'] },
  dunkduel: { lines: ['PASS TO PLAYER 2', 'DEAD HEAT!'] },
  duel: { lines: ['GUARD BREAK!', 'PERFECT PARRY!'] },
  'karate-vs': { lines: ['GUARD BREAK!', 'PERFECT PARRY!'] },
  mixedcombat: { lines: ['GUARD BREAK!', 'PERFECT DODGE'] },
  showdown: { lines: ['SHOWDOWN — BEST OF 3', 'PERFECT PARRY!'] },
  karate: { lines: ['WAVE 2', 'WAVE 2 CLEAR · 9 DOWN'] },
  football: { lines: ['TOUCHDOWN!', '1ST & 10'] },
  velocitykart: { lines: ['WRONG WAY', 'FINAL LAP'] },
  aeroaces: { lines: ['LOW AND FAST', 'RING +250'] },
  sprint: { lines: ['SET…', 'NEW BEST'] },
  freerun: { lines: ['OUT OF TIME · 3200', 'WALL RUN +150'] },
  skateboard: { lines: ['BAILED', 'HUGE! +1,200', 'SAVED IT!'] },
  snowboard: { lines: ['ROCK! -50', 'CLEARED THE YETI +300', 'GATE ✓ · 3 IN A ROW'] },
  surf: { lines: ['IN THE BARREL', 'BARRELED! +500'] },
  carnival: { lines: ['HIT!', 'MISS — TOO SHORT', '12 · MIX +3'] },
  whosceneit: { lines: ['P1 CORRECT +100', 'P1 OUT — P2 can steal'] },
  brainbrawl: { lines: ['REVIEW ROUND', 'NEW BEST · 4200'] },
  bigair: { lines: ['BACKFLIP', 'STOMPED · PERFECT'] },
  baseball: { lines: ['CRUSHED!', 'STRIKE!'] },
  derby: { lines: ['CRUSHED!', 'RING! +250'] },
  tennis: { lines: ['CLEAN RETURN!', 'OUT!'] },
  volleyball: { lines: ['CLEAN RETURN!', 'OUT!'] },
  golf: { lines: ['RING! +250', 'OUT OF BOUNDS — penalty stroke (3)'] },
  soccer: { lines: ['GOAL!', 'SAVED!'] },
};
const ONLY = (arg('only') ?? Object.keys(MOMENTS).join(',')).split(',').filter(Boolean);

const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
const stop = () => { try { server.kill(); } catch { /* gone */ } };
process.on('exit', stop);
const base = `http://127.0.0.1:${PORT}/index.html`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(base)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

const READ = `(() => {
  const host = document.querySelector('canvas')?.parentElement ?? document.body;
  const line = window.__LINE;
  const hits = [];
  const w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { if ((n.nodeValue || '').trim() !== line) continue; const el = n.parentElement; const s = getComputedStyle(el); const r = el.getBoundingClientRect();
    if (r.width < 2 || s.display === 'none' || s.visibility === 'hidden') continue;
    let bg = 'none'; for (let p = el; p && p !== host; p = p.parentElement) { const b = getComputedStyle(p).backgroundColor; if (b && b !== 'rgba(0, 0, 0, 0)') { bg = b; break; } }
    hits.push({ call: el.getAttribute('data-hud-call'), color: s.color, plate: bg, px: Math.round(parseFloat(s.fontSize) * 10) / 10, box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] }); }
  return hits;
})()`;

const outFile = path.join(OUT, `moments-${TAG}.json`);
const results: Record<string, unknown> = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {};
const launch = () => chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let browser = await launch();
for (const scene of ONLY) {
  const cfg = MOMENTS[scene]; if (!cfg) { console.log(scene, 'not listed'); continue; }
  let timer: NodeJS.Timeout | undefined;
  const hung = await Promise.race([(async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const t0 = Date.now();
    try {
      await page.goto(`${base}#${scene}?hooks=1`, { waitUntil: 'load', timeout: 90000 });
      await page.waitForFunction(() => !!document.body.dataset.a11yReady || !!document.body.dataset.a11yError, null, { timeout: 90000 });
      const start = page.getByText(/tap to start/i).first();
      const started = await start.waitFor({ state: 'visible', timeout: 150000 }).then(() => true).catch(() => false);
      if (!started) { results[scene] = { error: 'no start card within 150 s' }; console.log(scene, 'NO START'); await ctx.close(); return false; }
      await page.waitForTimeout(600);
      { const bb = await start.boundingBox(); if (bb) await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); }
      // into play: the splash's phase goes (or reads playing)
      for (let t = 0; t < 40; t++) { const p = await page.evaluate(() => document.querySelector('[data-splash-phase]')?.getAttribute('data-splash-phase') ?? null); if (!p || p === 'playing') break; await page.waitForTimeout(1000); }
      let handle = false;
      for (let t = 0; t < 10 && !handle; t++) { handle = await page.evaluate(() => { const d = (window as any).__FEL_DEV__; return !!(d?.hud && d?.scene); }); if (!handle) await page.waitForTimeout(500); }
      if (!handle) {
        // no dev handle on this scene: wait for a line the mode says by itself, and shoot that one (an EARNED moment)
        let seen: string | null = null;
        for (let t = 0; t < 150 && !seen; t++) { seen = await page.evaluate(() => { const el = document.querySelector('[data-hud-call]'); return el && (el as HTMLElement).offsetWidth > 2 ? (el.textContent ?? '').trim() : null; }); if (!seen) await page.waitForTimeout(300); }
        if (!seen) { results[scene] = { error: 'no dev handle, and the mode said no line in 45 s of play' }; console.log(scene, 'NO HANDLE, NO LINE'); await ctx.close(); return false; }
        await page.evaluate((v) => { (window as any).__LINE = v; }, seen);
        await page.waitForTimeout(350);
        const file = `${TAG}-${scene}-0.jpg`;
        const read = await page.evaluate(READ);
        await page.screenshot({ path: path.join(SHOTS, file), type: 'jpeg', quality: 88, timeout: 120000 });
        results[scene] = { earned: true, rows: [{ line: seen, file, read }] }; fs.writeFileSync(outFile, JSON.stringify(results, null, 1));
        console.log(scene, 'ok (earned)', Math.round((Date.now() - t0) / 1000) + 's', seen, JSON.stringify(read[0] ?? 'gone before the reading'));
        await ctx.close(); return false;
      }
      await page.waitForTimeout(PLAY * 1000);
      await page.evaluate(() => { (window as any).__FEL_DEV__.scene.getEngine().stopRenderLoop(); });
      const rows: unknown[] = [];
      for (let i = 0; i < cfg.lines.length; i++) {
        const line = cfg.lines[i];
        await page.evaluate(([k, v]) => { (window as any).__LINE = v; (window as any).__FEL_DEV__.hud({ [k]: '' }); }, [cfg.key ?? 'banner', line]);
        await page.waitForTimeout(250);
        await page.evaluate(([k, v]) => { (window as any).__FEL_DEV__.hud({ [k]: v }); }, [cfg.key ?? 'banner', line]);
        await page.waitForTimeout(900);
        const read = await page.evaluate(READ);
        const file = `${TAG}-${scene}-${i}.jpg`;
        await page.screenshot({ path: path.join(SHOTS, file), type: 'jpeg', quality: 88, timeout: 120000 });
        rows.push({ line, file, read });
      }
      results[scene] = { rows }; fs.writeFileSync(outFile, JSON.stringify(results, null, 1));
      console.log(scene, 'ok', Math.round((Date.now() - t0) / 1000) + 's', JSON.stringify(rows.map((r: any) => [r.line, r.read[0]?.color ?? 'NOT DRAWN', r.read[0]?.plate ?? ''])));
    } catch (e) { results[scene] = { error: String(e).slice(0, 200) }; console.log(scene, 'FAILED', String(e).slice(0, 160)); }
    fs.writeFileSync(outFile, JSON.stringify(results, null, 1));
    await ctx.close().catch(() => {});
    return false;
  })(), new Promise<boolean>((res) => { timer = setTimeout(() => res(true), 420000); })]);
  clearTimeout(timer);
  if (hung) { results[scene] = { error: 'no answer in 420 s' }; fs.writeFileSync(outFile, JSON.stringify(results, null, 1)); console.log(scene, 'HUNG: new browser'); try { browser.process()?.kill('SIGKILL'); } catch { /* gone */ } browser = await launch(); }
}
await browser.close().catch(() => {});
stop();
console.log('done');
process.exit(0);
