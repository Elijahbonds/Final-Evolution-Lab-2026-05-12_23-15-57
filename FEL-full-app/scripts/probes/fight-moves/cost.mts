// FIGHT-MOVES: what a fight costs a phone. The yard on the phone profile (390x844, touch, CPU 4 times slower), the scripted fighter, on the frame clock: main-thread
// time a drawn frame (script and layout, not the software GPU), sides taken in turns so the machine's drift falls on both.
//   SITE= [PORT=] [ROUNDS=4] SIDES='off={};on={...}' npx tsx scripts/probes/fight-moves/cost.mts      SITE_off=<dir> gives one side its own bundle
import { chromium, devices } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';
const HERE = path.dirname(fileURLToPath(import.meta.url)), E = process.env, sides = E.SIDES!.split(';').map((s) => { const i = s.indexOf('='); return [s.slice(0, i), s.slice(i + 1)] as const; });
let port = Number(E.PORT ?? 4005); const portOf: Record<string, number> = {}, kids = sides.map(([n]) => { portOf[n] = port++; return spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), E[`SITE_${n}`] ?? E.SITE!, String(portOf[n])], { stdio: 'ignore' }); });
process.on('exit', () => kids.forEach((k) => k.kill())); await new Promise((r) => setTimeout(r, 800));
const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const got: Record<string, number[]> = {}, N = Number(E.FRAMES ?? 360);
for (let r = 0; r < Number(E.ROUNDS ?? 4); r++) for (const [name, feel] of r % 2 ? [...sides].reverse() : sides) {
  const say = (x: string) => { if (E.SAY) console.log(new Date().toISOString().slice(14, 19), x); }; const ctx = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }), page = await ctx.newPage(); await page.addInitScript('window.__name = (f) => f');
  await page.goto(`http://127.0.0.1:${portOf[name]}/play/adventure/index.html?mode=adventure&face=yard&at=camp&perf=off&feel=${encodeURIComponent(feel)}`);
  await page.waitForFunction('window.__phase === "ready" || window.__phase === "playing"', null, { timeout: 90000 });
  for (let k = 0; k < 20 && await page.evaluate('window.__phase') !== 'playing'; k++) { await page.evaluate(`for (const pressed of [true, false]) window.__bus.emit({ t: 'button', btn: 'START', pressed })`); await new Promise((x) => setTimeout(x, 400)); }
  say('playing'); await page.evaluate('window.__VC_CFG = { startPaused: false, seed: 7 }'); await page.evaluate(fs.readFileSync(path.join(HERE, '../_vclock-page.js'), 'utf8')); await page.evaluate(fs.readFileSync(path.join(HERE, 'page.js'), 'utf8'));
  await page.evaluate(`window.__FEL_DEV__.scene.metadata.adventure.host.player.warp = { x: -1, y: 0, z: 152 }; window.__FM.Ray = null; window.__fm.run({ frames: 90, views: [] }); window.__fm.pins = [window.__fm.bot]`);
  const done = () => page.waitForFunction('window.__fm.done', null, { timeout: 200000, polling: 250 }); await done();
  say('warm'); const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await cdp.send('Performance.enable');
  const read = async () => { const m = (await cdp.send('Performance.getMetrics')).metrics, v = (k: string) => m.find((x) => x.name === k)!.value; return v('ScriptDuration') + v('LayoutDuration') + v('RecalcStyleDuration'); };
  const a = await read(); await page.evaluate(`window.__fm.run({ frames: ${N}, views: [] }); window.__fm.pins = [window.__fm.bot]`); await done(); const b = await read(), n = await page.evaluate('window.__fm.rows.length') as number;
  (got[name] ??= []).push(((b - a) / n) * 1000); console.log(name, 'round', r, (((b - a) / n) * 1000).toFixed(2), 'ms a frame over', n); await ctx.close();
}
const mid = (v: number[]) => { const s = [...v].sort((x, y) => x - y); return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2; }, base = mid(got[sides[0][0]]);
for (const [n] of sides) console.log(`${n}: ${mid(got[n]).toFixed(2)} ms a frame (${((mid(got[n]) / base - 1) * 100).toFixed(1)} %)`);
await browser.close(); process.exit(0);
