// lane/homes-cities: the Nexus editor by hand (the mouse, the real page): node scripts/probes/homes-cities/studio.mjs <outDir> [desk|phone]
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { execFileSync } from 'node:child_process';
const HERE = path.dirname(fileURLToPath(import.meta.url)), APP = path.resolve(HERE, '../../..'), require = createRequire(path.join(APP, 'package.json')), out = path.resolve(process.argv[2]), size = process.argv[3] ?? 'desk', site = path.join(out, 'site');
fs.mkdirSync(site, { recursive: true });
// city-c2's builder with this lane's entry in place of its own
const src = fs.readFileSync(path.join(HERE, '../city-c2/ui-build.mjs'), 'utf8').replace("path.dirname(fileURLToPath(import.meta.url))", JSON.stringify(path.join(HERE, '../city-c2'))).replace("path.join(HERE, 'ui-entry.tsx')", JSON.stringify(path.join(HERE, 'studio-entry.tsx')));
const tmp = path.join(out, 'build.mjs'); fs.writeFileSync(tmp, src); if (!process.env.KEEP) execFileSync('node', [tmp, site], { cwd: APP, stdio: 'inherit' });
const TYPE = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webp': 'image/webp', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const p = decodeURIComponent(q.url.split('?')[0]); for (const root of [site, path.join(APP, 'public')]) { const f = path.join(root, p); if (f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isFile()) { r.setHeader('content-type', TYPE[path.extname(f)] ?? 'application/octet-stream'); return r.end(fs.readFileSync(f)); } } r.statusCode = 404; r.end('{}'); }).listen(0);
const b = await require('playwright').chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await (await b.newContext(size === 'phone' ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } })).newPage(); page.setDefaultTimeout(15000);
page.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 300)));
const steps = (await import(pathToFileURL(path.resolve(process.env.STEPS)).href)).default;
try { await steps({ page, url: `http://127.0.0.1:${srv.address().port}/ui.html`, shot: (n) => page.screenshot({ path: path.join(out, `${n}-${size}.jpg`), type: 'jpeg', quality: 82 }), size }); } catch (e) { console.log('STOP', e.message.slice(0, 600)); await page.screenshot({ path: path.join(out, 'stop.jpg'), type: 'jpeg' }); }
await b.close(); srv.close();
