// lane/homes-cities: pictures of the kit and the homes alone (seconds). node scripts/probes/homes-cities/look.mjs <outDir> [name=query@a,b,r,x,y,z ...]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), APP = path.resolve(HERE, '../../..'), require = createRequire(path.join(APP, 'package.json'));
const [out, ...jobs] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const js = (await require('esbuild').build({ absWorkingDir: APP, entryPoints: [path.join(HERE, process.env.ENTRY ?? 'look-entry.mjs')], bundle: true, write: false, format: 'iife', target: 'es2020', tsconfig: path.join(APP, 'tsconfig.json'), define: { 'process.env.NODE_ENV': '"development"' }, banner: { js: 'window.process=window.process||{env:{NODE_ENV:"development"}};' }, logLevel: 'error' })).outputFiles[0].contents;
const srv = http.createServer((q, r) => { const p = q.url.split('?')[0]; if (p === '/a.js') return r.end(js); const f = path.join(APP, 'public', p); if (p !== '/' && fs.existsSync(f) && fs.statSync(f).isFile()) return r.end(fs.readFileSync(f)); r.setHeader('content-type', 'text/html'); r.end('<!doctype html><body style="margin:0"><canvas id="c" style="width:100vw;height:100vh"></canvas><script src="/a.js"></script>'); }).listen(0);
const port = srv.address().port, { chromium } = require('playwright');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
await Promise.all(jobs.map(async (j) => {
  const [name, rest] = [j.slice(0, j.indexOf('=')), j.slice(j.indexOf('=') + 1)], [q, cam] = rest.split('@'), [a = 60, be = 65, r = 26, x = 0, y = 1.5, z = 0] = (cam ?? '').split(',').filter(Boolean).map(Number);
  const page = await b.newPage({ viewport: process.env.TALL ? { width: 390, height: 844 } : { width: 1100, height: 700 } }); page.on('pageerror', (e) => console.log(name, 'ERR', e.message));
  await page.goto(`http://127.0.0.1:${port}/?${q}&a=${a}&b=${be}&r=${r}&x=${x}&y=${y}&z=${z}`); await page.waitForFunction(() => window.__ready, null, { timeout: 40000 });
  console.log(name, JSON.stringify(await page.evaluate(() => window.__ready))); await page.screenshot({ path: path.join(out, `${name}.jpg`), type: 'jpeg', quality: 85 }); await page.close();
}));
await b.close(); srv.close();
