// THE STORY'S CHANGED GROUND, in a real browser (lane/world-change, world.changeStory): the real /play/adventure page with no chapter
// running, the party on World 1's field or arena, a foe behind a wall. Stills with the counts beside them, about a minute a tier.
//   npx tsx scripts/probes/world-change/story-film.mts <outDir> [--size=phone|desk] [--port=4021] [--on=1]
// The page's own chapter is held back in the page (runner.running reads false); nothing is saved. The bundle is made once a folder.
import { chromium } from 'playwright-core';
import { createRequire } from 'node:module';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), OUT = path.resolve(process.argv[2] ?? '/tmp/world-change-story'), SITE = path.join(OUT, 'site');
const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const SIZE = arg('size', 'phone'), PORT = Number(arg('port', '4021')), ON = Number(arg('on', '1'));
if (!fs.existsSync(path.join(SITE, 'story.js'))) {
  fs.mkdirSync(path.join(SITE, 'play/adventure'), { recursive: true });
  await createRequire(path.join(APP, 'package.json'))('esbuild').build({
    absWorkingDir: APP, entryPoints: [path.join(APP, 'scripts/probes/improve-world/story-entry.tsx')], bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020',
    tsconfig: path.join(APP, 'tsconfig.json'), jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, banner: { js: 'window.process=window.process||{env:{NODE_ENV:"production"}};' },
    loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(SITE, 'story.js'),
  });
  execFileSync(path.join(APP, 'node_modules/.bin/tailwindcss'), ['-c', path.join(APP, 'tailwind.config.ts'), '-i', path.join(APP, 'app/globals.css'), '-o', path.join(SITE, 'story.css')], { cwd: APP, stdio: 'ignore' });
  fs.writeFileSync(path.join(SITE, 'play/adventure/index.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/story.css"><style>html,body,#root{margin:0;height:100%}</style></head><body><div id="root"></div><script src="/story.js"></script></body></html>');
}
const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
process.on('exit', () => { try { server.kill(); } catch { /* gone */ } });
for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/`)).status < 500) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

const VIEW = SIZE === 'phone' ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 960, height: 540 } };
const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ ...VIEW, deviceScaleFactor: 1 })).newPage(), errs: string[] = [], rows: unknown[] = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 300)));
await page.goto(`http://127.0.0.1:${PORT}/play/adventure/index.html?beat=b05-rail&perf=off&feel=${encodeURIComponent(JSON.stringify({ 'world.changeStory': ON }))}`);
const pick = await page.waitForSelector('[data-testid="adventure-partner-picker"], [data-testid="adventure-start"]', { timeout: 60000 }).then((h) => h.getAttribute('data-testid'));
if (pick === 'adventure-partner-picker') { await page.locator('[data-testid^="partner-species-"]').first().click(); await page.getByTestId('adventure-partner-confirm').click(); }
await page.waitForSelector('[data-testid="adventure-start"]:not([disabled])', { timeout: 120000 }); await page.getByTestId('adventure-start').click();
const A = 'window.__FEL_DEV__.scene.metadata.adventure';
for (let k = 0; k < 30; k++) { if (await page.evaluate(`(() => { const a = ${A}; if (!a) return false; if (a.session.paused) a.session.runner.skipScene(); return !a.session.paused; })()`)) break; await page.waitForTimeout(300); }
// no chapter running; the four spells in hand; the player driven by `__in`; draws counted
await page.evaluate(`(() => { const a = ${A}, h = a.host, s = window.__FEL_DEV__.scene; Object.defineProperty(a.session.runner, 'running', { get: () => false });
  const SP = ['bolt.earth', 'bolt.fire', 'bolt.light', 'bolt.ice']; h.loadout.known.length = 0; h.loadout.known.push(...SP); for (let i = 0; i < 4; i++) h.loadout.equipped[i] = SP[i];
  window.__in = {}; h.setInputSource(h.playerId, (i) => { i.move.x = 0; i.move.y = window.__in.y || 0; i.camYaw = window.__in.yaw || 0; if (window.__in.slot != null) { i.magic = true; i.magicSlot = window.__in.slot; window.__in.slot = null; } h.player.stats.energy.cur = h.player.stats.energy.max; h.player.stats.hp.cur = h.player.stats.hp.max; });
  const r = s.render.bind(s); s.render = (...q) => { const c = s.getEngine()._drawCalls, n = c.current; r(...q); window.__dc = c.current - n; }; })()`);
const wait = async (sec: number) => { const t = await page.evaluate(`${A}.host.tSec`) as number; await page.waitForFunction(`${A}.host.tSec >= ${t + sec}`, null, { timeout: 40000 }); };
const put = (x: number, z: number) => page.evaluate(`(() => { const h = ${A}.host; for (const a of [h.player, h.partnerActor]) if (a) { a.pos.x = ${x} + (a === h.player ? 0 : 2.5); a.pos.z = ${z} - (a === h.player ? 0 : 1.5); a.pos.y = 0; a.vel.x = a.vel.y = a.vel.z = 0; a.facingYaw = 0; } })()`);
const shot = async (name: string) => {
  rows.push(await page.evaluate(`(() => { const s = window.__FEL_DEV__.scene, a = ${A}, c = s.metadata.felStoryChange, k = s.metadata.felMagicFx, f = [...a.host.world.actors.values()].filter((q) => q.kind === 'monster'), p = a.host.player.pos; return { name: '${name}', draws: window.__dc, meshes: s.getActiveMeshes().length, mine: c ? c.stats() : null, stamps: c ? c.field.list.map((q) => q.k) : null, pen: k ? k.pen.counts : null, foeM: f.map((q) => +Math.hypot(q.pos.x - p.x, q.pos.z - p.z).toFixed(1)), player: [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)] }; })()`));
  await page.screenshot({ path: path.join(OUT, `${SIZE}-${ON ? 'on' : 'off'}-${name}.jpg`), type: 'jpeg', quality: 78 }); console.log(JSON.stringify(rows[rows.length - 1]));
};
const cast = (slot: number) => page.evaluate(`window.__in.slot = ${slot}`);
await put(9, -275); await wait(1.2); await shot('1-field');
await cast(1); await wait(1.4); await shot('2-fire'); await cast(2); await wait(1.8); await shot('3-light'); await cast(0); await wait(1.3); await shot('4-wall');
await put(6, -160); await wait(1.2); await cast(0); await wait(1);
await shot('5-arena-wall'); await page.evaluate(`window.__in.y = 0.9`); await cast(0); await wait(1.2); await shot('6-ramp'); await page.evaluate(`window.__in.y = 0`); await wait(0.4); await cast(3); await wait(1.2); await shot('7-frost');
fs.writeFileSync(path.join(OUT, `${SIZE}-${ON ? 'on' : 'off'}.json`), JSON.stringify({ rows, errs }, null, 1)); console.log('errors', errs);
await browser.close(); process.exit(0);
